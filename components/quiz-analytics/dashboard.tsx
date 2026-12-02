'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Download } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { AnswerReview } from '@/components/quiz-runner/answer-review';
import { PerformanceCharts } from './performance';
import type { AnalyticsOverview, ParticipantAnalytics, QuestionAnalytics } from '@/lib/quiz-analytics';
import type { QuizResult } from '@/lib/validations/attempt';

type DashboardData = AnalyticsOverview & {
  questions: QuestionAnalytics[];
};
type Participants = { rows: ParticipantAnalytics[]; total: number; page: number; pageSize: number };
type AttemptDetail = { participant: string; status: string; startedAt: string; duration: number | null; result: QuizResult | null };

const formatter = new Intl.NumberFormat(undefined, { maximumFractionDigits: 4 });
const percentageFormatter = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });

function number(value: number | null, unit = '') {
  return value === null ? '—' : `${(unit === '%' ? percentageFormatter : formatter).format(value)}${unit}`;
}

const statusLabels: Record<string, string> = { COMPLETED: 'Completed', IN_PROGRESS: 'In progress', EXPIRED: 'Expired' };

function useAnalyticsData<T>(url: string | null) {
  const [response, setResponse] = useState<{ url: string; data?: T; error?: string }>();
  useEffect(() => {
    if (!url) return;
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch(url!, { signal: controller.signal });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Unable to load analytics.');
        if (!controller.signal.aborted) setResponse({ url: url!, data });
      } catch (error) {
        if (!controller.signal.aborted) {
          setResponse({ url: url!, error: error instanceof Error ? error.message : 'Unable to load analytics.' });
        }
      }
    }
    load();
    return () => controller.abort();
  }, [url]);
  return response?.url === url ? response : undefined;
}

function Control({ label, value, items, onChange, disabled }: {
  label: string; value: string; items: Record<string, string>; onChange: (value: string) => void; disabled?: boolean;
}) {
  return <Field>
    <FieldLabel>{label}</FieldLabel>
    <Select value={value} items={items} onValueChange={(next) => next && onChange(next)} disabled={disabled}>
      <SelectTrigger aria-label={label} className="w-full"><SelectValue /></SelectTrigger>
      <SelectContent><SelectGroup>
        {Object.entries(items).map(([key, title]) => <SelectItem key={key} value={key}>{title}</SelectItem>)}
      </SelectGroup></SelectContent>
    </Select>
  </Field>;
}

function Loading() {
  return <div aria-label="Loading analytics" role="status" className="grid gap-4 sm:grid-cols-3">
    {[0, 1, 2].map((item) => <Skeleton key={item} className="h-28 rounded-xl" />)}
  </div>;
}

function AnalyticsError({ message }: { message: string }) {
  return <Alert variant="destructive"><AlertTitle>Analytics unavailable</AlertTitle><AlertDescription>{message}</AlertDescription></Alert>;
}

const metricLabels = [
  ['attempts', 'Total attempts', ''], ['completed', 'Completed attempts', ''],
  ['active', 'In-progress attempts', ''], ['expired', 'Expired attempts', ''],
  ['participants', 'Unique participants', ''], ['averageScore', 'Average score', ' marks'],
  ['medianScore', 'Median score', ' marks'], ['highestScore', 'Highest score', ' marks'],
  ['lowestScore', 'Lowest score', ' marks'], ['averagePercentage', 'Average percentage', '%'],
  ['averageDuration', 'Average completion time', ' s'], ['fastestDuration', 'Fastest completion time', ' s'],
  ['completionRate', 'Completion rate', '%'], ['accuracy', 'Average answer accuracy', '%'],
  ['averageDeductions', 'Average marks deducted', ' marks'],
] as const;

