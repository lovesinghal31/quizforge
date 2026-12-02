'use client';

import { Suspense, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { Navbar } from '@/components/navbar';
import { QuizSubmittedView } from '@/components/quiz-runner/quiz-submitted-view';
import { Skeleton } from '@/components/ui/skeleton';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import type { QuizResult } from '@/lib/validations/attempt';

function AttemptReviewContent() {
  const { id, attemptId } = useParams<{ id: string; attemptId: string }>();
  const [review, setReview] = useState<{ title: string; result: QuizResult }>();
  const [error, setError] = useState<string>();
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch(`/api/quizzes/${id}/attempts/${attemptId}`, { signal: controller.signal });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Failed to load attempt.');
        if (!controller.signal.aborted) setReview(data);
      } catch (error) {
        if (!controller.signal.aborted) setError(error instanceof Error ? error.message : 'Failed to load attempt.');
      }
    }
    load();
    return () => controller.abort();
  }, [id, attemptId]);

  return error ? <div className="mx-auto max-w-xl p-6">
        <Alert variant="destructive">
          <AlertTitle>Attempt unavailable</AlertTitle>
          <AlertDescription>{error} <Link href="/dashboard">Return to dashboard</Link></AlertDescription>
        </Alert>
      </div> : review ? <QuizSubmittedView quizTitle={review.title} result={review.result} /> :
        <ReviewSkeleton />;
}


function ReviewSkeleton() {
  return <Skeleton role="status" aria-label="Loading attempt" className="mx-auto mt-10 h-64 w-full max-w-xl" />;
}

export default function AttemptReviewPage() {
  return <div className="flex min-h-dvh flex-col">
    <Navbar />
    <main className="flex-1">
      <Suspense fallback={<ReviewSkeleton />}>
        <AttemptReviewContent />
      </Suspense>
    </main>
  </div>;
}
