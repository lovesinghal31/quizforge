import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/auth-server';
import prisma from '@/lib/prisma';
import { isExpired, summarizeResult } from '@/lib/quiz-attempt';
import {
  analyticsFilters, analyticsOverview, analyticsQuizSelect, filteredAttempts, loadAnalyticsAttempts,
  participantPageSize, participantResults, questionResults,
} from '@/lib/quiz-analytics';

const privateHeaders = { 'Cache-Control': 'private, no-store' };

function csv(rows: ReadonlyArray<ReadonlyArray<string | number | null>>, filename: string) {
  const content = rows.map((row) => row.map((cell) => {
    const value = String(cell ?? '');
    const safe = typeof cell === 'string' && /^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(value) ? "'" + value : value;
    return '"' + safe.replaceAll('"', '""') + '"';
  }).join(',')).join('\r\n');
  return new Response('\uFEFF' + content, { headers: {
    ...privateHeaders,
    'Content-Type': 'text/csv; charset=utf-8',
    'Content-Disposition': `attachment; filename="${filename}"`,
  } });
}

export function quizAnalyticsRoute(resource: 'overview' | 'questions' | 'participants' | 'attempt' | 'export') {
  return async (request: NextRequest, { params }: { params: Promise<{ id: string; attemptId?: string }> }) => {
    try {
      const session = await getSession(request.headers);
      if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
      const { id: quizId, attemptId } = await params;
      const quiz = await prisma.quiz.findFirst({
        where: { id: quizId, creatorId: session.user.id },
        select: analyticsQuizSelect,
      });
      if (!quiz) return NextResponse.json({ error: 'Quiz analytics unavailable.' }, { status: 404 });
      const filter = analyticsFilters.safeParse(Object.fromEntries(request.nextUrl.searchParams));
      if (!filter.success) return NextResponse.json({ error: filter.error.issues[0].message }, { status: 400 });
      const now = new Date();
      const where = filteredAttempts(quizId, filter.data, now);

      if (resource === 'attempt') {
        if (!attemptId) return NextResponse.json({ error: 'Attempt not found.' }, { status: 404 });
        const attempt = await prisma.quizAttempt.findFirst({
          where: { id: attemptId, quizId },
          include: { answers: true, user: { select: { name: true } } },
        });
        if (!attempt) return NextResponse.json({ error: 'Attempt not found.' }, { status: 404 });
        const status = attempt.status === 'IN_PROGRESS' && isExpired(attempt.expiresAt, now) ? 'EXPIRED' : attempt.status;
        return NextResponse.json({
          participant: attempt.user.name, status, startedAt: attempt.startedAt,
          duration: attempt.durationSeconds, result: status === 'COMPLETED' ? summarizeResult(attempt) : null,
        }, { headers: privateHeaders });
      }

      if (resource === 'export' && !filter.data.format) {
        return NextResponse.json({ error: 'Select participants or questions for export.' }, { status: 400 });
      }
      if (resource === 'participants' || (resource === 'export' && filter.data.format === 'participants')) {
        const { rows, total } = await participantResults(quizId, filter.data, now, resource === 'export');
        if (resource === 'participants') return NextResponse.json({
          rows, total, page: filter.data.page, pageSize: participantPageSize,
        }, { headers: privateHeaders });
        return csv([
          ['Rank', 'Participant', 'Attempt date (UTC)', 'Marks obtained', 'Maximum marks', 'Percentage',
            'Correct', 'Incorrect', 'Unanswered', 'Marks deducted', 'Completion time (seconds)', 'Status'],
          ...rows.map((row) => [row.rank, row.participant, row.date, row.score, row.maximumMarks, row.percentage, row.correct,
            row.incorrect, row.unanswered, row.deducted, row.duration, row.status]),
        ], 'participant-results.csv');
      }

      const attempts = await loadAnalyticsAttempts(where);
      const questions = await questionResults(quizId, attempts);
      if (resource === 'questions') return NextResponse.json({ questions }, { headers: privateHeaders });
      if (resource === 'export') return csv([
        ['Question', 'Position', 'Current question', 'Maximum marks by scheme', 'Incorrect deduction by scheme',
          'Recorded outcomes', 'Responses', 'Correct', 'Incorrect', 'Unanswered', 'Accuracy (%)', 'Average marks awarded',
          'Marks deducted', 'Top incorrect option', 'Option selections'],
        ...questions.map((q) => [q.text, q.position, q.current ? 'Yes' : 'No',
          q.schemes.map((scheme) => scheme.maximumMarks).join(' / '),
          q.schemes.map((scheme) => scheme.negativeMarks).join(' / '),
          q.observed, q.responses, q.correct, q.incorrect, q.unanswered, q.accuracy, q.averageMarks, q.deducted,
          q.topIncorrect?.text ?? null, q.options.map((option) => `${option.text}: ${option.count}`).join(' | ')]),
      ], 'question-analytics.csv');

      return NextResponse.json({ quiz, ...analyticsOverview(attempts, questions, now), questions }, { headers: privateHeaders });
    } catch (error) {
      console.error('Quiz analytics error:', error);
      return NextResponse.json({ error: 'Failed to load quiz analytics.' }, { status: 500 });
    }
  };
}
