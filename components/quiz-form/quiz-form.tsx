'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field';
import { SelectGroup } from '@/components/ui/select';
import { quizFormSchema, type MarkingMode } from '@/lib/validations/quiz';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { DeleteQuizDialog } from './delete-quiz-dialog';
import { toast } from '@/components/ui/toast';
import { ArrowLeftIcon, PlusIcon, Trash2Icon, Loader2Icon } from 'lucide-react';

const CATEGORIES = [
  'Programming',
  'Web Development',
  'Computer Networks',
  'Database Systems',
  'Operating Systems',
  'Cloud Computing',
  'General Computer Science',
];

const OPTION_LETTERS = ['A', 'B', 'C', 'D'];

export interface QuizInitialData {
  id?: string;
  title: string;
  description?: string | null;
  category: string;
  difficulty: 'EASY' | 'MEDIUM' | 'HARD';
  timeLimitMinutes: number;
  isPublished?: boolean;
  markingMode?: MarkingMode;
  questions: Array<{
    id?: string;
    text: string;
    positiveMarks?: string;
    negativeMarks?: string;
    options: Array<{
      id?: string;
      text: string;
      isCorrect: boolean;
    }>;
  }>;
}

interface QuestionState {
  id?: string;
  positiveMarks: string;
  negativeMarks: string;
  text: string;
  options: string[];
  correctIndex: number;
}

interface QuizFormProps {
  initialData?: QuizInitialData;
  isEditing?: boolean;
}

