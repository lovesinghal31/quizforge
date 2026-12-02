import { z } from 'zod';
import { Prisma } from '@/generated/prisma/client';
import { isExpired, submissionGraceMs, summarizeResult, type SnapshotQuestion } from '@/lib/quiz-attempt';
import prisma from '@/lib/prisma';
import { scorePercentage } from '@/lib/quiz-marking';

const DAY = 86400000;

export const analyticsFilters = z.object({
  range: z.enum(['all', '7', '30', '90', 'custom']).default('all'),
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
  status: z.enum(['all', 'COMPLETED', 'IN_PROGRESS', 'EXPIRED']).default('all'),
  search: z.string().trim().max(100).default(''),
  sort: z.enum(['date', 'score', 'percentage', 'time']).default('date'),
  order: z.enum(['asc', 'desc']).default('desc'),
  view: z.enum(['attempts', 'leaderboard']).default('attempts'),
  page: z.coerce.number().int().min(1).max(1_000_000).default(1),
  format: z.enum(['questions', 'participants']).optional(),
}).refine(({ range, from, to }) => range !== 'custom' || Boolean(from && to && from <= to), {
  message: 'Choose a valid start and end date for the custom range.',
});

function escapeSearch(value: string) {
  return value.replace(/[\\%_]/g, '\\$&');
}

type Filters = z.infer<typeof analyticsFilters>;

export const analyticsQuizSelect = {
  id: true,
  title: true,
  isPublished: true,
} satisfies Prisma.QuizSelect;

export function filteredAttempts(quizId: string, filters: Filters, now: Date): Prisma.QuizAttemptWhereInput {
  const cutoff = new Date(now.getTime() - submissionGraceMs);
  const { range, status, search, from, to } = filters;
  return {
    quizId,
    user: search ? { name: { contains: escapeSearch(search), mode: 'insensitive' } } : undefined,
    startedAt: range === 'all' ? undefined : range === 'custom' && from && to
      ? { gte: new Date(from), lt: new Date(Date.parse(to) + DAY) }
      : { gte: new Date(now.getTime() - Number(range) * DAY), lte: now },
    ...(status === 'EXPIRED'
      ? { OR: [{ status }, { status: 'IN_PROGRESS', expiresAt: { lt: cutoff } }] }
      : status === 'IN_PROGRESS'
        ? { status, OR: [{ expiresAt: null }, { expiresAt: { gte: cutoff } }] }
        : status === 'COMPLETED' ? { status } : {}),
  };
}

export async function loadAnalyticsAttempts(where: Prisma.QuizAttemptWhereInput) {
  return prisma.quizAttempt.findMany({
    where,
    orderBy: [{ startedAt: 'asc' }, { id: 'asc' }],
    include: {
      user: { select: { name: true } },
      answers: { select: { questionId: true, selectedOptionId: true, isCorrect: true, marksAwarded: true } },
    },
  });
}

type Attempt = Awaited<ReturnType<typeof loadAnalyticsAttempts>>[number];

function participantRow(attempt: Attempt, now: Date) {
  const status = attempt.status === 'IN_PROGRESS' && isExpired(attempt.expiresAt, now) ? 'EXPIRED' : attempt.status;
  const completed = status === 'COMPLETED';
  const answerBreakdown = completed && attempt.answers.length === attempt.totalQuestions;
  const score = attempt.finalScore ?? attempt.score;
  const maximum = attempt.maximumMarks ?? attempt.totalQuestions;
  const deducted = attempt.answers.reduce((total, answer) => answer.marksAwarded.isNegative()
    ? total.minus(answer.marksAwarded) : total, new Prisma.Decimal(0));
  return {
    id: attempt.id,
    userId: attempt.userId,
    participant: attempt.user.name,
    date: attempt.startedAt.toISOString(),
    score: completed ? Number(score) : null,
    maximumMarks: Number(maximum),
    percentage: completed ? scorePercentage(score, maximum) : null,
    correct: completed ? attempt.score : null,
    incorrect: answerBreakdown ? attempt.answers.filter((answer) => !answer.isCorrect && answer.selectedOptionId).length : null,
    unanswered: answerBreakdown ? attempt.answers.filter((answer) => !answer.selectedOptionId).length : null,
    deducted: completed ? deducted.toNumber() : null,
    duration: completed ? attempt.durationSeconds : null,
    status,
  };
}

