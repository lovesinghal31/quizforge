import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/auth-server';
import prisma from '@/lib/prisma';
import { summarizeResult } from '@/lib/quiz-attempt';

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string; attemptId: string }> }) {
  try {
    const session = await getSession(request.headers);
    if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const { id: quizId, attemptId } = await params;
    const attempt = await prisma.quizAttempt.findFirst({
      where: { id: attemptId, quizId, userId: session.user.id, status: 'COMPLETED' },
      include: { answers: true, quiz: { select: { title: true } } },
    });
    if (!attempt) return NextResponse.json({ error: 'Completed attempt not found.' }, { status: 404 });
    return NextResponse.json({ title: attempt.quiz.title, result: summarizeResult(attempt) });
  } catch (error) {
    console.error('Attempt review error:', error);
    return NextResponse.json({ error: 'Failed to load attempt.' }, { status: 500 });
  }
}
