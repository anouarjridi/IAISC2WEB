# Course content

The catalog and lessons are separate from the renderer in `prototype/`. Add
content through these files without changing page templates. Follow the
[lesson authoring contract](../docs/LESSON_TEMPLATE.md) for depth, scenarios,
figures, revision summaries, and explained original questions.
Quizzes follow the [advanced assessment standard](../docs/ASSESSMENT_STANDARD.md):
realistic decisions, credible distractors, one defensible best answer, and
feedback explaining every option.

## Provenance and current coverage

The outline and source references originate from `anouarjridi/ISC2IA` at commit
`617d30a86ef0140279e8c8aa75d496b620e8434a`, recorded in `catalog.json`.
Each topic records its source `.tex` path when available. The source book is
unchanged. Module 1.1 adapts its five lesson sources; module 1.2 adapts eight
existing sources and adds an original ninth lesson on vector databases
(`1.2.9`), which has no source-book lesson. All five module 1.3 lessons are
original web authorship with verified primary references; see the
[source and review record](../docs/MODULE_1_3_REVIEW.md). All web lessons include original
scenarios, SVG figures, and practice questions.
No proprietary ISC2 course screens, figures, or examination questions are used.
The catalog structure matches the official ISC2 pilot outline effective
October 26, 2026; see [mapping evidence](../docs/OFFICIAL_ALIGNMENT.md). This
verification concerns outline coverage, not an endorsement of instructional
quality or alignment with an unannounced future operational exam.

All nineteen lessons and quizzes are in editorial `review`, not `published`.
They contain 38 figures and 76 lesson questions, plus eight questions in the
module 1.1 review, twelve in module 1.2 and eight in module 1.3: 104 questions in
total. Other topics remain visible in the planned outline. Availability is 100%
of modules 1.1–1.3, 54.3% of domain 1, and 9.6% of the full 197-topic course.
Source-book availability remains 13/197; original web lessons do not increase
that source count.

## Files and schema

| File | Purpose |
| --- | --- |
| `catalog.json` | Domains, objectives, stable topic IDs, source references, versions, editorial states and content paths |
| `lessons/<topic-id>.json` | Lesson body and its practice quiz |
| `quizzes/<objective-id>.json` | Module review quiz |
| `figures/<topic-id>-<number>.svg` | Editable figures with titles, descriptions and scalable view boxes |

A lesson has this structure:

```text
id: string, matching the catalog topic
title: string, matching the catalog title
version: positive integer
objectives: string[]
prerequisites: string[]
sections: [{ id: unique-lowercase-slug, title: string, html: string }]
summary: string[]
quiz: { version: positive integer, questions: Question[] }
```

A module quiz has `id`, `title`, `version`, and `questions`. Each question has:

```text
id: unique string within the quiz
prompt: string
options: string[]
correctIndex: zero-based integer index into options
explanation: string
optionExplanations: string[], one rationale per option in the same order
```

Use the lesson's `version` and the topic's `contentVersion` consistently. Topic
paths such as `content/lessons/1.1.1.json` are relative to the repository root;
the objective's `quizPath` points to its module quiz. Editorial states are
`planned`, `draft`, `review`, and `published`. Preserve stable IDs across edits.

The lesson's `quiz.version` is independent of its reading-content version.
Legacy files without it fall back to the lesson version. Increment only the
assessment version when revising questions: existing reading completions remain
valid, older quiz attempts stay in history, and current scores refer to the
new assessment. Module quiz versions are already independent of lesson content.

HTML sections contain trusted, reviewed repository content. The renderer is
not a sanitizer for untrusted submissions. Do not insert scripts, event
handlers, forms, or embedded executable content. Use semantic headings,
`scope` on table headers, and `figure`/`figcaption` with meaningful image alt
text. Image paths are relative to the preview page, for example
`../content/figures/1.1.1-1.svg`. The renderer supplies full-size figure links.

Practice answer keys are intentionally present in these repository JSON files
for authoring and the local memory-only preview. `api/scripts/build_manifest.cjs`
compiles the server grading manifest; the production builder removes answer
keys and rationales from browser JSON. The production UI submits answers to the
authenticated API and displays its saved result and feedback. Keep source
questions, the server manifest and the public bundle on matching versions.
Live persistence verification is tracked in `PROJECT_STATUS.md`.

## Figures

SVG files are editable source. Figure 1.1.5-2 additionally has a Matplotlib
generator at `scripts/figures/hardware_budget.py`; run it from a Python
environment with Matplotlib installed to regenerate that SVG. The chart uses
explicit illustrative memory assumptions, not measured hardware performance.
Other diagrams can be edited directly as SVG. Keep captions, alt text, diagram
labels, and the explanatory lesson text consistent after edits.

## Validate and record changes

From the repository root:

```sh
python3 scripts/validate_course.py
python3 scripts/report_progress.py
npm ci --ignore-scripts --no-audit --no-fund
npm test
```

Python validation requires only the standard library. Browser tests use
Playwright and either `BROWSER_EXECUTABLE_PATH`, system Chromium at
`/usr/bin/chromium`, or Playwright's installed Chromium. If needed, install
the latter with `npx playwright install chromium`.

The content validator checks references, section structure, accessible figure
metadata, and complete answer rationales. Current lesson checks require at
least 1,000 body words, two figures, and four questions; module checks require
at least eight questions. These checks are a content baseline, not evidence
of instructional quality or official certification coverage. Review the text,
math, figures, and questions before editorial publication.

The report command refreshes `docs/COURSE_INDEX.md` and
`docs/EDITORIAL_PROGRESS.md`. Record the completed scope, actual checks, known
limitations, and next milestone in `PROJECT_STATUS.md` after each session.
