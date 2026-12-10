# Project status

Updated: 2026-12-10. Scope: complete module 1.1 content and tested course preview.

## Confirmed decisions

- Course and quizzes in English; project discussion can remain in French.
- Multiple learners, with sign-in and synchronized progress.
- Access restricted to users of the owner's Microsoft Entra organization.
- Evolving course structure with quizzes and percentages per domain/objective.
- Preserve the LaTeX book; keep web development in `anouarjridi/IAISC2WEB`.
- Include editable diagrams and useful figures with titles, captions, text
  explanations and sources where external; see `docs/LESSON_TEMPLATE.md`.

## Delivery ledger

| Work item | State | Evidence / next action |
| --- | --- | --- |
| Inventory source curriculum | Done | 6 domains, 41 objectives, 197 topics; 13 lesson sources |
| English index and structured catalog | Done | `content/catalog.json`, `docs/COURSE_INDEX.md` |
| Editorial percentages | Done | Generated `docs/EDITORIAL_PROGRESS.md`; update after content changes |
| Azure architecture and identity model | Proposed | `docs/ARCHITECTURE.md`; confirm plans, budget and tenant policy |
| Navigable course design | Preview tested | 245 routes, complete lessons, quiz/retry, search and mobile navigation verified |
| Official syllabus alignment | Pending | Obtain current certification title and exam-outline version |
| Entra sign-in and role enforcement | Not started | Implement and test tenant restrictions and learner/admin permissions |
| Persistent learner progression | Not started | Server-owned identity; database, versioning and cross-device tests |
| Production quiz scoring | Not started | Server-side question keys, attempts, score and feedback |
| Convert module 1.1 | Available for review | Five complete lessons, ten editable SVG figures, 20 lesson questions and eight module review questions |
| Editorial publication | Pending | All five lessons and quizzes have status `review`; source and technical checks do not replace editorial review |
| Azure deployment | Not started | No Azure resources provisioned |

## Content baseline

Source availability: **13/197 (6.6%)**. Domain 1: **13/35 (37.1%)**;
objective 1.1: **5/5 (100%)**; objective 1.2: **8/9 (88.9%)**.
All other objectives have only an outline.

Available web lessons and topic knowledge checks: **5/197 (2.5%)** overall,
**5/35 (14.3%)** in domain 1, and **5/5 (100%)** in module 1.1. Each lesson has
two figures and four questions; the module also has an eight-question review.

Editorially published web lessons and topic knowledge checks remain
**0/197 (0%)**. All five available lessons and their quizzes await editorial
publication. This status is separate from Azure deployment. See the generated
report for every domain and objective. No learner completion is stored yet.

## Proposed progress contract

- Reading: explicitly completed required lessons / required lessons in the
  assigned release, shown for each objective, domain, and overall course.
- Assessments: latest score, best score, and pass status tracked separately.
- Mastery: a separate indicator combining reading and passed quizzes only
  after the course owner agrees on that rule.
- Unpublished topics stay visible as planned. Display coverage of the full
  curriculum beside completion of currently assigned material.
- Aggregate underlying lesson counts; do not average unequal objective percentages.
- Server timestamps and content/assessment versions preserve history.

Module 1.1 implements four practice questions per lesson and eight review
questions after the module, with explanations for every option and retries.
Scores are temporary and clear on reload. No pass threshold or mastery policy
has been adopted; future rules must remain distinct from ISC2 examination rules.

## Next milestone

Review module 1.1's text, figures, and questions against the current official
outline, then continue content development with the eight existing lesson
sources in module 1.2. The remaining platform milestone is organizational
sign-in → saved progress → resume from another browser/device. Validate two
learner accounts for data isolation and one admin account before deploying
that workflow. No Azure resource or GitHub push has been performed.

## Module 1.1 delivery — 2026-12-10

- Authored five complete lessons with objectives, prerequisites, worked security
  scenarios, exercises, misconceptions, summaries, and explained quizzes.
