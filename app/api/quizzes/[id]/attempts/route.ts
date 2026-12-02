import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@/generated/prisma/client';
import { getSession } from '@/lib/auth-server';
import prisma from '@/lib/prisma';
import { isExpired, snapshotQuestions } from '@/lib/quiz-attempt';
import { maximumMarks } from '@/lib/quiz-marking';
import { startQuizSchema } from '@/lib/validations/attempt';

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await getSession(request.headers);
    if (!session?.user) return NextResponse.json({ error: 'Sign in to take this quiz.' }, { status: 401 });

    const payload = startQuizSchema.safeParse(await request.json().catch(() => null));
    if (!payload.success) return NextResponse.json({ error: 'Invalid attempt ID.' }, { status: 400 });

    const { id: quizId } = await params;
    const { attemptId } = payload.data;
    const userId = session.user.id;
    const quiz = await prisma.quiz.findFirst({
      where: { id: quizId, isPublished: true },
      select: { title: true, category: true, difficulty: true, timeLimitSeconds: true },
    });
    if (!quiz) return NextResponse.json({ error: 'Published quiz not found.' }, { status: 404 });

    let attempt = await prisma.quizAttempt.findUnique({ where: { id: attemptId } });
    let metadata = quiz;
    if (!attempt) {
      const source = await prisma.$transaction((tx) => tx.quiz.findFirst({
        where: { id: quizId, isPublished: true },
        select: {
          title: true, category: true, difficulty: true, timeLimitSeconds: true,
          questions: {
            orderBy: { position: 'asc' },
            include: { options: { orderBy: { position: 'asc' } } },
          },
        },
      }), { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
      if (!source?.questions.length) return NextResponse.json({ error: 'Quiz questions are unavailable.' }, { status: 404 });
      metadata = source;
      const snapshot = source.questions.map((question) => ({
        id: question.id, position: question.position, text: question.text, explanation: question.explanation,
        positiveMarks: question.positiveMarks.toString(), negativeMarks: question.negativeMarks.toString(),
        options: question.options.map(({ id, text, isCorrect }) => ({ id, text, isCorrect })),
      }));
      const startedAt = new Date();
      try {
        attempt = await prisma.quizAttempt.create({
          data: {
            id: attemptId, quizId, userId, startedAt, snapshot,
            expiresAt: new Date(startedAt.getTime() + source.timeLimitSeconds * 1000),
            maximumMarks: maximumMarks(snapshot), totalQuestions: snapshot.length,
          },
        });
      } catch (error) {
        if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2002') throw error;
        attempt = await prisma.quizAttempt.findUniqueOrThrow({ where: { id: attemptId } });
      }
    }
    if (attempt.userId !== userId || attempt.quizId !== quizId) {
      return NextResponse.json({ error: 'Attempt unavailable.' }, { status: 404 });
    }
    if (attempt.status !== 'IN_PROGRESS' || !attempt.expiresAt || isExpired(attempt.expiresAt, new Date())) {
      return NextResponse.json({ error: 'This attempt has ended.' }, { status: 409 });
    }

    return NextResponse.json({
      quiz: {
        id: quizId, title: metadata.title, category: metadata.category, difficulty: metadata.difficulty,
        attemptId, expiresAt: attempt.expiresAt, maximumMarks: attempt.maximumMarks?.toString(),
        questions: snapshotQuestions(attempt.snapshot).map(({ id, text, positiveMarks, negativeMarks, options }) => ({
          id, text, positiveMarks, negativeMarks, options: options.map((option) => ({ id: option.id, text: option.text })),
        })),
      },
    });
  } catch (error) {
    console.error('Start quiz error:', error);
    return NextResponse.json({ error: 'Failed to start quiz.' }, { status: 500 });
  }
}
