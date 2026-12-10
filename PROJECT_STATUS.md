# Project status

Updated: 2026-12-10. Scope: modules 1.1–1.2, verified pilot-outline mapping, and private Azure deployment work.

The delivery ledger below is current. Dated logs later in this file preserve
the state at each earlier milestone; their former limitations may since have
been resolved.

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
| Azure architecture and identity model | Implementation underway | Static Web Apps Standard production bundle with tenant-specific authentication; see `deploy/README.md` |
| Navigable course design | Tested | 246 hierarchy/review routes, fourteen lessons, 28 figures, 76 questions and quiz isolation passed; no browser errors |
| Official syllabus alignment | Pilot outline mapped | All 6 domains, 41 objectives and 197 bullets match the outline effective 2026-10-26; see `docs/OFFICIAL_ALIGNMENT.md` |
| Entra sign-in and role enforcement | Owner sign-in confirmed | Owner confirmed course display after login on 2026-12-10; assignment required and anonymous protection verified; unassigned/external-user tests remain unperformed |
| Persistent learner progression | Not started | Server-owned identity; database, versioning and cross-device tests |
| Production quiz scoring | Not started | Server-side question keys, attempts, score and feedback |
| Convert module 1.1 | Available for review | Five complete lessons, ten editable SVG figures, 20 lesson questions and eight module review questions |
| Convert module 1.2 | Available for review | Nine lessons, eighteen SVG figures, 36 lesson questions and twelve review questions; 1.2.9 is newly authored |
| Editorial publication | Pending | All fourteen lessons and quizzes have status `review`; source and technical checks do not replace editorial review |
| Azure deployment | Deployed | `iaisc2web-prod` Standard in East US 2; fourteen lessons uploaded; anonymous-access and identity-redirect checks passed |
| GitHub release | Pushed | Course and production implementation `aceb1b3` is on `origin/main` |

## Content baseline

Source availability: **13/197 (6.6%)**. Domain 1: **13/35 (37.1%)**;
objective 1.1: **5/5 (100%)**; objective 1.2: **8/9 (88.9%)**.
All other objectives have only an outline.

Available web lessons and topic knowledge checks: **14/197 (7.1%)** overall,
**14/35 (40.0%)** in domain 1, **5/5 (100%)** in module 1.1, and **9/9 (100%)**
in module 1.2. Each lesson has two figures and four questions. Module reviews
contain eight and twelve questions respectively: **28 figures and 76 questions**
in total. Topic 1.2.9 was authored without a source-book lesson, so the LaTeX
source-availability count remains thirteen.

Editorially published web lessons and topic knowledge checks remain
**0/197 (0%)**. All fourteen available lessons and their quizzes await editorial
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

Each available lesson has four practice questions. Module 1.1 has eight review
questions and module 1.2 has twelve, with explanations for every option and retries.
Scores are temporary and clear on reload. No pass threshold or mastery policy
has been adopted; future rules must remain distinct from ISC2 examination rules.

## Next milestone

Verify rejection of an unassigned user and an external-tenant identity. The
owner has confirmed successful login and course display with the assigned account.
Add saved learner progress and verify resume from another browser/device, using
two learner accounts for isolation and one administrator. Continue editorial review
of modules 1.1–1.2 and content authoring from module 1.3. Pilot-outline mapping
is complete; instructional review and future operational-outline tracking remain.

## Module 1.2 and production work — 2026-12-10

- Added nine complete English lessons with eighteen editable SVG figures and
  36 explained lesson questions, plus a twelve-question module review. Eight
  lessons adapt book sources; the vector-database lesson 1.2.9 is original
  web-course content. All fourteen available lessons remain in editorial review.
- Verified all six domains, 41 objectives, and 197 ordered topic bullets against
  the official ISC2 pilot outline effective October 26, 2026. Recorded the
  official domain weights (10%, 17%, 19%, 18%, 19%, 17%) and evidence in
  `docs/OFFICIAL_ALIGNMENT.md`. The final credential name is not announced;
  this independently authored course is not official ISC2 training.
- The initial course baseline was pushed to `origin/main` as `01ec0f4`, followed
  by the expanded course and production implementation as `aceb1b3`.
- Saved updated Cloud startup instructions covering the deployed site, fourteen
  lessons, validation commands, current Azure resources and safe authentication
  checks. Installation, repository membership and network settings were
  preserved. This draft save does not publish an environment snapshot; the
  Azure course is already deployed independently.
- Azure login is verified on the current machine for `helpme@jridi.org`,
  subscription `VS Enter MCT`, tenant `951ccdc4-80f8-4326-886e-678171aa9cf6`.
  Resource group `rg-iaisc2web-prod` exists in West Europe. Initial Static Web
  Apps creation there failed with `RequestDisallowedByAzure`: the region was
  not accepting new customers. Static Web App `iaisc2web-prod` (Standard) was
  then created successfully in **East US 2**. The resource group location is
  metadata; it does not place the site in West Europe.
- Deployed the complete course at
  **https://white-beach-07a250e0f.3.azurestaticapps.net/prototype/**. Azure
  deployment `4543c29a-cab1-493e-9f70-9a2d6cbbfe02` succeeded, delivering all
  fourteen lessons, 28 figures and 76 practice questions.
- Configured single-tenant Entra authentication using the user-assigned managed
  identity `id-iaisc2web-prod` and federation, without a client secret. The
  enterprise application requires assignment (`appRoleAssignmentRequired=true`);
  `helpme@jridi.org` is assigned the Learner role and its member user type was
  verified in Microsoft Graph.
- The Azure Retail Prices API indicated a Standard base price of **USD 9/month**,
  with 100 GB bandwidth included and USD 0.20/GB thereafter. This is a retail
  estimate, not the subscription invoice or a hard spending cap. No Front Door
  add-on, Functions app, or database has been provisioned.
- A production builder packages only the interface and referenced course
  assets, adds tenant-specific authentication configuration, and excludes
  repository metadata, source tools, documentation, and caches. See
  `deploy/README.md` for the deployment contract.
- `npm test` passed: **246 routes, fourteen lessons, 28 figures, 76 questions,
  and two module reviews**. Quiz isolation, mobile navigation, search, delayed
  responses, and missing-lesson retry passed; no browser errors occurred.
  Seven production-build checks passed, and the tenant-specific artifact was
  built with fifty files.
- Live access checks passed for the root, course page, catalog, two lesson
  files, and an SVG: anonymous requests redirect to login (302). Disabled
  GitHub/Twitter providers return 404. The Entra redirect uses the exact tenant
  and application, with the expected nonce cookie.
  `scripts/check_production_access.py` records these deployment checks.
- On 2026-12-10, the owner confirmed successful interactive sign-in with
  `helpme@jridi.org` and course display: “Oui, le cours s’affiche”. This is
  user confirmation of the authenticated journey, separate from automated
  anonymous-access checks. Rejection tests for unassigned and external-tenant
  identities remain unperformed. Scores remain temporary; no learner progress
  database or authoritative server scoring exists.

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