- Added ten editable SVG figures, including an illustrative memory-budget chart
  with a Matplotlib source script; its values are assumptions, not benchmarks.
- Connected JSON content and the module quiz to the course renderer; added
  lesson contents navigation, full-size figure links, and load-error retry.
- Content validation and report generation passed for 197 topics, five lessons,
  ten figures, 20 lesson questions, and eight module review questions.
- `npm test` passed in Chromium: 245 routes (244 hierarchy routes plus module
  review), correct/incorrect scoring, explanations, retry, unanswered-quiz
  rejection, mobile layout, search, unknown routes, delayed-response navigation,
  missing-lesson retry, and reload clearing scores. No browser errors occurred
  during normal navigation. No local or session storage is used.
- Files remain local to the Cloud workspace, uncommitted and unpushed.
  Entra access, synchronized progress, server scoring, and Azure hosting remain
  unimplemented. The original LaTeX source repository is unchanged.
- Refreshed the saved environment draft with `npm ci` in the installation script
  and startup instructions for the five lessons and `npm test`. Dependency
  installation passed. Existing repository and network settings were preserved.
  The draft awaits user publication; no new published environment was claimed.

## Initial verification log

- Catalog import and hierarchy validation passed: 6 / 41 / 197 / 13.
- The source `ISC2IA` repository remains unchanged.
- During initial setup, live Azure/ISC2 documentation retrieval was blocked
  by the network policy. A later published version enabled unrestricted
  networking, which is preserved. Current pricing, plan features, MCT
  eligibility and official certification alignment still require verification.
- Prototype functional checks passed in headless Chromium: all 244 hierarchy
  routes (6 domains + 41 objectives + 197 topics), correct and incorrect quiz
  scoring, explanations, retry, refresh clearing the demo attempt, no local or
  session storage, and mobile menu navigation without horizontal overflow.
- Browser runtime/network errors during that run: none. JavaScript syntax check
  passed. Desktop and mobile screenshots were inspected.
- Additional checks passed: topic search, empty search results, unknown-route
  handling, and refusal to score an unanswered quiz.
- Cloud environment draft saved with both repository entries and prototype
  startup instructions. Publication remains a user action in environment
  settings; this is separate from GitHub commits or Azure application deployment.
- Files are local and uncommitted; no GitHub push or Azure deployment performed.

## Environment refresh — 2026-12-10

- A newer published environment started a new machine without the local web
  project or tool installations. All 13 original project text files were
  recovered from the prior session using checksum-verified archives.
- The new lesson authoring contract captures the requested diagrams, figures,
  captions, explanations and quizzes; see `docs/LESSON_TEMPLATE.md`.
- Azure CLI 2.94.1 and the missing TeX packages were reinstalled and validated.
  Installation repeatability passed. The full Forta book compiled to 112 pages
  with the existing template/font warnings; source files remain unchanged.
- Browser checks passed again on the new machine: 244 hierarchy routes,
  correct/incorrect quiz scoring, retry, search, mobile navigation, no persistent
  demo storage and no browser errors.
- The new environment draft now contains both repositories, a complete tested
  installation script and startup instructions. The newer unrestricted network
  policy was preserved. No configuration conflict was found.
- This draft is saved but not yet published. Web files remain uncommitted and
  unpushed. A source backup is at
  `/workspace/environment-setup/IAISC2WEB-source-backup.tar.gz`.
- Azure login for `helpme@jridi.org` / `VS Enter MCT` was verified on the previous
  machine only. The new machine has no CLI login session. Network endpoints are
  reachable; reauthentication will be needed for Azure work. No Azure resource
  has been created.

## Session handoff rule

After every work session, record the completed scope, actual checks and results,
known limitations, and next milestone here. For content changes, update catalog
statuses and regenerate the editorial report. Keep source availability,
web publication, quiz coverage, learner progress, and software delivery distinct.