export function QuizForm({ initialData, isEditing = false }: QuizFormProps) {
  const router = useRouter();

  // Basic quiz fields
  const [title, setTitle] = React.useState(initialData?.title || '');
  const [description, setDescription] = React.useState(initialData?.description || '');
  const [category, setCategory] = React.useState(initialData?.category || 'Programming');
  const [difficulty, setDifficulty] = React.useState<'EASY' | 'MEDIUM' | 'HARD'>(
    initialData?.difficulty || 'MEDIUM'
  );
  const [timeLimitMinutes, setTimeLimitMinutes] = React.useState(
    initialData?.timeLimitMinutes || 10
  );

  const [markingMode, setMarkingMode] = React.useState<MarkingMode>(initialData?.markingMode ?? 'DEFAULT');
  const [positiveMarks, setPositiveMarks] = React.useState(initialData?.questions[0]?.positiveMarks ?? '1');
  const [negativeMarks, setNegativeMarks] = React.useState(initialData?.questions[0]?.negativeMarks ?? '0');
  const [negativeMarking, setNegativeMarking] = React.useState(
    initialData?.questions.some((question) => Number(question.negativeMarks) > 0) ?? false
  );
  const [markingError, setMarkingError] = React.useState('');

  // Questions state
  const [questions, setQuestions] = React.useState<QuestionState[]>(() => {
    if (initialData?.questions && initialData.questions.length > 0) {
      return initialData.questions.map((q) => {
        const correctIdx = q.options.findIndex((opt) => opt.isCorrect);
        return {
          id: q.id,
          positiveMarks: q.positiveMarks ?? '1',
          negativeMarks: q.negativeMarks ?? '0',
          text: q.text,
          options: q.options.map((opt) => opt.text),
          correctIndex: correctIdx >= 0 ? correctIdx : 0,
        };
      });
    }
    return [{ text: '', options: ['', '', '', ''], correctIndex: 0, positiveMarks: '1', negativeMarks: '0' }];
  });

  const [isSubmitting, setIsSubmitting] = React.useState(false);

  // Add question
  const addQuestion = () => {
    setQuestions((prev) => [
      ...prev,
      { text: '', options: ['', '', '', ''], correctIndex: 0, positiveMarks, negativeMarks },
    ]);
  };

  // Remove question
  const removeQuestion = (qIndex: number) => {
    if (questions.length <= 1) {
      toast.add({
        title: 'Cannot remove question',
        description: 'A quiz must have at least one question.',
        type: 'warning',
      });
      return;
    }
    setQuestions((prev) => prev.filter((_, idx) => idx !== qIndex));
  };

  // Update question text
  const updateQuestionText = (qIndex: number, text: string) => {
    setQuestions((prev) =>
      prev.map((q, idx) => (idx === qIndex ? { ...q, text } : q))
    );
  };

  // Update option text
  const updateOptionText = (qIndex: number, optIndex: number, text: string) => {
    setQuestions((prev) =>
      prev.map((q, idx) => {
        if (idx !== qIndex) return q;
        const newOptions = [...q.options];
        newOptions[optIndex] = text;
        return { ...q, options: newOptions };
      })
    );
  };

  // Set correct answer
  const setCorrectOption = (qIndex: number, correctIndex: number) => {
    setQuestions((prev) =>
      prev.map((q, idx) => (idx === qIndex ? { ...q, correctIndex } : q))
    );
  };

  // Submit handler
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    // Client-side quick checks
    if (!title.trim()) {
      toast.add({ title: 'Title required', description: 'Please enter a quiz title.', type: 'error' });
      return;
    }

    for (let i = 0; i < questions.length; i++) {
      const q = questions[i];
      if (!q.text.trim()) {
        toast.add({
          title: 'Empty question',
          description: `Question ${i + 1} has no text.`,
          type: 'error',
        });
        return;
      }
      for (let j = 0; j < 4; j++) {
        if (!q.options[j].trim()) {
          toast.add({
            title: 'Empty option',
            description: `Question ${i + 1}, Option ${OPTION_LETTERS[j]} cannot be empty.`,
            type: 'error',
          });
          return;
        }
      }
    }

    setMarkingError('');
    const payload = {
      title: title.trim(),
      description: description.trim(),
      category,
      difficulty,
      timeLimitMinutes: Number(timeLimitMinutes),
      markingMode,
      negativeMarking: markingMode !== 'DEFAULT' && negativeMarking,
      positiveMarks: markingMode === 'UNIFORM' ? positiveMarks : undefined,
      negativeMarks: markingMode === 'UNIFORM' && negativeMarking ? negativeMarks : undefined,
      questions: questions.map((q) => ({
        id: q.id,
        positiveMarks: markingMode === 'CUSTOM' ? q.positiveMarks : undefined,
        negativeMarks: markingMode === 'CUSTOM' && negativeMarking ? q.negativeMarks : undefined,
        text: q.text.trim(),
        options: q.options.map((optText, optIdx) => ({
          text: optText.trim(),
          isCorrect: optIdx === q.correctIndex,
        })),
      })),
    };

    const validation = quizFormSchema.safeParse(payload);
    if (!validation.success) {
      const issue = validation.error.issues[0];
      const message = issue.path[0] === 'questions'
        ? `Question ${Number(issue.path[1]) + 1}. ${issue.message}`
        : issue.message;
      if (issue.path.some((part) => part === 'positiveMarks' || part === 'negativeMarks')) setMarkingError(message);
      toast.add({ title: 'Check quiz settings', description: message, type: 'error' });
      return;
    }

    setIsSubmitting(true);
    try {
      const endpoint = isEditing && initialData?.id ? `/api/quizzes/${initialData.id}` : '/api/quizzes';
      const method = isEditing && initialData?.id ? 'PUT' : 'POST';

      const res = await fetch(endpoint, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();

      if (!res.ok || data.error) {
        toast.add({ title: 'Failed to save quiz', description: data.error || 'Server error', type: 'error' });
        setIsSubmitting(false);
      } else {
        toast.add({
          title: isEditing ? 'Quiz updated!' : 'Quiz created!',
          description: 'Your quiz is now live and ready to take.',
          type: 'success',
        });
        router.push('/dashboard/my-quizzes');
        router.refresh();
      }
    } catch {
      toast.add({ title: 'Network error', description: 'Could not connect to server.', type: 'error' });
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="mx-auto w-full max-w-4xl space-y-8 pb-16">
      {/* Top Header */}
      <div className="flex flex-col gap-4 border-b pb-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link
            href="/dashboard/my-quizzes"
            className="mb-2 inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors"
          >
            <ArrowLeftIcon className="size-3.5" />
            <span>Back to My Quizzes</span>
          </Link>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            {isEditing ? 'Edit Quiz' : 'Create New Quiz'}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Enter quiz details, questions, 4 options per question, and select the correct answer.
          </p>
        </div>

        <div className="flex items-center gap-3">
          {isEditing && initialData?.id && (
            <Button variant="outline" render={<Link href={`/dashboard/my-quizzes/${initialData.id}/analytics`} />}>Analytics</Button>
          )}
          {isEditing && initialData?.id && (
            <DeleteQuizDialog
              quizId={initialData.id}
              quizTitle={title || 'this quiz'}
              redirectToMyQuizzes
              trigger={
                <Button type="button" variant="destructive" size="sm" className="gap-1.5">
                  <Trash2Icon className="size-4" />
                  <span>Delete</span>
                </Button>
              }
            />
          )}

          <Button type="submit" disabled={isSubmitting} className="gap-2 font-semibold">
            {isSubmitting ? (
              <>
                <Loader2Icon className="size-4 animate-spin" />
                <span>Saving...</span>
              </>
            ) : (
              <span>{isEditing ? 'Save Changes' : 'Create & Publish Quiz'}</span>
            )}
          </Button>
        </div>
      </div>

      {/* Quiz Details Card */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Quiz Details</CardTitle>
          <CardDescription>Basic information about your assessment</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="quiz-title">Quiz Title *</Label>
            <Input
              id="quiz-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. JavaScript ES6 Essentials"
              required
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="quiz-desc">Description (Optional)</Label>
            <Textarea
              id="quiz-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Brief overview of what this quiz covers..."
              rows={2}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
            <div className="space-y-2">
              <Label>Category</Label>
              <Select value={category} onValueChange={(v) => v && setCategory(v)}>
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Select category" />
                </SelectTrigger>
                <SelectContent>
                  {CATEGORIES.map((cat) => (
                    <SelectItem key={cat} value={cat}>
                      {cat}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Difficulty</Label>
              <Select
                value={difficulty}
                onValueChange={(v) => v && setDifficulty(v as 'EASY' | 'MEDIUM' | 'HARD')}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Select difficulty" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="EASY">Easy</SelectItem>
                  <SelectItem value="MEDIUM">Medium</SelectItem>
                  <SelectItem value="HARD">Hard</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="quiz-time">Time Limit (Minutes)</Label>
              <Input
                id="quiz-time"
                type="number"
                min={1}
                max={180}
                value={timeLimitMinutes}
                onChange={(e) => setTimeLimitMinutes(Number(e.target.value))}
                required
              />
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Marking scheme</CardTitle>
          <CardDescription>Unanswered questions earn 0 marks. Deductions can bring the total below zero.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="marking-mode">Marking mode</FieldLabel>
              <Select items={{ DEFAULT: 'Default', UNIFORM: 'Uniform', CUSTOM: 'Custom' }}
                value={markingMode} onValueChange={(value) => value && setMarkingMode(value)}>
                <SelectTrigger id="marking-mode"><SelectValue /></SelectTrigger>
                <SelectContent><SelectGroup>
                  <SelectItem value="DEFAULT">Default</SelectItem>
                  <SelectItem value="UNIFORM">Uniform</SelectItem>
                  <SelectItem value="CUSTOM">Custom</SelectItem>
                </SelectGroup></SelectContent>
              </Select>
            </Field>
            {markingMode !== 'DEFAULT' && (
              <Field orientation="horizontal">
                <Switch id="negative-marking" aria-labelledby="negative-marking-label" checked={negativeMarking} onCheckedChange={setNegativeMarking} />
                <FieldLabel id="negative-marking-label" htmlFor="negative-marking">Enable negative marking</FieldLabel>
              </Field>
            )}
            {markingMode !== 'DEFAULT' && (
              <MarkInputs prefix="scheme" positive={positiveMarks} negative={negativeMarks} enabled={negativeMarking}
                onPositive={setPositiveMarks} onNegative={setNegativeMarks} />
            )}
          </FieldGroup>
          {markingMode === 'CUSTOM' && (
            <Button type="button" variant="outline" className="self-start" onClick={() => setQuestions((current) =>
              current.map((question) => ({ ...question, positiveMarks, negativeMarks }))
            )}>Apply these marks to all questions</Button>
          )}
          <div className="rounded-lg border bg-muted/30 p-3 text-sm">
            <p className="font-semibold">Maximum marks: {previewMaximum(questions.map((question) =>
              markingMode === 'DEFAULT' ? '1' : markingMode === 'UNIFORM' ? positiveMarks : question.positiveMarks
            ))}</p>
            <p className="text-muted-foreground">
              {markingMode === 'CUSTOM' ? 'Marks and deductions are set on each question.'
                : `Correct +${markingMode === 'DEFAULT' ? '1' : positiveMarks || '—'} · Incorrect ${markingMode === 'UNIFORM' && negativeMarking ? `−${negativeMarks || '—'}` : '0'} · Unanswered 0`}
            </p>
          </div>
          {markingError && <p role="alert" className="text-sm text-destructive">{markingError}</p>}
        </CardContent>
      </Card>

      {/* Questions Section */}
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold tracking-tight">
            Questions ({questions.length})
          </h2>
          <Button type="button" variant="outline" size="sm" onClick={addQuestion} className="gap-1.5">
            <PlusIcon className="size-4" />
            <span>Add Question</span>
          </Button>
        </div>

        {questions.map((question, qIdx) => (
          <Card key={qIdx} className="border shadow-xs">
            <CardHeader className="bg-muted/30 pb-3 flex flex-row items-center justify-between border-b">
              <span className="font-semibold text-sm">Question {qIdx + 1}</span>
              {questions.length > 1 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => removeQuestion(qIdx)}
                  className="text-muted-foreground hover:text-destructive h-8 px-2"
                >
                  <Trash2Icon className="size-4" />
                  <span className="sr-only">Remove Question {qIdx + 1}</span>
                </Button>
              )}
            </CardHeader>

            <CardContent className="space-y-4 pt-4">
              <div className="space-y-1.5">
                <Label htmlFor={`q-${qIdx}-text`}>Question Text *</Label>
                <Input
                  id={`q-${qIdx}-text`}
                  value={question.text}
                  onChange={(e) => updateQuestionText(qIdx, e.target.value)}
                  placeholder="e.g. Which keyword declares a block-scoped variable in JavaScript?"
                  required
                />
              </div>

              {markingMode === 'CUSTOM' && (
                <MarkInputs prefix={`marks-${qIdx}`} positive={question.positiveMarks} negative={question.negativeMarks}
                  enabled={negativeMarking}
                  onPositive={(value) => setQuestions((current) => current.map((q, i) => i === qIdx ? { ...q, positiveMarks: value } : q))}
                  onNegative={(value) => setQuestions((current) => current.map((q, i) => i === qIdx ? { ...q, negativeMarks: value } : q))} />
              )}

              {/* 4 Options with Radio button to mark the correct one */}
              <div className="space-y-2 pt-2">
                <Label className="text-xs text-muted-foreground uppercase tracking-wider font-semibold">
                  Options (Select radio button for the correct answer)
                </Label>

                <RadioGroup
                  value={String(question.correctIndex)}
                  onValueChange={(val) => setCorrectOption(qIdx, Number(val))}
                  className="gap-2.5"
                >
                  {question.options.map((optText, optIdx) => {
                    const letter = OPTION_LETTERS[optIdx];
                    const isCorrect = question.correctIndex === optIdx;

                    return (
                      <div
                        key={optIdx}
                        className={`flex items-center gap-3 rounded-lg border p-2.5 transition-colors ${
                          isCorrect
                            ? 'border-emerald-500/50 bg-emerald-500/5 ring-1 ring-emerald-500/20'
                            : 'border-border'
                        }`}
                      >
                        <RadioGroupItem
                          value={String(optIdx)}
                          id={`q-${qIdx}-opt-${optIdx}`}
                        />
                        <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-muted text-xs font-bold">
                          {letter}
                        </span>
                        <Input
                          value={optText}
                          onChange={(e) => updateOptionText(qIdx, optIdx, e.target.value)}
                          placeholder={`Option ${letter} text`}
                          className="h-9 flex-1"
                          required
                        />
                        {isCorrect && (
                          <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 shrink-0 pr-1">
                            Correct
                          </span>
                        )}
                      </div>
                    );
                  })}
                </RadioGroup>
              </div>
            </CardContent>
          </Card>
        ))}

        {/* Add question footer button */}
        <Button
          type="button"
          variant="outline"
          onClick={addQuestion}
          className="w-full gap-2 py-6 border-dashed"
        >
          <PlusIcon className="size-4" />
          <span>Add Another Question</span>
        </Button>
      </div>

      {/* Bottom Submit Row */}
      <div className="flex items-center justify-end gap-3 pt-4 border-t">
        <Link href="/dashboard/my-quizzes">
          <Button type="button" variant="ghost">Cancel</Button>
        </Link>
        <Button type="submit" disabled={isSubmitting} size="lg" className="gap-2 font-semibold px-8">
          {isSubmitting ? (
            <>
              <Loader2Icon className="size-4 animate-spin" />
              <span>Saving...</span>
            </>
          ) : (
            <span>{isEditing ? 'Save Changes' : 'Create & Publish Quiz'}</span>
          )}
        </Button>
      </div>
    </form>
  );
}

function previewMaximum(marks: string[]) {
  if (marks.some((value) => !/^\d{1,6}(\.\d{1,4})?$/.test(value) || Number(value) <= 0)) return '—';
  const units = marks.reduce((total, value) => total + Math.round(Number(value) * 10000), 0);
  return new Intl.NumberFormat(undefined, { maximumFractionDigits: 4 }).format(units / 10000);
}

function MarkInputs({ prefix, positive, negative, enabled, onPositive, onNegative }: {
  prefix: string;
  positive: string;
  negative: string;
  enabled: boolean;
  onPositive: (value: string) => void;
  onNegative: (value: string) => void;
}) {
  return (
    <FieldGroup className="grid gap-3 sm:grid-cols-2">
      <Field>
        <FieldLabel htmlFor={`${prefix}-positive`}>Correct answer marks</FieldLabel>
        <Input id={`${prefix}-positive`} inputMode="decimal" value={positive} onChange={(event) => onPositive(event.target.value)} />
      </Field>
      {enabled && <Field>
        <FieldLabel htmlFor={`${prefix}-negative`}>Incorrect answer deduction</FieldLabel>
        <Input id={`${prefix}-negative`} inputMode="decimal" value={negative} onChange={(event) => onNegative(event.target.value)} />
      </Field>}
    </FieldGroup>
  );
}
