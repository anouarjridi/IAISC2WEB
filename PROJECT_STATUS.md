# Project status

Updated: 2026-12-10. Scope: modules 1.1–1.3, private Azure course, and persistent-progress implementation.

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
- Original advanced quizzes should demand CCSP/CISSP-like judgment, with
  credible alternatives and rationales for every option. Follow
  `docs/ASSESSMENT_STANDARD.md`; official difficulty equivalence is not measured.

## Delivery ledger

| Work item | State | Evidence / next action |
| --- | --- | --- |
| Inventory source curriculum | Done | 6 domains, 41 objectives, 197 topics; 13 lesson sources |
| English index and structured catalog | Done | `content/catalog.json`, `docs/COURSE_INDEX.md` |
| Editorial percentages | Done | Generated `docs/EDITORIAL_PROGRESS.md`; update after content changes |
| Azure architecture and identity model | Implemented | Static Web Apps Standard, tenant-specific Entra, linked Flex Consumption Node.js 22 Functions and Cosmos DB serverless; see `docs/PROGRESS_STORAGE.md` |
| Navigable course design | Verified | 247 hierarchy/review routes, nineteen lessons, 38 figures and 104 questions passed; no browser errors |
| Official syllabus alignment | Pilot outline mapped | All 6 domains, 41 objectives and 197 bullets match the outline effective 2026-10-26; see `docs/OFFICIAL_ALIGNMENT.md` |
| Entra sign-in and role enforcement | Owner sign-in confirmed | Owner confirmed course display after login on 2026-12-10; assignment required and anonymous protection verified; unassigned/external-user tests remain unperformed |
| Persistent learner progression | Owner-confirmed save/reload | `helpme@jridi.org` confirmed lesson 1.1.1 completion persisted after reload on 2026-12-10; cross-device check remains unperformed |
| Production quiz scoring | Owner-confirmed saved score | Owner submitted the lesson quiz and confirmed the score persisted after reload; production browser JSON omits answer material |
| Advanced assessment revision | Deployed; signed-in transition check pending | All 76 questions rewritten and independently reviewed; version 2 preserves reading and earlier attempts; see `docs/ASSESSMENT_REVIEW.md` |
| Convert module 1.1 | Available for review | Five complete lessons, ten editable SVG figures, 20 lesson questions and eight module review questions |
| Convert module 1.2 | Available for review | Nine lessons, eighteen SVG figures, 36 lesson questions and twelve review questions; 1.2.9 is newly authored |
| Author module 1.3 | Independently reviewed and tested | Five original web lessons, ten editable SVG figures, 20 lesson questions and eight module review questions; see `docs/MODULE_1_3_REVIEW.md` |
| Editorial publication | Pending | All nineteen lessons and quizzes remain in editorial `review`; source and technical checks do not replace editorial publication |
| Azure deployment | Deployed | `iaisc2web-prod` Standard in East US 2 serves the nineteen-lesson release; both deployments succeeded and post-release access checks passed |
| GitHub course release | Versioned on main | Source and release records are tracked together; use Git metadata for the exact revision. Git pushes and Azure deployments are separate operations |

## Content baseline

Source-book availability remains **13/197 (6.6%)**. Domain 1: **13/35 (37.1%)**;
objective 1.1: **5/5 (100%)**; objective 1.2: **8/9 (88.9%)**; objective 1.3:
**0/5**. All other objectives have only an outline in the source book.

Available web lessons and topic knowledge checks: **19/197 (9.6%)** overall,
**19/35 (54.3%)** in domain 1, **5/5 (100%)** in module 1.1, **9/9 (100%)** in
module 1.2, and **5/5 (100%)** in module 1.3. Each lesson has two figures and four
questions: **38 figures and 76 lesson questions**. Module reviews contain eight,
twelve and eight questions respectively, bringing the total to **104 questions**.
Topic 1.2.9 and all five module 1.3 lessons are original web authorship without
source-book lessons; they do not increase the LaTeX source-availability count.
The nineteen-lesson content is deployed in Azure. The owner's signed-in review
of the new module has not yet been performed.

