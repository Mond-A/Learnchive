## Highlights

Learnchive v2.5.0 consolidates the current subject-learning and AI-grading feature set into a formal release. It includes the seven subject workspaces, AI grading with error-book handoff, a 34-unit China map, and consistent placement of the exam-analysis entry.

There are no destructive API, database or configuration changes in this release.

## AI Grading

- New `#/ai-grading` workspace in the desktop sidebar and mobile More menu.
- Grade a completed task, or grade a question freely without a task.
- Show score, score rate, matched points, missing points, deductions, suggestions and confidence.
- Add graded mistakes to the existing error notebook through the **批阅后同步到错题本** switch.
- Keep grading history and reopen previous sessions.
- Errors are written with source `ai-grading` and remain user-scoped.

## Subject Learning Tools

- Mathematics: dynamic geometry, function graphs, calculator, equations and error analysis.
- Chinese: poetry, prose appreciation, classical Chinese, missing-line and vocabulary practice.
- English: contextual cloze plus the existing AI English tools.
- Biology: microscope, cells, photosynthesis, respiration and ecosystem simulations.
- Geography: China/world maps, terrain, climate, coordinates and map labeling.
- History: interactive timeline, people relationships and chronological ordering.
- Physics: buildable DC circuits, series/parallel presets, MNA solver, meters and editable components.

## Map Completion

- The China provincial map now contains **34 provincial-level units**, including Hong Kong, Macao and Taiwan.
- Hong Kong, Macao and Taiwan are also represented by clickable map markers because of their small geographic size.
- Map data combines Natural Earth and geoBoundaries public-domain sources.
- Boundary and map-management compliance review is still required before production use.

## UI & Navigation

- Added **AI 批阅** to the desktop sidebar and mobile More menu.
- Moved **试卷分析** from error review to grade analysis.
- Added **试卷分析** to the AI Grading page as well.
- Uses the existing Material Design 3 Expressive shell, cards, forms, switches and responsive layout.
- Mobile AI Grading page has zero page-level horizontal overflow at 390px.

## Technical Improvements

- Added `ai_grading_sessions`, `POST /api/ai-grading/grade`, `GET /api/ai-grading/history` and `POST /api/ai-grading/<session_id>/error`.
- AI grading requests use the existing per-user AI rate limit.
- Only completed tasks owned by the current user can be graded.
- Added numeric final-answer matching in demo grading; wrong answers can still receive zero and remain clearly demo-labelled.
- Added a local-day boundary fix for study sessions created just after midnight.
- No new framework, build step or runtime CDN was introduced.

## Privacy Audit

Before release, the following were checked and excluded from Git and the source archive:

- `.env` and local environment values.
- Local SQLite databases and WAL/SHM files.
- `data/uploads`, `data/backups` and classroom/demo data.
- `.tmp`, pytest temporary databases and browser profiles.
- `scripts/seed_classroom_grades.py` (left untracked and not committed).
- Local test screenshots and cookie files.

The source archive contains only tracked application source, public learning data, documentation and vendored assets. `.env.example` is a placeholder template; the only files under the tracked `data` directory are empty `.gitkeep` placeholders.

## Testing

- Backend: **192 passed**, 0 failed, 0 skipped.
- JavaScript syntax: **56 files, 0 failures**.
- Python `compileall`: passed.
- `git diff --check`: passed.
- China map browser verification: 34 regions, 3 markers (Hong Kong, Macao, Taiwan).
- AI Grading browser interaction verified: task selection, grading result, error-book insertion and history.
- Exam-analysis entry verified: 1 on grade analysis, 0 on error review, 1 on AI Grading.
- Mobile page-level horizontal overflow: 0.

## Dependencies & Licenses

No new third-party dependency was added in v2.5.0. Existing local vendors remain:

| Dependency | Version | License | Use |
|---|---|---|---|
| JSXGraph | 1.14.3 | MIT | Mathematics geometry/functions |
| Math.js | 15.3.0 | Apache-2.0 | Expression evaluation |
| vis-timeline | 8.5.6 | Apache-2.0 | History timeline |
| vis-network | 10.1.5 | Apache-2.0 / MIT | People relationship graph |
| MICL | 9.1.2 | MIT | Material 3 component foundation |
| Lucide | 0.468.0 | ISC | Icons |

Map data sources are Natural Earth and geoBoundaries CHN ADM1, both public domain. No unlicensed third-party code was copied.

## Upgrade Notes

- No configuration changes are required.
- Existing users, tasks, grades, notes, errors, flashcards, uploads and AI settings are not rewritten.
- The `ai_grading_sessions` table is created idempotently by the existing schema initializer.
- Refresh browser caches after upgrading so the new map data, AI Grading page and CSS are loaded.

## Known Issues

- The 34-unit China map is a public-domain teaching dataset; final boundary and map-management compliance review is still required before production use.
- Demo-mode grading is approximate. Correct numeric final answers are now credited, but incorrect answers can still receive zero and must not be treated as real grades.
- Live AI grading requires a configured provider and was not re-validated with production keys.
- The current task model has no per-question homework structure; users supply the question and reference answer in the grading form.
- Real touch-device testing was not performed; responsive checks used 390px mobile and 1440px desktop browser viewports.
