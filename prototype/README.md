# AI security course preview

This is a local, evolving English course preview. It uses no third-party runtime
packages, external assets, or persistent browser storage. Microsoft Entra sign-in,
cloud progress and secure server-side scoring are not connected.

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
- Module reviews via `#/quiz/1.1` when an objective has a `quizPath`.

A topic is readable when `lessonPath` is present and `webStatus` is `draft`,
`review` or `published`. The first five lessons in module 1.1 are intended for
editorial review. They are **available**, not published or marked complete for a
learner. Other topics remain explicitly planned. Counts derive from the catalog,
not hardcoded lesson totals.

## Content contract

`content/catalog.json` points to `content/lessons/{id}.json` and module assessment
files under `content/quizzes/`. Lesson sections contain trusted, locally authored
HTML reviewed as repository source. Do not insert user-supplied HTML. Figures
use the relative path `../content/figures/{id}-N.svg`. Each figure should include
an informative image alt text, number, title and caption.

Each question provides options, a correct index, overall explanation and
option-level explanations. The UI shows scoring and explanations after submission.
All questions require an answer. Learners can retry. Attempts are isolated by
lesson/module ID and content version, retained only in JavaScript memory, and
cleared on page reload. No completion or cloud progress is recorded. Practice
scores do not apply or imply an official examination pass threshold.

The practice preview includes answer keys in its downloadable JSON. Production
assessments must keep authoritative scoring on the server. These are original
practice questions, not official ISC2 examination material.

Content loads asynchronously with route-version checks so a slow request cannot
replace a subsequently opened page. Missing or invalid lesson/quiz files show a
local retry action while the course index remains usable. Hash routes need no
server rewrite, including direct links such as `/prototype/#/topic/1.1.1`.
