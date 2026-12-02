import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getSession } from '@/lib/auth-server';
import { gradeAttempt, isExpired, snapshotQuestions, summarizeResult } from '@/lib/quiz-attempt';
import { submitQuizSchema } from '@/lib/validations/attempt';

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await getSession(request.headers);
    if (!session?.user) {
      return NextResponse.json({ error: 'Sign in to submit this quiz.' }, { status: 401 });
    }

    const now = new Date();
    const { id: quizId } = await params;
    const payload = submitQuizSchema.safeParse(await request.json().catch(() => null));
    if (!payload.success) return NextResponse.json({ error: 'Invalid quiz submission.' }, { status: 400 });
    const { attemptId, answers } = payload.data;
    const where = { id: attemptId, quizId, userId: session.user.id };

    return await prisma.$transaction(async (tx) => {
      const attempt = await tx.quizAttempt.findFirst({ where });
      if (!attempt) return NextResponse.json({ error: 'Attempt not found.' }, { status: 404 });

      async function completedResult() {
        const saved = await tx.quizAttempt.findFirstOrThrow({ where, include: { answers: true } });
        return saved.status === 'COMPLETED'
          ? NextResponse.json({ success: true, result: summarizeResult(saved) })
          : NextResponse.json({ error: 'This attempt has ended.' }, { status: 409 });
      }

      if (attempt.status !== 'IN_PROGRESS') return completedResult();
      const active = { ...where, status: 'IN_PROGRESS' as const };
      if (!attempt.expiresAt || isExpired(attempt.expiresAt, now)) {
        await tx.quizAttempt.updateMany({ where: active, data: { status: 'EXPIRED' } });
        return completedResult();
      }

      const grade = gradeAttempt(snapshotQuestions(attempt.snapshot), answers);
      if (!grade) return NextResponse.json({ error: 'An answer does not belong to this attempt.' }, { status: 400 });
      const completedAt = now > attempt.expiresAt ? attempt.expiresAt : now;
      const updated = await tx.quizAttempt.updateMany({
        where: active,
        data: {
          finalScore: grade.finalScore,
          score: grade.correctAnswers,
          status: 'COMPLETED',
          completedAt,
          durationSeconds: Math.max(0, Math.floor((completedAt.getTime() - attempt.startedAt.getTime()) / 1000)),
        },
      });
      if (updated.count) {
        await tx.attemptAnswer.createMany({
          data: grade.answers.map((answer) => ({ ...answer, attemptId })),
        });
      }
      return completedResult();
    });
  } catch (error) {
    console.error('Submit quiz error:', error);
    return NextResponse.json({ error: 'Failed to submit quiz attempt.' }, { status: 500 });
  }
}
