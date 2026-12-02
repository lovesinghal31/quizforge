import { z } from 'zod';

export const startQuizSchema = z.object({ attemptId: z.uuid() });
export const submitQuizSchema = startQuizSchema.extend({
  answers: z.record(z.string(), z.string()),
});

export interface ReviewedAnswer {
  id: string;
  text: string;
  explanation: string | null;
  position: number;
  positiveMarks: string;
  negativeMarks: string;
  options: { id: string; text: string; isCorrect: boolean }[];
  selectedOptionId: string | null;
  marksAwarded: number;
  outcome: 'correct' | 'incorrect' | 'unanswered';
}

export interface QuizResult {
  score: number;
  maximumMarks: number;
  totalQuestions: number;
  correctAnswers: number;
  percentage: number;
  answers: ReviewedAnswer[];
}
