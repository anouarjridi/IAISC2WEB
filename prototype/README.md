# AI security course preview

This is a local, evolving English course preview. It uses no third-party runtime
packages, external assets, or persistent browser storage. Its source HTML uses
`course-runtime=preview`: local quizzes are memory-only and no API is called.
The production builder changes the mode to `azure`, enabling the authenticated
progress client in `progress.js`. Live verification status is recorded in
[PROJECT_STATUS.md](../PROJECT_STATUS.md).

From the repository root:

```sh
python3 -m http.server 3000 --bind 0.0.0.0 --directory /workspace/IAISC2WEB
```

Open the `/prototype/` route through your environment's supported preview. Serve
the repository root, not just this folder: the interface reads the curriculum,
lesson JSON and figures from `../content/`.

## Course navigation

- Overview: source coverage, web lessons available, and separate publication counts.
- Full searchable index: every domain, objective and topic from the catalog.
- Domain and objective pages: actual coverage calculated from topic metadata.
- Lesson pages: objectives, prerequisites, full English explanations, responsive
  tables, original figures, revision summary, and a knowledge check.
- In-lesson table of contents, previous/next topics, and full-size figure links.
- Module reviews via `#/quiz/1.1` and `#/quiz/1.2` when objectives have a `quizPath`.

A topic is readable when `lessonPath` is present and `webStatus` is `draft`,
`review` or `published`. All fourteen lessons in modules 1.1 and 1.2 are
intended for editorial review, with 28 figures and 76 practice questions. They
are **available**, not editorially published or marked complete for a learner.
Other topics remain explicitly planned. Counts derive from the catalog, not
hardcoded lesson totals. The outline maps to the official ISC2 pilot outline
effective October 26, 2026; the course remains independently authored.

## Content contract

`content/catalog.json` points to `content/lessons/{id}.json` and module assessment
files under `content/quizzes/`. Lesson sections contain trusted, locally authored
HTML reviewed as repository source. Do not insert user-supplied HTML. Figures
use the relative path `../content/figures/{id}-N.svg`. Each figure should include
an informative image alt text, number, title and caption.

Each question provides options, a correct index, overall explanation and
option-level explanations. The UI shows scoring and explanations after submission.
All questions require an answer. Learners can retry. In local preview mode,
attempts are isolated by lesson/module ID and version, retained in JavaScript
memory, and cleared on reload. In Azure mode, the API grades and stores attempts,
and the UI displays acknowledged latest/best scores and recent history. Explicit
lesson completion is separate from resume visits and quiz performance. Save
errors remain visible and retryable; account changes clear the prior account
view. Practice scores do not imply an official examination pass threshold.

The local preview includes answer keys in its source JSON. Production JSON
omits keys and rationales, and the API returns feedback after a scored
submission. These are original practice questions, not official ISC2 examination
material. The progress UI was tested with a mock API; real saved-state checks
remain a separate deployment verification step.

Content loads asynchronously with route-version checks so a slow request cannot
replace a subsequently opened page. Missing or invalid lesson/quiz files show a
local retry action while the course index remains usable. Hash routes need no
server rewrite, including direct links such as `/prototype/#/topic/1.1.1`.

## Production bundle

The production builder copies the interface and only its referenced course
assets into `dist/`, adding tenant-specific Azure authentication configuration
and the Azure runtime mode. The backend is packaged separately in `api-dist/`.
Deploy that artifact, not this repository root. See [deployment instructions](../deploy/README.md)
and [current deployment status](../PROJECT_STATUS.md). The course is deployed at
[the Azure production URL](https://white-beach-07a250e0f.3.azurestaticapps.net/prototype/).
Anonymous page and asset access redirects to Entra. On 2026-12-10, the owner
confirmed successful sign-in and course display. Unassigned-user and
external-tenant rejection tests remain unperformed. The original preview remains usable without
Azure and does not provide production access enforcement.
