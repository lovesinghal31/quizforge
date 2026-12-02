import { Prisma } from '@/generated/prisma/client';
import { scorePercentage } from '@/lib/quiz-marking';
import type { QuizResult, ReviewedAnswer } from '@/lib/validations/attempt';

export type SnapshotQuestion = Omit<ReviewedAnswer, 'selectedOptionId' | 'marksAwarded' | 'outcome'> & {
  position: number;
};

export function snapshotQuestions(value: Prisma.JsonValue | null): SnapshotQuestion[] {
  return Array.isArray(value) ? (value as unknown as SnapshotQuestion[]) : [];
}

// Allow the timer's final submission to reach the server after the displayed deadline.
export const submissionGraceMs = 5000;

export function isExpired(expiresAt: Date | null, now: Date) {
  return expiresAt !== null && now.getTime() > expiresAt.getTime() + submissionGraceMs;
}

export function summarizeResult(attempt: {
  finalScore: Prisma.Decimal | null;
  maximumMarks: Prisma.Decimal | null;
  score: number;
  totalQuestions: number;
  snapshot: Prisma.JsonValue | null;
  answers: { questionId: string; selectedOptionId: string | null; isCorrect: boolean; marksAwarded: Prisma.Decimal }[];
}): QuizResult {
  const byQuestion = new Map(attempt.answers.map((answer) => [answer.questionId, answer]));
  const answers = snapshotQuestions(attempt.snapshot).flatMap((question): ReviewedAnswer[] => {
    const answer = byQuestion.get(question.id);
    if (!answer) return [];
    return [{
      ...question,
      selectedOptionId: answer.selectedOptionId,
      marksAwarded: answer.marksAwarded.toNumber(),
      outcome: !answer.selectedOptionId ? 'unanswered' : answer.isCorrect ? 'correct' : 'incorrect',
    }];
  });
  const score = attempt.finalScore ?? attempt.score;
  const maximum = attempt.maximumMarks ?? attempt.totalQuestions;
  return {
    score: Number(score),
    maximumMarks: Number(maximum),
    totalQuestions: attempt.totalQuestions,
    correctAnswers: attempt.score,
    percentage: scorePercentage(score, maximum),
    answers,
  };
}

export function gradeAttempt(questions: SnapshotQuestion[], selections: Record<string, string>) {
  const options = new Map(questions.map((question) => [question.id, new Set(question.options.map((option) => option.id))]));
  if (Object.entries(selections).some(([questionId, optionId]) => !options.get(questionId)?.has(optionId))) {
    return null;
  }

  let finalScore = new Prisma.Decimal(0);
  let correctAnswers = 0;
  const answers = questions.map((question) => {
    const selected = question.options.find((option) => option.id === selections[question.id]);
    const isCorrect = selected?.isCorrect ?? false;
    const marksAwarded = isCorrect
      ? new Prisma.Decimal(question.positiveMarks)
      : new Prisma.Decimal(selected ? question.negativeMarks : 0).negated();
    finalScore = finalScore.plus(marksAwarded);
    if (isCorrect) correctAnswers += 1;
    return { questionId: question.id, selectedOptionId: selected?.id, isCorrect, marksAwarded };
  });
  return { answers, finalScore, correctAnswers };
}
