import type { QuizResult } from '@/lib/validations/attempt';

export function AnswerReview({ result }: { result: QuizResult }) {
  const { answers, totalQuestions } = result;
  return (
    <section className="flex flex-col gap-3" aria-label="Answer review">
      <h2 className="font-semibold">Answer review</h2>
      {answers.length < totalQuestions && <p className="text-sm text-muted-foreground">Answer details are unavailable for some questions in this historical attempt.</p>}
      {answers.map((answer, index) => (
        <details key={answer.id} className="rounded-lg border p-3">
          <summary className="cursor-pointer text-sm font-medium">
            {index + 1}. {answer.text} · {answer.outcome} · {answer.marksAwarded} marks
          </summary>
          <ul className="mt-3 flex flex-col gap-1 text-sm text-muted-foreground">
            {answer.options.map((option) => (
              <li key={option.id}>{option.text}{option.isCorrect && ' (correct answer)'}{option.id === answer.selectedOptionId && ' (selected)'}</li>
            ))}
          </ul>
          {answer.explanation && <p className="mt-2 text-sm">{answer.explanation}</p>}
        </details>
      ))}
    </section>
  );
}
