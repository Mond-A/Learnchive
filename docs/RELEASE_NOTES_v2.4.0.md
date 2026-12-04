## Highlights

Learnchive v2.4.0 introduces a unified subject-learning workspace for seven subjects, while keeping the existing task, grade, notes, flashcards, error-review and AI systems intact. Subject tools use local data and deterministic grading for calculations, circuits, maps, timelines and quizzes; AI is an optional explanation layer, not the grading authority.

The release also completes a spacing/layout pass across the application, moves desktop sidebar labels to the right of their icons, and updates the startup mark to `L`.

## Subject Learning Tools

### Mathematics

- Dynamic geometry board with points, segments, lines, rays, circles, triangles and angles.
- Drag vertices and inspect lengths and angle measurements.
- Function graph laboratory for linear, inverse and quadratic functions, with parameter controls, comparison and intersection attempts.
- Expression calculator using Math.js.
- Equation tool for linear/quadratic equations, discriminant, solution steps and no-solution handling.
- Error-analysis workspace with local answer checks, AI explanation entry and existing error-book integration.

### Chinese

- Poetry browser with grade, theme, author and dynasty filters.
- Missing-line practice, answer reveal, error recording and flashcards.
- Prose appreciation with background, imagery, techniques, emotion and source notes.
- Classical Chinese reader with sentence translation, vocabulary notes, sentence patterns, segmentation practice and word quizzes.

### English

- Existing AI English tools remain available.
- New contextual cloze with vocabulary, grammar and reading categories.
- Basic/advanced difficulty, multiple-choice and typed-answer modes.
- Local explanation, context clues, distractor feedback, error-book and flashcard integration.

### Biology

- Microscope simulation with slide, focus and magnification controls.
- Plant/animal cell explorer with clickable organelles.
- Photosynthesis simulation with light and CO₂ parameters, bubbles, starch test and data table.
- Respiration simulation with temperature and seed-state controls.
- Ecosystem model with producer/herbivore/predator populations over time.

### Geography

- China province/capital/region identification, plus physical feature and river prompts.
- World country/capital/continent identification, plus major physical features.
- Contour and terrain interpretation with profile view.
- Climate chart reading.
- Latitude/longitude reading and hemisphere/temperature-zone practice.
- Map labeling with drag/click interaction and local grading.

### History

- vis-timeline event timeline with zoom, period filtering, event detail and source labels.
- Chronological-order exercise.
- vis-network people relationship graph with relationship-type filtering, search and details.
- Curated data includes source and verification fields; co-participation in an event is not automatically treated as a relationship.

### Physics

- Buildable DC circuit editor with batteries, switches, bulbs, resistors, ammeters, voltmeters and wires.
- Drag components, connect terminals, add/delete components and toggle switches.
- Series and parallel presets.
- Local MNA solver for node voltages, branch current, voltage and power.
- Meter readings, current-direction display and wrong-connection warnings.
- Editable battery voltage and component resistance.
- Record experiment readings into subject progress.

## UI & UX Improvements

- Unified page and card spacing, increased breathing room around tool panels and controls.
- Tool header hierarchy changed to page `h1` + tool `h2` to reduce duplicate heading weight.
- Desktop sidebar labels moved to the right of icons with a full-width active pill.
- Startup screen mark changed from `SF` to `L`.
- Function tool uses a form/observation two-column layout; physics readings use a 2×2 metric grid.
- History timeline height and axis spacing improved; map canvas minimum height increased.
- Mobile spacing tuned, with internal horizontal scrolling for circuit, map and timeline stages.
- Light, dark and system themes remain supported.
- Keyboard focus, ARIA labels and reduced-motion behavior remain based on the existing M3/MICL system.

## Technical Improvements

- Added `POST /api/subjects/progress` and `GET /api/subjects/progress`, scoped by the current session user.
- Added additive `subject_tool_attempts` table and indexes; no destructive migration or data rewrite.
- Added `POST /api/ai/subjects/assist`, reusing the existing AI provider, per-user model selection, retry/validation and rate limiting.
- Added shared tool shell, quiz engine, progress, AI-assist, data-loader and vendor-loader modules.
- Vendored JSXGraph, Math.js, vis-timeline and vis-network locally; no runtime CDN.
- Added Natural Earth public-domain geography data and locally curated teaching data for history, Chinese and English.
- Existing auth, task, grade, notes, error-book and flashcard APIs remain in place.

## Testing

- Backend: **188 passed**, 0 failed, 0 skipped.
- JavaScript syntax: **55 files checked, 0 failures**.
- Python `compileall`: passed.
- `git diff --check`: passed.
- Subject tools: 23 tools loaded in desktop, tablet and mobile viewports; mobile page-level horizontal overflow was 0.
- Light and dark theme captures completed.
- Core subject interactions smoke-tested: calculator, equations, circuits, map prompts, history timeline, poetry answer, photosynthesis data, English cloze.
- Login, permissions, data isolation, AI model selection, error-book/flashcard APIs and database compatibility are covered by the existing backend tests.

## Dependencies & Licenses

| Dependency | Version | License | Use |
|---|---|---|---|
| JSXGraph | 1.14.3 | MIT (dual-license; MIT selected) | Geometry and function graphs |
| Math.js | 15.3.0 | Apache-2.0 | Expression evaluation |
| vis-timeline | 8.5.6 | Apache-2.0 (MIT also available upstream) | History timeline |
| vis-network | 10.1.5 | Apache-2.0 / MIT | People relationship graph |

- All four dependencies are vendored under `frontend/vendor/` with license/NOTICE/version files.
- Natural Earth geography data is public domain; source and boundary limitations are documented in `frontend/data/subjects/geography/SOURCES.md`.
- No React, Vue, Lit, runtime CDN or new build step was introduced.
- No All-Science Sims, cnhistory, world-explorer, Mathematics Toolbox or unlicensed third-party code was copied.

## Upgrade Notes

- No configuration changes are required.
- The new `subject_tool_attempts` table is created idempotently by the existing schema initializer on startup.
- Existing users, tasks, grades, notes, errors, flashcards, uploads and AI settings are not rewritten.
- Browser caches should be refreshed after upgrading so the new subject modules and CSS are loaded.
- AI subject explanations require a live configured text model; demo/unconfigured mode returns an explicit unavailable response.
- This release does not require an Orange Pi deployment as part of the GitHub release itself.

## Known Issues

- The China map dataset currently contains 31 provincial-level units and does not include Hong Kong, Macao or Taiwan. A compliant map dataset and boundary review are required before production map use.
- History, Chinese and English built-in content are teaching subsets, not complete textbook banks.
- The physics model covers DC resistive circuits only; AC, transient and advanced circuit analysis are out of scope.
- Biology experiments are teaching simulations, not replacements for laboratory work.
- AI subject assistance was verified for the unavailable/demo path; a live provider call must be validated in a key-configured environment.
- Real touch-device testing was not performed; responsive checks used 390px mobile, 1024px tablet and 1440px desktop browser viewports.