function Overview({ metrics, insights }: AnalyticsOverview) {
  return <div className="flex flex-col gap-5">
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
      {metricLabels.map(([key, label, unit]) => <Card key={key}>
        <CardHeader><CardDescription>{label}</CardDescription></CardHeader>
        <CardContent className="text-xl font-semibold tabular-nums">{number(metrics[key], unit)}</CardContent>
      </Card>)}
    </div>
    <Card>
      <CardHeader><CardTitle>Insights</CardTitle></CardHeader>
      <CardContent className="flex flex-col gap-2 text-sm">
        {!metrics.completed && <p className="text-muted-foreground">Insights appear after a matching attempt is completed.</p>}
        {insights.easiest && <p><strong>Easiest question</strong> · {insights.easiest}</p>}
        {insights.hardest && <p><strong>Hardest question</strong> · {insights.hardest}</p>}
        {insights.commonError && <p><strong>Most selected incorrect option</strong> · {insights.commonError.text} ({insights.commonError.count}) on {insights.commonError.question}</p>}
        {insights.trend !== null && <p><strong>Performance trend</strong> · Later attempts changed by {number(insights.trend)} percentage points compared with earlier attempts.</p>}
        {insights.frequentlySkipped.length > 0 && <p><strong>Frequently skipped</strong> · {insights.frequentlySkipped.join(' · ')}</p>}
        {insights.needsReview.length > 0 && <p><strong>Questions to review</strong> · {insights.needsReview.join(' · ')}</p>}
        {metrics.completed > 0 && <p><strong>Negative marking</strong> · {number(insights.totalDeductions)} marks deducted across matching completed attempts.</p>}
      </CardContent>
    </Card>
    <Card>
      <CardHeader><CardTitle>Metric definitions</CardTitle></CardHeader>
      <CardContent className="flex flex-col gap-2 text-sm text-muted-foreground">
        <p>Filters use attempt start dates in UTC. Unique participants count distinct accounts with matching attempts. Completion rate is completed attempts divided by all matching attempts.</p>
        <p>Scores, percentages and deductions use completed attempts. Each percentage divides net marks by the maximum recorded for that attempt. Completion times use completed attempts with a recorded duration.</p>
        <p>Answer accuracy divides correct answers by recorded question outcomes, including recorded skips. Question averages use the same denominator. Older attempts with missing answers still contribute to score metrics.</p>
        <p>Trend compares the newer and older halves of completed attempts by start time. Skip rates of at least 30% and accuracy below 40% are flagged after three recorded outcomes.</p>
      </CardContent>
    </Card>
  </div>;
}

function Questions({ questions }: { questions: QuestionAnalytics[] }) {
  if (!questions.length) return <p className="py-8 text-muted-foreground">This quiz has no questions.</p>;
  return <Accordion multiple>
    {questions.map((question) => <AccordionItem value={question.id} key={question.id}>
      <AccordionTrigger>
        <span>Q{question.position} · {question.text}{!question.current && ' (previous version)'}</span>
        <span className="shrink-0 tabular-nums">{number(question.accuracy, '%')}</span>
      </AccordionTrigger>
      <AccordionContent>
        <dl className="my-1 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {[
            ['Maximum / deducted per scheme', question.schemes.map((scheme) => `${scheme.maximumMarks} / ${scheme.negativeMarks}`).join(' · ')],
            ['Total responses', question.responses], ['Correct', question.correct], ['Incorrect', question.incorrect],
            ['Unanswered', question.unanswered], ['Accuracy', number(question.accuracy, '%')],
            ['Average marks awarded', number(question.averageMarks)], ['Total marks deducted', question.deducted],
          ].map(([label, value]) => <div key={label}>
            <dt className="text-xs text-muted-foreground">{label}</dt><dd className="font-medium">{value}</dd>
          </div>)}
        </dl>
        <h3 className="mb-2 mt-4 font-semibold">Option selections</h3>
        <ul className="flex flex-col gap-1">
          {question.options.map((option) => <li key={option.id} className="flex items-center justify-between gap-4 rounded-md border px-3 py-2">
            <span>{option.text} {option.isCorrect && <Badge variant="secondary">Correct</Badge>}</span>
            <span className="tabular-nums">{option.count}</span>
          </li>)}
        </ul>
        <p className="mt-3 text-muted-foreground">Most selected incorrect option · {question.topIncorrect ? `${question.topIncorrect.text} (${question.topIncorrect.count})` : '—'}</p>
      </AccordionContent>
    </AccordionItem>)}
  </Accordion>;
}

function AttemptSheet({ url, attemptId, onClose }: { url: string; attemptId: string | null; onClose: () => void }) {
  const detail = useAnalyticsData<AttemptDetail>(attemptId ? `${url}/attempts/${attemptId}` : null);
  return <Sheet open={Boolean(attemptId)} onOpenChange={(open) => { if (!open) onClose(); }}>
    <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
      <SheetHeader>
        <SheetTitle>{detail?.data?.participant ?? 'Attempt details'}</SheetTitle>
        <SheetDescription>{detail?.data
          ? `${statusLabels[detail.data.status]} · ${new Date(detail.data.startedAt).toLocaleString()}`
          : 'Review the recorded attempt and answers.'}</SheetDescription>
      </SheetHeader>
      <div className="flex flex-col gap-4 px-5 pb-5">
        {detail?.error ? <AnalyticsError message={detail.error} /> : !detail?.data ? <Loading /> :
          detail.data.result ? <>
            <p>{number(detail.data.result.score)} / {number(detail.data.result.maximumMarks)} marks · {number(detail.data.result.percentage, '%')} · {detail.data.result.correctAnswers} correct</p>
            <p className="text-muted-foreground">Completion time · {number(detail.data.duration, ' s')}</p>
            <AnswerReview result={detail.data.result} />
          </> : <p className="text-muted-foreground">This attempt has no submitted result.</p>}
      </div>
    </SheetContent>
  </Sheet>;
}