Editorially published web lessons and topic knowledge checks remain
**0/197 (0%)**. All nineteen available lessons and their quizzes await editorial
publication. This status is separate from Azure deployment. See the generated
report for every domain and objective. Owner-confirmed completion and score
persistence are recorded separately from these editorial percentages.

## Progress contract

- Reading: explicitly completed required lessons / required lessons in the
  assigned release, shown for each objective, domain, and overall course.
- Assessments: latest score, best score, and attempt history tracked separately; no pass threshold is adopted.
- Mastery: a separate indicator combining reading and passed quizzes only
  after the course owner agrees on that rule.
- Unpublished topics stay visible as planned. Display coverage of the full
  curriculum beside completion of currently assigned material.
- Aggregate underlying lesson counts; do not average unequal objective percentages.
- Server timestamps and content/assessment versions preserve history.
- Quiz-only revisions use independent assessment versions, preserving completed
  reading and prior attempts. Current score summaries exclude earlier versions.

Each available lesson has four practice questions. Modules 1.1, 1.2 and 1.3 have
eight, twelve and eight review questions respectively, with explanations for
every option and retries.
Local-preview scores are temporary. The production implementation grades and
stores attempts through the API, with versioned latest/best summaries. No pass
threshold or mastery policy has been adopted; future rules must remain distinct
from ISC2 examination rules.

## Next milestone

Review module 1.3 in the owner's signed-in production session.
Keep the signed-in assessment version 2 transition check pending until the owner
confirms it; the earlier save/reload confirmation concerns the previous quiz
version. Verify resume from another browser/device, real two-learner data
isolation, and rejection of unassigned/external-tenant users separately.

Continue editorial review of modules 1.1–1.3. The next content milestone is
**module 1.4 — Apply Data Management and Privacy in AI**, with five planned topics.

## Module 1.3 — 2026-12-10

Release: `2026-12-10.3`. Full validation passed and production deployment completed.

- Authored five original English lessons for **Evaluate AI Limitations and
  Performance**: reliability limitations, lifecycle degradation, model collapse,
  standard evaluation metrics and benchmarks, and operational modes.
- Added ten editable SVG figures, twenty advanced lesson questions and an
  eight-question integrated review. Figures have text alternatives and captions;
  hypothetical scenarios and illustrations are distinguished from measurements.
- The teaching connects uncertainty and evidence quality, drift diagnosis,
  recursive-data lineage, task-appropriate metrics and benchmarks, and the
  authority and evidence required for human or automated operation. Synthetic
  data, drift and human review are treated with explicit conditions rather than
  blanket rules.
- Primary-reference verification and separate teaching/figure and question
  reviews support this release. Reviewers challenge the strongest alternative,
  check teaching support and calculations, and inspect figure rendering.
  All five bodies, ten rendered figures and twenty-eight questions passed
  independent review after corrections. The lead also inspected representative
  figures and a mobile lesson render. Sources and findings are recorded in
  `docs/MODULE_1_3_REVIEW.md`.
- New lessons and their quizzes begin at version 1; the module review also
  begins at version 1. Existing lesson reading versions remain 1, and all
  existing lesson/module quiz versions remain 2. Existing question IDs, content
  and attempt history are preserved. No learner-data migration is required.
- Availability rises to **19/197 (9.6%)** overall and **19/35 (54.3%)** in
  domain 1. Source-book availability remains thirteen; the original book is
  unchanged. Editorial status stays `review`.
- Content validation and the expanded browser suite passed: **247 routes,
  nineteen lessons, 38 figures and 104 questions**, with no browser errors.
  All **29 API tests**, the mock progress-interface suite with catalog-derived
  denominators, and **26 production artifact checks** passed.
- The 44 existing lesson, quiz and figure files are byte-identical to the
  previous release. All fourteen previous reading definitions and sixteen
  assessment definitions in the server manifest are unchanged. Existing
  records therefore keep their versions; adding lessons changes the available
  reading denominator, not the completed-lesson records.
