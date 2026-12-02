# QuizForge API

All routes are relative to the QuizForge host. Replace `{id}` with a quiz ID and `{attemptId}` with an attempt ID. Protected routes use the Better Auth session cookie. Send JSON request bodies with `Content-Type: application/json`.

QuizForge errors return JSON with an `error` message. `400` means invalid input, `401` means sign-in is required, `403` means the signed-in user lacks permission, `404` means the resource is missing or unavailable to that user, `409` means the attempt has ended, and `500` means the server could not complete the request. Better Auth handles its own response format.

## Authentication

`GET /api/auth/{...all}` and `POST /api/auth/{...all}` delegate to Better Auth. The app uses these operations:

| Method and path | What it does |
| --- | --- |
| `POST /api/auth/sign-up/email` | Registers an account with a name, email, and password. |
| `POST /api/auth/sign-in/email` | Checks email and password and establishes a session. |
| `GET /api/auth/get-session` | Reads the current session and user from the session cookie. |
| `POST /api/auth/sign-out` | Ends the current session. |

## Quiz catalog and management

| Method and path | Access | What it does |
| --- | --- | --- |
| `GET /api/quizzes` | Public | Lists published quizzes. Optional filters are `q` for title search, `category` for a category match, and `difficulty` for `EASY`, `MEDIUM`, or `HARD`. Returns `quizzes`, `totalCount`, and `categories`. |
| `GET /api/quizzes?mine=true` | Signed in | Lists quizzes created by the current user, including drafts, with question and attempt counts. Returns `quizzes`. |
| `POST /api/quizzes` | Signed in | Creates and publishes a quiz owned by the current user. Accepts the quiz body below. Returns `201` with `{ success, quizId }`. |
| `GET /api/quizzes/{id}` | Public for published quizzes. Creator only for drafts. | Returns `{ quiz }` with quiz details, questions, options, marking values, and maximum marks. The public representation omits the answer key. |
| `GET /api/quizzes/{id}?forEdit=true` | Creator only | Returns `{ quiz }` with the full editor data, including question and option IDs and the correct-answer flags. |
| `PUT /api/quizzes/{id}` | Creator only | Updates quiz settings, marking, and questions using the complete quiz body. Include existing question IDs to preserve the identity of unchanged questions. Saved attempt snapshots preserve historical scores and answer reviews. Returns `{ success, quizId }`. |
| `DELETE /api/quizzes/{id}` | Creator only | Deletes the quiz, its questions and options, and all its attempts and submitted answers. Returns `{ success }`. |

### Create and update body

```json
{
  "title": "JavaScript basics",
  "description": "A short quiz on the language",
  "category": "Programming",
  "difficulty": "EASY",
  "timeLimitMinutes": 5,
  "markingMode": "CUSTOM",
  "negativeMarking": true,
  "questions": [
    {
      "text": "Which keyword declares a block-scoped variable?",
      "positiveMarks": "1.5",
      "negativeMarks": "0.25",
      "options": [
        { "text": "let", "isCorrect": true },
        { "text": "var", "isCorrect": false },
        { "text": "function", "isCorrect": false },
        { "text": "return", "isCorrect": false }
      ]
    }
  ]
}
```

Include at least one question. Each question needs exactly four options and one correct option. `description` is optional and `timeLimitMinutes` must be an integer from 1 to 180.

- `DEFAULT` is the default mode. Correct answers earn 1 mark and incorrect answers earn 0.
- `UNIFORM` takes `positiveMarks` at the top level and `negativeMarks` there when `negativeMarking` is enabled.
- `CUSTOM` takes those values on each question. Enter deductions as nonnegative amounts. Mark values accept decimal strings or numbers with up to four decimal places. Unanswered questions always earn 0.

## Taking and reviewing quizzes