function ParticipantTable({ data, page, setPage, onReview }: {
  data: Participants; page: number; setPage: (page: number) => void; onReview: (id: string) => void;
}) {
  const pages = Math.max(1, Math.ceil(data.total / data.pageSize));
  if (!data.total && page === 1) return <p className="py-8 text-muted-foreground">No participant results match these filters.</p>;
  return <div className="flex flex-col gap-4">
    <Table>
      <TableHeader><TableRow>
        {['Rank', 'Participant', 'Attempt date', 'Marks obtained', 'Maximum marks', 'Percentage', 'Correct', 'Incorrect',
          'Unanswered', 'Marks deducted', 'Time', 'Status', 'Details'].map((label) => <TableHead key={label}>{label}</TableHead>)}
      </TableRow></TableHeader>
      <TableBody>{data.rows.map((row) => <TableRow key={row.id} className="tabular-nums">
        <TableCell>{row.rank ?? '—'}</TableCell>
        <TableCell className="font-medium">{row.participant}</TableCell>
        <TableCell>{new Date(row.date).toLocaleString()}</TableCell>
        <TableCell>{number(row.score)}</TableCell><TableCell>{number(row.maximumMarks)}</TableCell><TableCell>{number(row.percentage, '%')}</TableCell>
        <TableCell>{number(row.correct)}</TableCell><TableCell>{number(row.incorrect)}</TableCell><TableCell>{number(row.unanswered)}</TableCell>
        <TableCell>{number(row.deducted)}</TableCell><TableCell>{number(row.duration, ' s')}</TableCell>
        <TableCell><Badge variant="secondary">{statusLabels[row.status]}</Badge></TableCell>
        <TableCell><Button variant="ghost" size="sm" aria-label={`View attempt by ${row.participant}`} onClick={() => onReview(row.id)}>View</Button></TableCell>
      </TableRow>)}</TableBody>
    </Table>
    <nav aria-label="Participant result pages" className="flex flex-wrap items-center justify-end gap-2">
      <span className="text-muted-foreground">Page {page} of {data.total ? pages : '—'}</span>
      <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
      <Button variant="outline" size="sm" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</Button>
    </nav>
  </div>;
}

