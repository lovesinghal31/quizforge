'use client';

import type { ReactNode } from 'react';
import {
  Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart,
  Scatter, ScatterChart, XAxis, YAxis,
} from 'recharts';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart';
import type { AnalyticsOverview, QuestionAnalytics } from '@/lib/quiz-analytics';

type ChartDatum = { label: string; [key: string]: number | string | null };

const colors = ['var(--chart-1)', 'var(--chart-2)', 'var(--chart-3)'];

function ChartCard({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return <Card className="min-w-0">
    <CardHeader>
      <CardTitle>{title}</CardTitle>
      <CardDescription>{description}</CardDescription>
    </CardHeader>
    <CardContent>{children ?? <p className="py-12 text-center text-muted-foreground">No matching data</p>}</CardContent>
  </Card>;
}

function SeriesChart({ title, description, data, series = 'value', unit, kind, names }: {
  title: string;
  description: string;
  data: ChartDatum[];
  series?: string;
  unit: string;
  kind: 'line' | 'bar' | 'horizontal';
  names?: Map<string, string>;
}) {
  const config = { [series]: { label: unit, color: colors[0] } } satisfies ChartConfig;
  const format = (label: unknown) => names?.get(String(label)) ?? String(label);
  const tooltip = <ChartTooltip content={<ChartTooltipContent labelFormatter={format} />} />;
  const chart = kind === 'line' ? (
    <LineChart accessibilityLayer data={data} margin={{ right: 12 }}>
      <CartesianGrid vertical={false} />
      <XAxis dataKey="label" tickMargin={8} minTickGap={20} />
      <YAxis width={50} />
      {tooltip}
      <Line type="linear" dataKey={series} stroke={colors[0]} strokeWidth={2} isAnimationActive={false} />
    </LineChart>
  ) : kind === 'horizontal' ? (
    <BarChart accessibilityLayer data={data} layout="vertical" margin={{ right: 12 }}>
      <CartesianGrid horizontal={false} />
      <XAxis type="number" domain={[0, 100]} />
      <YAxis type="category" dataKey="label" width={74} />
      {tooltip}
      <Bar dataKey={series} fill={colors[0]} radius={4} isAnimationActive={false} />
    </BarChart>
  ) : (
    <BarChart accessibilityLayer data={data} margin={{ right: 12 }}>
      <CartesianGrid vertical={false} />
      <XAxis dataKey="label" tickMargin={8} minTickGap={12} />
      <YAxis width={50} />
      {tooltip}
      <Bar dataKey={series} fill={colors[0]} radius={4} isAnimationActive={false} />
    </BarChart>
  );

  return <ChartCard title={title} description={description}>
    {data.some((row) => row[series] !== null) ? (
      <div className="overflow-auto max-h-[32rem]">
        <ChartContainer aria-label={title} config={config} className="aspect-auto w-full"
          style={{ height: kind === 'horizontal' ? Math.max(250, data.length * 26 + 46) : 250 }}>
          {chart}
        </ChartContainer>
      </div>
    ) : null}
  </ChartCard>;
}

function Donut({ title, description, data }: { title: string; description: string; data: { label: string; value: number }[] }) {
  const config = Object.fromEntries(data.map((row) => [row.label, { label: row.label }]));
  return <ChartCard title={title} description={description}>
    {data.some((row) => row.value > 0) ? (
      <>
        <ChartContainer aria-label={title} config={config} className="aspect-auto h-[220px] w-full">
          <PieChart accessibilityLayer>
            <ChartTooltip content={<ChartTooltipContent nameKey="label" hideLabel />} />
            <Pie data={data} nameKey="label" dataKey="value" innerRadius="52%" outerRadius="83%" isAnimationActive={false}>
              {data.map((row, index) => <Cell key={row.label} fill={colors[index]} />)}
            </Pie>
          </PieChart>
        </ChartContainer>
        <ul aria-label="Legend" className="flex flex-wrap justify-center gap-x-3 gap-y-1 text-xs">
          {data.map((row, index) => <li key={row.label} className="flex items-center gap-1.5">
            <span aria-hidden className="size-2 rounded-full" style={{ backgroundColor: colors[index] }} />
            {row.label} ({row.value})
          </li>)}
        </ul>
      </>
    ) : null}
  </ChartCard>;
}

export function PerformanceCharts({ charts, questions }: { charts: AnalyticsOverview['charts']; questions: QuestionAnalytics[] }) {
  const observed = questions.filter((question) => question.observed > 0);
  const questionSeries = observed.map((question, index) => ({
    label: `Q${question.position}${question.current ? '' : ' (old)'} #${index + 1}`,
    accuracy: question.accuracy, average: question.averageMarks,
  }));
  const questionNames = new Map(questionSeries.map((item, index) => [item.label, observed[index].text]));
  const scatterConfig = {
    score: { label: 'Marks obtained', color: colors[0] }, time: { label: 'Completion time (s)' },
  };

  return <div className="grid gap-4 lg:grid-cols-2">
    <SeriesChart title="Attempts over time" description="Attempts started each day (UTC)." data={charts.timeline} series="attempts" unit="Attempts" kind="line" />
    <SeriesChart title="Average percentage over time" description="Completed attempts grouped by start date (UTC)." data={charts.timeline} series="percentage" unit="Average percentage (%)" kind="line" />
    <SeriesChart title="Score distribution" description="Net marks from completed attempts." data={charts.scores} unit="Attempts" kind="bar" />
    <SeriesChart title="Completion time distribution" description="Completed attempts with recorded durations." data={charts.duration} unit="Attempts" kind="bar" />
    <Donut title="Answer distribution" description="Recorded outcomes for completed attempts." data={charts.answers} />
    <Donut title="Attempt status" description="Status of all matching attempts." data={charts.statuses} />
    <SeriesChart title="Question accuracy" description="Correct answers as a share of recorded outcomes." data={questionSeries} series="accuracy" unit="Accuracy (%)" kind="horizontal" names={questionNames} />
    <SeriesChart title="Average marks by question" description="Net marks per recorded outcome, including unanswered questions." data={questionSeries} series="average" unit="Average marks" kind="bar" names={questionNames} />
    <ChartCard title="Score and completion time" description="Each point represents one completed attempt with a recorded duration.">
      {charts.scatter.length ? <ChartContainer aria-label="Score versus completion time" config={scatterConfig} className="aspect-auto h-[250px] w-full">
        <ScatterChart accessibilityLayer margin={{ bottom: 18, right: 16 }}>
          <CartesianGrid />
          <XAxis type="number" dataKey="time" name="Completion time" unit=" s" label={{ value: 'Seconds', position: 'bottom' }} />
          <YAxis type="number" dataKey="score" name="Marks obtained" width={55} domain={['dataMin', 'dataMax']} />
          <ChartTooltip content={<ChartTooltipContent hideLabel />} />
          <Scatter data={charts.scatter} fill={colors[0]} isAnimationActive={false} />
        </ScatterChart>
      </ChartContainer> : null}
    </ChartCard>
    <SeriesChart title="Negative marking impact" description="Positive marks earned and marks deducted across completed attempts."
      data={charts.statuses[0].value ? charts.impact : []} unit="Marks" kind="bar" />
  </div>;
}