- API deployment `cf002d6f-2874-4fc8-9af6-cf7994b2e56a` completed with CLI
  exit 0, is active, and indexed both HTTP functions. Three direct-host
  unsigned/forged-request probes returned 401. Frontend deployment
  `99a7fb89-e648-4af7-b161-6e64a886e7a4` succeeded; ARM reports Ready and
  the backend link remains Succeeded. Existing anonymous-access and tenant
  checks passed, and four new module lesson/quiz/figure paths redirected to
  login. Authenticated owner review of this new module remains pending.

## Advanced assessment revision — 2026-12-10

- Rewrote all **76 existing questions** in English around application, evidence,
  constraints, control boundaries and trade-offs, following the owner's request
  for CCSP/CISSP-like reasoning demand. The questions are original practice;
  their difficulty has not been psychometrically calibrated against those exams.
- Separate reviewers checked every item against the lesson material, defended
  the strongest alternatives, recomputed calculations and re-read corrections.
  Weak distractors, close worked-example repetitions and ambiguous assumptions
  were corrected. No substantive blockers remain. The review record is in
  `docs/ASSESSMENT_REVIEW.md`; future authoring follows
  `docs/ASSESSMENT_STANDARD.md`.
- Course release is `2026-12-10.2`. All fourteen lesson quizzes and both module
  assessments use version 2. Lesson text, 28 figures, question IDs/counts and
  reading versions remain unchanged. No learner records are migrated or deleted.
- Reading completion uses lesson version 1. Previous quiz attempts remain in
  history, explicitly labelled; current latest/best scores belong to version 2.
  Legacy quiz-version fallback and stale-version rejection are tested. The API
  package validator also rejects mismatched course, reading or quiz versions.
- **29 API tests**, the mock progress-interface suite, **26 production checks**,
  and the full **246-route / 76-question browser suite** passed. An additional
  mobile pass checked all sixteen assessment routes at 390 px without horizontal
  overflow. Browser checks reported no errors. Editorial status stays `review`.
- API deployment `4a544d1a-285e-4df1-aadd-684b0aedd7ca` completed successfully,
  is active, and indexed both functions. All three direct-host protection probes
  returned 401. Frontend deployment `c06c803f-fadf-452d-9540-3989d2dacd6e`
  succeeded; ARM reports Ready and the backend link remains Succeeded. Live
  anonymous-access, forged-principal and tenant-redirect checks passed.
- The owner has been asked to check retained reading, previous attempt history,
  and a new version 2 score after reload in their Entra session. This new check
  is pending; the earlier owner confirmation concerns version 1 persistence.

## Linked Flex Functions migration — 2026-12-10

- Created `func-iaisc2web-prod` in East US 2 with Node.js 22, 512 MB, maximum
  forty instances and `alwaysReady: []`; storage is `stiaisc2webapi5f3e`.
  Application Insights uses `log-iaisc2web-prod`, with thirty-day retention and
  a 0.05 GB/day ingestion cap. The cap is not a hard spending cap.
- Linked the Function App to the existing course. Modern ARM `linkedBackends`
  shows the Succeeded mapping; the legacy function collection was empty.
  Entra tenant, assignment rules, learner-key site scope and origin are unchanged.
- Hardened backend Easy Auth to the exclusive SWA provider with HTTPS,
  Return401 and no excluded paths. Three direct-host attack probes passed
  before code deployment and again after the corrected deployment.
- First linked ZIP `ecf5f069-38ba-4870-953e-eb101e52cd13` was accepted but
  trigger sync/host returned 503. Logs showed ZIP permission validation failure.
  Generated artifacts had 0600 files/0700 directories; the builder now applies
  0644/0755 and explicit ZIP directory entries without changing source modes.
- Corrected ZIP deployment `a32f1848-d76e-483d-87d0-b14fbde16ea9` completed
  with CLI exit 0. Both HTTP routes indexed, and direct-host probes returned
  401. This establishes linked-host recovery; it does not prove that the earlier
  managed-host failures shared the same cause.
- All **25 production checks** passed. API contract tests (26) and mock progress
  UI checks remain the local contract evidence. Seven backend settings were
  transferred and verified in memory; no secret values were printed or saved.
