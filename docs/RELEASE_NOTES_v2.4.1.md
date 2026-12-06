## Highlights

Learnchive v2.4.1 adds an **AI Grading** workspace for completed homework and connects graded mistakes to the existing error-review notebook. The page is available from the desktop sidebar and from the mobile More sheet.

The release also includes a privacy-file audit so local environment files, databases, uploads and test artifacts are not included in the Git history or GitHub source archive.

## AI Grading

- New route: `#/ai-grading`.
- Select a task that is already marked **completed**; its subject and question draft are filled automatically.
- Free-form grading is available when no task is linked.
- Enter reference answer, student answer and maximum score.
- AI returns score, score rate, matched points, missing points, deduction reference, improvement suggestions and confidence.
- Sessions are persisted in the user-scoped `ai_grading_sessions` table.
- Recent grading sessions are listed and can be reopened.

## Error Book Integration

- New switch: **批阅后同步到错题本**.
- It is enabled by default.
- When enabled, the graded question is written into the existing `error_records` table with source `ai-grading`.
- When disabled, the result still offers a manual **加入错题本** action.
- Results link directly to the existing error-review page.
- The error record includes the question, student answer, reference answer, AI analysis, missing knowledge points and a new/reviewing mastery state.
- Repeated linking returns the same error record instead of creating duplicates.

## UI & Navigation

- Added **AI 批阅** to the desktop sidebar and mobile More menu.
- Uses the existing Material Design 3 Expressive page shell, cards, form fields, switches and responsive rules.
- Added a two-column editor/history layout that collapses to one column on tablet and mobile.
- Added visible AI mode badges and a demo warning from the existing AI display layer.
- Mobile page-level horizontal overflow was verified at 390px.
- Moved the **试卷分析** entry from the error-review page to the grade-analysis page.
- Added the same **试卷分析** entry to the AI Grading page.

## Technical Improvements

- New `ai_grading_sessions` table and indexes; additive schema only.
- New endpoints:
  - `POST /api/ai-grading/grade`
  - `GET /api/ai-grading/history`
  - `POST /api/ai-grading/<session_id>/error`
- Only completed tasks owned by the current user can be graded.
- AI request rate limiting is applied to grading requests.
- Error-book records are user-scoped and reuse the existing error-review module.
- No new frontend framework, build step or runtime CDN was introduced.
- Fixed an edge case where an implicit 25-minute study session completed just after midnight could be dated to the previous day.
- Improved demo-mode numeric grading so a correct final numeric answer such as `7` is credited even when the reference also contains intermediate numbers; incorrect numeric answers still receive a zero and remain clearly labelled as demo-only.

## Privacy Audit

Before release the following were checked and excluded from the commit and source archive:

- `.env` and local environment values.
- Local SQLite databases and WAL/SHM files.
- `data/uploads`, `data/backups`, classroom/demo data.
- `.tmp`, pytest temporary databases and browser profiles.
- `scripts/seed_classroom_grades.py` (local user file, left untracked and not committed).
- Local test screenshots and cookie files.

The release archive contains only tracked application source, public learning data, documentation and vendored assets. No API keys, passwords, session cookies, local database or uploaded user files are included.

## Testing

- Backend: **192 passed**, 0 failed, 0 skipped.
- New AI Grading tests: 4 passed.
- JavaScript syntax: **56 files, 0 failures**.
- Python `compileall`: passed.
- `git diff --check`: passed.
- AI Grading interaction checked at desktop 1440px and mobile 390px.
- Verified task selection, grading result, automatic error-book insertion, error history and manual-link path.
- Mobile page-level horizontal overflow: 0.

## Dependencies & Licenses

No new third-party dependency was added in v2.4.1. Existing local vendors remain:

| Dependency | Version | License | Use |
|---|---|---|---|
| JSXGraph | 1.14.3 | MIT | Mathematics geometry/functions |
| Math.js | 15.3.0 | Apache-2.0 | Expression evaluation |
| vis-timeline | 8.5.6 | Apache-2.0 | History timeline |
| vis-network | 10.1.5 | Apache-2.0 / MIT | People relationship graph |
| MICL | 9.1.2 | MIT | Material 3 component foundation |
| Lucide | 0.468.0 | ISC | Icons |

Natural Earth geography data is public domain. No unlicensed third-party code was copied.

## Upgrade Notes

- No configuration changes are required.
- The new `ai_grading_sessions` table is created idempotently by the existing schema initializer on startup.
- Existing users, tasks, grades, notes, errors, flashcards and AI settings are not rewritten.
- AI Grading requires the existing AI text capability. In demo/unconfigured mode, the page clearly labels the result as demo feedback.
- Refresh browser caches after upgrading so the new page and CSS are loaded.

## Known Issues

- Demo-mode grading uses a local word-overlap/numeric-final-value heuristic and is intentionally approximate; incorrect answers can still return a zero score and must not be treated as a real grade.
- Live AI grading requires a configured provider and has not been re-validated in a production-key environment.
- The China map dataset now contains 34 provincial-level units including Hong Kong, Macao and Taiwan, sourced from public-domain Natural Earth and geoBoundaries data. A final boundary and map-management compliance review is still required before production map use.
- The page uses the current completed-task model: there is no per-question homework data model yet; users supply the question/reference answer in the form.
- Real touch-device testing was not performed; responsive checks used 390px mobile and 1440px desktop browser viewports.
