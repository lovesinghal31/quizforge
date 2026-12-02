import assert from 'node:assert/strict';
import test from 'node:test';
import { gradeAttempt, isExpired, summarizeResult, type SnapshotQuestion } from '@/lib/quiz-attempt';
import { maximumMarks, quizQuestionWrites, scorePercentage } from '@/lib/quiz-marking';
import { quizFormSchema } from '@/lib/validations/quiz';

function question(id: string, positiveMarks: string, negativeMarks: string): SnapshotQuestion {
  return {
    id, text: id, position: 1, explanation: null, positiveMarks, negativeMarks,
    options: [
      { id: id + '-right', text: 'Right', isCorrect: true },
      { id: id + '-wrong', text: 'Wrong', isCorrect: false },
    ],
  };
}

const questions = [question('first', '0.1', '0.5'), question('second', '0.2', '0.25'), question('third', '2.5', '0.25')];

test('grades snapshot marks precisely and saves the outcome of all questions', () => {
  const grade = gradeAttempt(questions, { first: 'first-right', second: 'second-right' });
  assert.ok(grade);
  assert.equal(grade.finalScore.toString(), '0.3');
  assert.equal(grade.correctAnswers, 2);
  assert.equal(grade.answers[2].marksAwarded.toString(), '0');
  assert.equal(maximumMarks(questions).toString(), '2.8');
  const result = summarizeResult({
    finalScore: grade.finalScore, maximumMarks: maximumMarks(questions), score: grade.correctAnswers,
    totalQuestions: questions.length, snapshot: questions,
    answers: grade.answers.map((answer) => ({ ...answer, selectedOptionId: answer.selectedOptionId ?? null })),
  });
  assert.equal(result.answers[2].outcome, 'unanswered');
  assert.equal(result.correctAnswers, 2);
  assert.equal(result.maximumMarks, 2.8);
});

test('allows negative totals and rejects unrelated selections', () => {
  const grade = gradeAttempt(questions, { first: 'first-wrong', second: 'second-wrong' });
  assert.ok(grade);
  assert.equal(grade.finalScore.toString(), '-0.75');
  assert.equal(scorePercentage(grade.finalScore, 2.5), -30);
  assert.equal(scorePercentage(0, 0), 0);
  assert.equal(gradeAttempt(questions, { first: 'second-right' }), null);
  assert.equal(gradeAttempt(questions, { other: 'first-right' }), null);
});

test('old attempt totals remain available when no answer detail was recorded', () => {
  const result = summarizeResult({ finalScore: null, maximumMarks: null, score: 1, totalQuestions: 4, snapshot: null, answers: [] });
  assert.deepEqual(result, { score: 1, maximumMarks: 4, totalQuestions: 4, correctAnswers: 1, percentage: 25, answers: [] });
  assert.equal(isExpired(new Date(0), new Date(5000)), false);
  assert.equal(isExpired(new Date(0), new Date(5001)), true);
});

test('normalizes the default and uniform schemes and validates custom decimal marks', () => {
  const quiz = {
    title: 'Sample quiz', category: 'Test', difficulty: 'EASY', timeLimitMinutes: 10,
    questions: [{ text: 'Question?', options: ['A', 'B', 'C', 'D'].map((text, index) => ({ text, isCorrect: index === 0 })) }],
  };
  assert.equal(quizQuestionWrites(quizFormSchema.parse(quiz))[0].positiveMarks, '1');
  const uniform = quizFormSchema.parse({ ...quiz, markingMode: 'UNIFORM', positiveMarks: 2.5, negativeMarks: 0.25 });
  assert.equal(quizQuestionWrites(uniform)[0].positiveMarks, '2.5');
  assert.equal(quizQuestionWrites(uniform)[0].negativeMarks, '0');
  assert.equal(quizFormSchema.safeParse({ ...quiz, markingMode: 'CUSTOM' }).success, false);
  assert.equal(quizFormSchema.safeParse({ ...quiz, markingMode: 'UNIFORM', positiveMarks: '0.00001' }).success, false);
});