export const participantPageSize = 20;

export async function participantResults(quizId: string, filters: Filters, now: Date, all = false) {
  const attemptWhere = filteredAttempts(quizId, filters, now);
  const dates = attemptWhere.startedAt as { gte?: Date; lt?: Date; lte?: Date } | undefined;
  const cutoff = new Date(now.getTime() - submissionGraceMs);
  const status = Prisma.sql`CASE WHEN a.status = 'IN_PROGRESS' AND a."expiresAt" < ${cutoff}
    THEN 'EXPIRED' ELSE a.status::text END`;
  const orderingKey = { date: Prisma.sql`"startedAt"`, score: Prisma.sql`score`,
    percentage: Prisma.sql`percentage`, time: Prisma.sql`"durationSeconds"` }[filters.sort];
  const direction = filters.order === 'asc' ? Prisma.sql`ASC` : Prisma.sql`DESC`;
  const leaderboard = filters.view === 'leaderboard';
  const sqlFilters = [Prisma.sql`a."quizId" = ${quizId}`];
  if (dates?.gte) sqlFilters.push(Prisma.sql`a."startedAt" >= ${dates.gte}`);
  if (dates?.lt) sqlFilters.push(Prisma.sql`a."startedAt" < ${dates.lt}`);
  if (dates?.lte) sqlFilters.push(Prisma.sql`a."startedAt" <= ${dates.lte}`);
  if (filters.search) {
    const literal = escapeSearch(filters.search);
    sqlFilters.push(Prisma.sql`u.name ILIKE ${`%${literal}%`}`);
  }
  if (filters.status !== 'all') sqlFilters.push(Prisma.sql`(${status}) = ${filters.status}`);
  const sort = leaderboard ? Prisma.sql`rank` : Prisma.sql`${orderingKey} ${direction} NULLS LAST, id`;
  const page = all ? Prisma.empty : Prisma.sql`LIMIT ${participantPageSize} OFFSET ${(filters.page - 1) * participantPageSize}`;
  const results = await prisma.$queryRaw<{ id: string; rank: bigint | null; total: bigint }[]>(Prisma.sql`
    WITH matching AS (
      SELECT a.id, a."userId", a."startedAt", a.status, a."durationSeconds",
        CASE WHEN a.status = 'COMPLETED' THEN COALESCE(a."finalScore", a.score) END AS score,
        CASE WHEN a.status = 'COMPLETED' THEN COALESCE(
          COALESCE(a."finalScore", a.score) * 100 / NULLIF(COALESCE(a."maximumMarks", a."totalQuestions"), 0), 0)
        END AS percentage
      FROM "quiz_attempts" a JOIN "user" u ON u.id = a."userId"
      WHERE ${Prisma.join(sqlFilters, ' AND ')}
    ), best AS (
      SELECT *, ROW_NUMBER() OVER (
        PARTITION BY "userId" ORDER BY percentage DESC, "durationSeconds" ASC NULLS LAST, "startedAt", id
      ) AS preference FROM matching WHERE status = 'COMPLETED'
    ), rows AS (
      ${leaderboard ? Prisma.sql`
        SELECT *, ROW_NUMBER() OVER (ORDER BY percentage DESC, "durationSeconds" ASC NULLS LAST, "startedAt", id) AS rank
        FROM best WHERE preference = 1
      ` : Prisma.sql`SELECT *, NULL::bigint AS rank FROM matching`}
    )
    SELECT id, rank, COUNT(*) OVER () AS total FROM rows ORDER BY ${sort} ${page}
  `);
  const attempts = results.length ? await loadAnalyticsAttempts({ id: { in: results.map(({ id }) => id) } }) : [];
  const byId = new Map(attempts.map((attempt) => [attempt.id, attempt]));
  return {
    total: Number(results[0]?.total ?? 0),
    rows: results.flatMap(({ id, rank }) => {
      const attempt = byId.get(id);
      return attempt ? [{ ...participantRow(attempt, now), rank: rank === null ? null : Number(rank) }] : [];
    }),
  };
}

