import { z } from 'zod';

export const markingModes = ['DEFAULT', 'UNIFORM', 'CUSTOM'] as const;
export type MarkingMode = (typeof markingModes)[number];

const decimalMarks = z.union([z.string(), z.number()])
  .transform(String)
  .pipe(z.string().regex(/^\d{1,6}(\.\d{1,4})?$/, 'Enter up to six whole digits and four decimal places.'));
const positiveMarks = decimalMarks.refine((value) => Number(value) > 0, 'Positive marks must be greater than zero.');

export const quizFormSchema = z.object({
  title: z.string().trim().min(3, 'Title must be at least 3 characters.').max(120),
  description: z.string().trim().optional(),
  category: z.string().trim().min(2, 'Category is required.'),
  difficulty: z.enum(['EASY', 'MEDIUM', 'HARD']),
  timeLimitMinutes: z.number().int().min(1, 'Time limit must be at least 1 minute.').max(180),
  markingMode: z.enum(markingModes).default('DEFAULT'),
  positiveMarks: positiveMarks.optional(),
  negativeMarks: decimalMarks.optional(),
  negativeMarking: z.boolean().default(false),
  questions: z
    .array(
      z.object({
        id: z.string().optional(),
        text: z.string().trim().min(1, 'Question text cannot be empty.'),
        positiveMarks: positiveMarks.optional(),
        negativeMarks: decimalMarks.optional(),
        options: z
          .array(
            z.object({
              id: z.string().optional(),
              text: z.string().trim().min(1, 'Option text cannot be empty.'),
              isCorrect: z.boolean(),
            })
          )
          .length(4, 'Each question must have exactly 4 options.'),
      })
    )
    .min(1, 'A quiz must contain at least one question.'),
}).superRefine((quiz, ctx) => {
  function requireMarks(marks: { positiveMarks?: string; negativeMarks?: string }, path: (string | number)[]) {
    if (marks.positiveMarks === undefined) {
      ctx.addIssue({ code: 'custom', path: [...path, 'positiveMarks'], message: 'Enter positive marks.' });
    }
    if (quiz.negativeMarking && marks.negativeMarks === undefined) {
      ctx.addIssue({ code: 'custom', path: [...path, 'negativeMarks'], message: 'Enter a deduction, or enter 0 for no deduction.' });
    }
  }

  if (quiz.markingMode === 'UNIFORM') requireMarks(quiz, []);
  quiz.questions.forEach((question, index) => {
    if (quiz.markingMode === 'CUSTOM') requireMarks(question, ['questions', index]);
    if (question.options.filter((option) => option.isCorrect).length !== 1) {
      ctx.addIssue({ code: 'custom', path: ['questions', index, 'options'], message: 'Each question needs exactly one correct answer.' });
    }
  });
});

export type QuizFormValues = z.infer<typeof quizFormSchema>;