- After verifying that all seven legacy SWA Cosmos/COURSE settings matched
  the Function App, removed them from Static Web Apps. Readback confirms only
  `AZURE_CLIENT_ID` and `OVERRIDE_USE_MI_FIC_ASSERTION_CLIENTID` remain there.
  The Cosmos key is now configured only in the Function App backend settings.
- Linked frontend deployment `1823a33d-8cbc-4e33-aebd-ef4d2f1ff94f`
  succeeded in 15.7 seconds; ARM reports Ready. The Succeeded backend mapping
  remains intact. Post-release SWA anonymous page/JSON/SVG and forged API
  requests redirect to the intended Entra login, with other providers disabled.
  Direct backend probes returned 401 again after configuration.
- On 2026-12-10, `helpme@jridi.org` marked lesson 1.1.1 complete, submitted its
  quiz, reloaded, and confirmed: “Oui, la progression et le score sont conservés”.
  This is owner-confirmed end-to-end Azure API persistence for that learner.
  Actual cross-device and second-real-learner isolation tests remain unperformed;
  mock account-isolation checks are separate evidence.
- Flex, Functions storage and telemetry add separate meters. See
  `docs/AZURE_FUNCTIONS_MIGRATION.md` for reproducible commands, verified retail
  rates, shared-grant assumptions and remaining verification limits.

## Persistent progress implementation — 2026-12-10

- Created `cosmos-iaisc2web-prod` in East US 2 with serverless capacity,
  database `course`, and container `learnerProgress` partitioned by
  `/learnerKey`. The API uses the existing Static Web Apps Standard managed
  Functions integration with Node.js 22; no standalone Functions plan was added.
- The backend Cosmos key is held only in Static Web Apps application settings.
  Existing Entra sign-in still uses managed-identity federation without a client
  secret. No database credential is included in source or browser bundles.
- Added explicit versioned lesson completion, resume location, server-graded
  immutable quiz attempts, UUID retry protection, latest/best summaries, and
  acknowledged-save UI states. Production JSON omits answer keys and rationales.
  The local preview remains memory-only; no browser storage was introduced.
- All **26 API tests** passed using an injected repository. The progress UI's
  mock-service checks passed, including account isolation. All **11 production
  build checks** passed. These checks do not prove live database persistence.
- Progress deployment `7d7438e3-bff4-4108-9eeb-9c84ee9d0cd2` failed after
  199 seconds with “Failed to deploy Azure Functions”; Azure
  resource-manager build status is `Failed`. The bounded retry
  `76d99d49-120b-4d5e-9382-064f39a5489b` also failed after 76.778 seconds
  with the same error. The root cause is unknown; no further unchanged retries
  are being made.
  The earlier static course remains deployed; this failure does not establish
  a working progress API or successful live saves.
- A checksum-verified Node.js 22.24.0 / Core Tools 4.17.0 local host run
  loaded the packaged API from a temporary copy and indexed both HTTP routes.
  Web/script host lifecycles were healthy; storage health was unhealthy because
  `AzureWebJobsStorage` was deliberately omitted. This verifies package loading,
  not live Cosmos or Azure managed-host activation. Azure activation remains
  blocked after both attempts. See `docs/AZURE_DEPLOYMENT_DIAGNOSTICS.md`.
- The direct Cosmos integration check was blocked by the Cloud proxy with
  `CONNECT 403`. No successful live persistence check was obtained. This is a
  limitation of the development environment's path to Cosmos, not evidence that
  the Azure-hosted API cannot connect. Authenticated real-user save/reload and
  cross-device verification remain pending.
- Verified East US 2 retail prices: **USD 0.25 per million RU** and **USD 0.25
  per GB-month**. One GB plus one million RU is approximately **USD 0.50/month
  before tax**, excluding additional charges. The existing Static Web Apps
  Standard base is approximately USD 9/month. Remaining MCT credit is unknown;
  see `docs/PROGRESS_STORAGE.md` for assumptions, retention and backup limits.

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