type QuestionTotals = {
  id: string;
  text: string;
  position: number;
  current: boolean;
  schemes: { maximumMarks: string; negativeMarks: string }[];
  correct: number;
  incorrect: number;
  unanswered: number;
  options: (SnapshotQuestion['options'][number] & { count: number })[];
  earned: Prisma.Decimal;
  deducted: Prisma.Decimal;
};

export async function questionResults(quizId: string, attempts: Attempt[]) {
  const current = await prisma.question.findMany({
    where: { quizId },
    orderBy: { position: 'asc' },
    include: { options: { orderBy: { position: 'asc' } } },
  });
  const questions = new Map<string, QuestionTotals>();

  function getQuestion(question: SnapshotQuestion, current: boolean) {
    let result = questions.get(question.id);
    if (!result) {
      result = {
        id: question.id, text: question.text, position: question.position, current,
        options: question.options.map((option) => ({ ...option, count: 0 })),
        schemes: [], correct: 0, incorrect: 0, unanswered: 0,
        earned: new Prisma.Decimal(0), deducted: new Prisma.Decimal(0),
      };
      questions.set(question.id, result);
    }
    const scheme = { maximumMarks: question.positiveMarks, negativeMarks: question.negativeMarks };
    if (!result.schemes.some((entry) =>
      entry.maximumMarks === scheme.maximumMarks && entry.negativeMarks === scheme.negativeMarks
    )) result.schemes.push(scheme);
    return result;
  }

  for (const question of current) {
    getQuestion({
      ...question, positiveMarks: question.positiveMarks.toString(), negativeMarks: question.negativeMarks.toString(),
    }, true);
  }

  for (const attempt of attempts) {
    if (attempt.status !== 'COMPLETED') continue;
    for (const answer of summarizeResult(attempt).answers) {
      const question = getQuestion(answer, false);
      question[answer.outcome] += 1;
      const option = question.options.find((option) => option.id === answer.selectedOptionId);
      if (option) option.count += 1;
      question.earned = question.earned.plus(answer.marksAwarded);
      if (answer.marksAwarded < 0) question.deducted = question.deducted.minus(answer.marksAwarded);
    }
  }

  return [...questions.values()].map(({ earned, deducted, ...question }) => {
    const responses = question.correct + question.incorrect;
    const observed = responses + question.unanswered;
    return {
      ...question,
      responses, observed,
      accuracy: observed ? question.correct / observed * 100 : null,
      averageMarks: observed ? earned.div(observed).toNumber() : null,
      deducted: deducted.toNumber(),
      topIncorrect: question.options.filter((option) => !option.isCorrect && option.count > 0)
        .sort((a, b) => b.count - a.count)[0] ?? null,
    };
  });
}

export type QuestionAnalytics = Awaited<ReturnType<typeof questionResults>>[number];

function mean(values: number[]) {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
}

function median(values: number[]) {
  if (!values.length) return null;
  const middle = Math.floor(values.length / 2);
  return values.length % 2 ? values[middle] : (values[middle - 1] + values[middle]) / 2;
}

function distribution(values: number[], unit: string) {
  if (!values.length) return [];
  const min = values.reduce((a, b) => Math.min(a, b));
  const max = values.reduce((a, b) => Math.max(a, b));
  const width = unit === 's' ? Math.max(1, Math.ceil((max - min) / 8)) : Math.max(0.0001, (max - min) / 8);
  const bins = Array.from({ length: min === max ? 1 : 8 }, (_, i) => ({
    label: min === max ? `${min} ${unit}` : `${Number((min + i * width).toFixed(4))}–${Number((min + (i + 1) * width).toFixed(4))} ${unit}`,
    value: 0,
  }));
  for (const value of values) bins[Math.min(Math.floor((value - min) / width), bins.length - 1)].value++;
  return bins;
}

