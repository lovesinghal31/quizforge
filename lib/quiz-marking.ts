import { Prisma } from '@/generated/prisma/client';
import type { QuizFormValues } from '@/lib/validations/quiz';

export function maximumMarks(questions: { positiveMarks: Prisma.Decimal | string }[]) {
  return questions.reduce((total, question) => total.plus(question.positiveMarks), new Prisma.Decimal(0));
}

export function scorePercentage(score: Prisma.Decimal | number, maximum: Prisma.Decimal | number) {
  return Number(maximum) === 0 ? 0 : new Prisma.Decimal(score).times(100).div(maximum).toNumber();
}

type ExistingQuestion = {
  id: string;
  text: string;
  explanation: string | null;
  options: { id: string; text: string; isCorrect: boolean }[];
};

export function quizQuestionWrites(quiz: QuizFormValues, existing: ExistingQuestion[] = []) {
  const byId = new Map(existing.map((question) => [question.id, question]));
  const reused = new Set<string>();
  return quiz.questions.map((question, index) => {
    const marks = quiz.markingMode === 'CUSTOM' ? question : quiz;
    const previous = question.id ? byId.get(question.id) : undefined;
    const unchanged = previous && !reused.has(previous.id) && previous.text === question.text
      && previous.options.length === question.options.length
      && question.options.every((option, i) => option.text === previous.options[i].text
        && option.isCorrect === previous.options[i].isCorrect);
    if (unchanged) reused.add(previous.id);
    return {
      id: unchanged ? previous.id : undefined,
      text: question.text,
      explanation: unchanged ? previous.explanation : undefined,
      position: index + 1,
      positiveMarks: quiz.markingMode === 'DEFAULT' ? '1' : marks.positiveMarks!,
      negativeMarks: quiz.markingMode !== 'DEFAULT' && quiz.negativeMarking ? marks.negativeMarks! : '0',
      options: {
        create: question.options.map((option, i) => ({
          id: unchanged ? previous.options[i].id : undefined,
          text: option.text,
          isCorrect: option.isCorrect,
          position: i + 1,
        })),
      },
    };
  });
}
