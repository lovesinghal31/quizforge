import { notFound } from 'next/navigation';
import { QuizAnalyticsDashboard } from '@/components/quiz-analytics/dashboard';
import { getSession } from '@/lib/auth-server';
import { analyticsQuizSelect } from '@/lib/quiz-analytics';
import prisma from '@/lib/prisma';

export default async function QuizAnalyticsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSession();
  const quiz = session?.user && await prisma.quiz.findFirst({
    where: { id, creatorId: session.user.id },
    select: analyticsQuizSelect,
  });
  if (!quiz) notFound();

  return <QuizAnalyticsDashboard quiz={quiz} />;
}