| Method and path | Access | What it does |
| --- | --- | --- |
| `POST /api/quizzes/{id}/attempts` | Signed in | Starts a timed attempt for a published quiz. Send `{ "attemptId": "<client-generated UUID>" }`. Returns `{ quiz }` with the attempt ID, deadline, maximum marks, and the saved question set with marks and option text. Correct answers stay private. Reusing the same ID while the attempt is active returns the same attempt. |
| `POST /api/quizzes/{id}/submit` | Owner of the attempt | Accepts `{ "attemptId": "<UUID>", "answers": { "<questionId>": "<optionId>" } }`. Omit unanswered questions. The server verifies selections and grades against the saved question set. Returns `{ success, result }`. Repeating a completed submission returns the saved result. |
| `GET /api/quizzes/{id}/attempts/{attemptId}` | Owner of the completed attempt | Returns `{ title, result }` for answer review. The result includes marks obtained, maximum marks, percentage, correct-answer count, question count, and available per-question outcomes, marks, and answer keys. |

A final score can be negative. The percentage uses the maximum marks saved for that attempt. Older attempts may have totals without question-level detail.

## Dashboard

| Method and path | Access | What it does |
| --- | --- | --- |
| `GET /api/dashboard` | Signed in | Returns `stats`, `recentlyPublished`, and `recentAttempts`. Counts include published quizzes, quizzes created by the current user, and that user's completed attempts. Recent attempt rows include status, marks obtained, maximum marks, percentage, and correct-answer count. |

## Quiz analytics

All analytics routes require the quiz creator's session. The attempt-detail route also checks that the attempt belongs to the requested quiz.

| Method and path | What it does |
| --- | --- |
| `GET /api/quizzes/{id}/analytics` | Returns `quiz`, `metrics`, `charts`, `insights`, and `questions` for the analytics dashboard. Includes attempt counts and statuses, unique participants, score and timing statistics, accuracy, and marking deductions. |
| `GET /api/quizzes/{id}/analytics/questions` | Returns `{ questions }` with marks by scheme, observed outcomes, accuracy, average marks awarded, deductions, and option selection counts. Includes previous question versions present in matching completed attempts. |
| `GET /api/quizzes/{id}/analytics/participants` | Returns `{ rows, total, page, pageSize }` with up to 20 rows per page. The default view lists attempts. The leaderboard picks each participant's best matching completed attempt by percentage, using shorter completion time to break ties. |
| `GET /api/quizzes/{id}/analytics/attempts/{attemptId}` | Returns the participant, attempt status, start time, duration, and completed result for a single attempt. The result is `null` for an incomplete or expired attempt. List filters do not affect this lookup. |
| `GET /api/quizzes/{id}/analytics/export` | Downloads CSV. Use `format=participants` for all matching participant rows or leaderboard entries and `format=questions` for question statistics. |

### Filter and sort parameters

| Parameter | Values and behavior |
| --- | --- |
| `range` | `all` (default), `7`, `30`, `90`, or `custom`. Filters by attempt start time. |
| `from`, `to` | Required for `range=custom`. Both are inclusive UTC calendar dates in `YYYY-MM-DD` format. |
| `status` | `all` (default), `COMPLETED`, `IN_PROGRESS`, or `EXPIRED`. |
| `search` | Case-insensitive participant name substring, up to 100 characters. |
| `view` | `attempts` (default) or `leaderboard`. Applies to participant results and their CSV export. |
| `sort` | `date` (default), `score`, `percentage`, or `time`. Applies to the attempt view and its CSV export. |
| `order` | `desc` (default) or `asc`. The leaderboard uses its own ranking order. |
| `page` | One-based page number for participant results. Defaults to `1`. CSV downloads include all matching rows. |
| `format` | Required for export. Use `participants` or `questions`. |

Score and percentage metrics use completed attempts. Completion rate divides completed attempts by all matching attempts. Answer accuracy divides correct answers by recorded outcomes, including recorded unanswered questions. Completion-time metrics use attempts with a recorded duration.

Example participant request:

```text
GET /api/quizzes/{id}/analytics/participants?range=30&status=COMPLETED&sort=percentage&order=desc&page=1
```