export function QuizAnalyticsDashboard({ quiz }: { quiz: { id: string; title: string; isPublished: boolean } }) {
  const [range, setRange] = useState('all');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [status, setStatus] = useState('all');
  const [search, setSearch] = useState('');
  const [submittedSearch, setSubmittedSearch] = useState('');
  const [tab, setTab] = useState('overview');
  const [view, setView] = useState('attempts');
  const [sort, setSort] = useState('date');
  const [order, setOrder] = useState('desc');
  const [page, setPage] = useState(1);
  const [attemptId, setAttemptId] = useState<string | null>(null);

  const url = `/api/quizzes/${quiz.id}/analytics`;
  const query = new URLSearchParams({ range, status, search: submittedSearch });
  const valid = range !== 'custom' || Boolean(from && to && from <= to);
  if (range === 'custom') {
    query.set('from', from);
    query.set('to', to);
  }
  const participantQuery = new URLSearchParams(query);
  participantQuery.set('view', view);
  participantQuery.set('sort', sort);
  participantQuery.set('order', order);
  const exportQuery = participantQuery.toString();
  participantQuery.set('page', String(page));

  const analytics = useAnalyticsData<DashboardData>(valid ? `${url}?${query}` : null);
  const participants = useAnalyticsData<Participants>(valid && tab === 'participants' ? `${url}/participants?${participantQuery}` : null);
  const data = analytics?.data;

  return <main className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-8 sm:px-6 lg:px-8">
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="flex min-w-0 flex-col gap-2">
        <Link href="/dashboard/my-quizzes" className="flex w-fit items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft aria-hidden className="size-4" /> My quizzes
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="break-words text-2xl font-bold tracking-tight sm:text-3xl">{quiz.title}</h1>
          <Badge variant="secondary">{quiz.isPublished ? 'Published' : 'Draft'}</Badge>
        </div>
      </div>
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="outline" disabled={!data} />}>
          <Download data-icon="inline-start" /> Export CSV
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem render={<a href={`${url}/export?${exportQuery}&format=participants`} />}>
            {view === 'leaderboard' ? 'Leaderboard' : 'Participant results'}
          </DropdownMenuItem>
          <DropdownMenuItem render={<a href={`${url}/export?${query}&format=questions`} />}>Question analytics</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </header>

    <form onSubmit={(event) => { event.preventDefault(); setPage(1); setSubmittedSearch(search.trim()); }}>
      <FieldGroup className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Control label="Date range" value={range} onChange={(value) => { setPage(1); setRange(value); }}
          items={{ all: 'All time', '7': 'Last 7 days', '30': 'Last 30 days', '90': 'Last 90 days', custom: 'Custom range' }} />
        {range === 'custom' && <>
          <Field><FieldLabel htmlFor="analytics-from">Start date (UTC)</FieldLabel>
            <Input id="analytics-from" type="date" value={from} max={to || undefined} onChange={(event) => { setPage(1); setFrom(event.target.value); }} /></Field>
          <Field><FieldLabel htmlFor="analytics-to">End date (UTC)</FieldLabel>
            <Input id="analytics-to" type="date" value={to} min={from || undefined} onChange={(event) => { setPage(1); setTo(event.target.value); }} /></Field>
        </>}
        <Control label="Attempt status" value={status} onChange={(value) => { setPage(1); setStatus(value); }}
          items={{ all: 'All statuses', ...statusLabels }} />
        <Field className="sm:col-span-2">
          <FieldLabel htmlFor="participant-search">Participant name</FieldLabel>
          <div className="flex gap-2">
            <Input id="participant-search" type="search" maxLength={100} value={search}
              onChange={(event) => setSearch(event.target.value)} placeholder="Search by name" />
            <Button type="submit" variant="outline">Search</Button>
          </div>
        </Field>
      </FieldGroup>
    </form>

    {!valid ? <p role="status" className="text-muted-foreground">Choose a start and end date to apply the custom range.</p> :
      analytics?.error ? <AnalyticsError message={analytics.error} /> : !data ? <Loading /> :
      <Tabs value={tab} onValueChange={setTab} className="gap-4">
        <TabsList className="w-full sm:w-fit">
          <TabsTrigger value="overview">Overview</TabsTrigger><TabsTrigger value="performance">Performance</TabsTrigger>
          <TabsTrigger value="questions">Questions</TabsTrigger><TabsTrigger value="participants">Participants</TabsTrigger>
        </TabsList>
        {data.metrics.attempts === 0 && <Alert><AlertTitle>No matching attempts</AlertTitle><AlertDescription>Results will appear when attempts match the selected filters.</AlertDescription></Alert>}
        <TabsContent value="overview"><Overview {...data} /></TabsContent>
        <TabsContent value="performance"><PerformanceCharts charts={data.charts} questions={data.questions} /></TabsContent>
        <TabsContent value="questions"><Questions questions={data.questions} /></TabsContent>
        <TabsContent value="participants" className="flex min-w-0 flex-col gap-4">
          <FieldGroup className="grid gap-3 sm:grid-cols-3">
            <Control label="Results view" value={view} onChange={(value) => { setPage(1); setView(value); }}
              items={{ attempts: 'All attempts', leaderboard: 'Leaderboard' }} />
            <Control label="Sort by" value={sort} onChange={(value) => { setPage(1); setSort(value); }}
              items={{ date: 'Attempt date', score: 'Marks obtained', percentage: 'Percentage', time: 'Completion time' }} disabled={view === 'leaderboard'} />
            <Control label="Sort order" value={order} onChange={(value) => { setPage(1); setOrder(value); }}
              items={{ desc: 'Descending', asc: 'Ascending' }} disabled={view === 'leaderboard'} />
          </FieldGroup>
          <p className="text-muted-foreground">{view === 'leaderboard'
            ? 'One completed attempt per participant, ranked by highest percentage and then shortest completion time.'
            : 'Each row represents one attempt. Ranks are available in the leaderboard.'}</p>
          {participants?.error ? <AnalyticsError message={participants.error} /> :
            participants?.data ? <ParticipantTable data={participants.data} page={page} setPage={setPage} onReview={setAttemptId} /> : <Loading />}
        </TabsContent>
      </Tabs>}
    <AttemptSheet url={url} attemptId={attemptId} onClose={() => setAttemptId(null)} />
  </main>;
}