export function analyticsOverview(attempts: Attempt[], questions: QuestionAnalytics[], now: Date) {
  const rows = attempts.map((attempt) => participantRow(attempt, now));
  const completed = rows.filter((row) => row.status === 'COMPLETED');
  const active = rows.filter((row) => row.status === 'IN_PROGRESS').length;
  const expired = rows.length - completed.length - active;
  const scores = completed.map((row) => row.score!).sort((a, b) => a - b);
  const durations = completed.flatMap((row) => row.duration === null ? [] : [row.duration]);
  const averages = completed.map((row) => row.percentage!);
  const answered = questions.reduce((total, question) => total + question.responses, 0);
  const unanswered = questions.reduce((total, question) => total + question.unanswered, 0);
  const correct = questions.reduce((total, question) => total + question.correct, 0);
  const deductions = completed.map((row) => row.deducted!);
  const timeline = new Map<string, { label: string; attempts: number; percentages: number[] }>();
  for (const row of rows) {
    const date = row.date.slice(0, 10);
    const day = timeline.get(date) ?? { label: date, attempts: 0, percentages: [] };
    day.attempts++;
    if (row.percentage !== null) day.percentages.push(row.percentage);
    timeline.set(date, day);
  }
  const byAccuracy = questions.filter((q) => q.accuracy !== null).sort((a, b) => a.accuracy! - b.accuracy!);
  const hardest = byAccuracy[0] ?? null;
  const easiest = byAccuracy.at(-1) ?? null;
  const commonError = questions.filter((q) => q.topIncorrect)
    .sort((a, b) => b.topIncorrect!.count - a.topIncorrect!.count)[0];
  const earlier = averages.length >= 2 ? mean(averages.slice(0, Math.floor(averages.length / 2))) : null;
  const later = averages.length >= 2 ? mean(averages.slice(Math.floor(averages.length / 2))) : null;
  const impact = attempts.reduce((totals, attempt) => {
    if (attempt.status !== 'COMPLETED') return totals;
    if (!attempt.answers.length) return { ...totals, earned: totals.earned.plus(attempt.finalScore ?? attempt.score) };
    for (const answer of attempt.answers) {
      if (answer.marksAwarded.isNegative()) totals.deducted = totals.deducted.minus(answer.marksAwarded);
      else totals.earned = totals.earned.plus(answer.marksAwarded);
    }
    return totals;
  }, { earned: new Prisma.Decimal(0), deducted: new Prisma.Decimal(0) });

  return {
    metrics: {
      attempts: rows.length, completed: completed.length, active, expired,
      participants: new Set(rows.map((row) => row.userId)).size,
      averageScore: mean(scores), medianScore: median(scores), highestScore: scores.at(-1) ?? null, lowestScore: scores[0] ?? null,
      averagePercentage: mean(averages), averageDuration: mean(durations),
      fastestDuration: durations.length ? durations.reduce((a, b) => Math.min(a, b)) : null,
      completionRate: rows.length ? completed.length / rows.length * 100 : null,
      accuracy: answered + unanswered ? correct / (answered + unanswered) * 100 : null,
      averageDeductions: mean(deductions),
    },
    charts: {
      timeline: [...timeline.values()].map(({ label, attempts, percentages }) => ({ label, attempts, percentage: mean(percentages) })),
      scores: distribution(scores, 'marks'),
      duration: distribution(durations, 's'),
      answers: [{ label: 'Correct', value: correct }, { label: 'Incorrect', value: answered - correct }, { label: 'Unanswered', value: unanswered }],
      statuses: [{ label: 'Completed', value: completed.length }, { label: 'In progress', value: active }, { label: 'Expired', value: expired }],
      scatter: completed.flatMap((row) => row.duration === null ? [] : [{ time: row.duration, score: row.score! }]),
      impact: [{ label: 'Positive marks earned', value: impact.earned.toNumber() }, { label: 'Marks deducted', value: impact.deducted.toNumber() }],
    },
    insights: {
      easiest: easiest?.text ?? null,
      hardest: hardest?.text ?? null,
      commonError: commonError ? { question: commonError.text, ...commonError.topIncorrect! } : null,
      trend: earlier !== null && later !== null ? later - earlier : null,
      frequentlySkipped: questions.filter((q) => q.observed >= 3 && q.unanswered / q.observed >= 0.3).map((q) => q.text),
      needsReview: questions.filter((q) => q.observed >= 3 && q.accuracy! < 40).map((q) => q.text),
      totalDeductions: impact.deducted.toNumber(),
    },
  };
}

export type AnalyticsOverview = ReturnType<typeof analyticsOverview>;
export type ParticipantAnalytics = Awaited<ReturnType<typeof participantResults>>['rows'][number];
