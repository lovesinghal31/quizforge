import { Skeleton } from '@/components/ui/skeleton';

export default function LoadingQuizAnalytics() {
  return <div role="status" aria-label="Loading quiz analytics" className="mx-auto flex w-full max-w-7xl flex-col gap-5 p-6">
    <Skeleton className="h-10 w-56" />
    <Skeleton className="h-16 w-full" />
    <div className="grid gap-4 sm:grid-cols-3">
      {[0, 1, 2].map((item) => <Skeleton key={item} className="h-28" />)}
    </div>
  </div>;
}
