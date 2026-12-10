# AI Security Learning Path

An evolving English course project for members of one Microsoft Entra organization.
The product goal is a self-paced learning site with original lessons, quizzes, and
per-learner progress synchronized across devices.

Current delivery: **19 complete English lessons** across modules **1.1–1.3**,
**38 editable SVG figures**, and **104 explained practice questions**: four per
lesson (76 total), eight in the module 1.1 review, twelve in module 1.2, and eight
in module 1.3.
The questions use advanced scenarios, credible competing choices and explanations
for every option. The [assessment standard](docs/ASSESSMENT_STANDARD.md) targets
the depth of judgment associated with CCSP/CISSP preparation; this is not a
measured equivalence to either examination. All nineteen lessons are available for editorial review. The catalog also
provides the full planned course index.

The course is deployed to [Azure Static Web Apps](https://white-beach-07a250e0f.3.azurestaticapps.net/prototype/)
with tenant-specific Microsoft Entra sign-in. Anonymous access to the page and
course assets redirects to login. The enterprise application requires assignment;
`helpme@jridi.org` is the initial assigned learner. On 2026-12-10, the owner
confirmed successful sign-in and course display. The progress API is now deployed
as a linked Flex Consumption Function App; both HTTP routes are indexed and
direct-host anonymous/forged-principal probes return 401. The linked frontend
release also succeeded. On 2026-12-10, the owner confirmed that lesson 1.1.1
completion and its quiz score remained saved after reload. Cross-device and
second-learner isolation checks remain unperformed. See [deployment instructions](deploy/README.md),
[the migration record](docs/AZURE_FUNCTIONS_MIGRATION.md), and
[current status](PROJECT_STATUS.md).

## Explore the course

Use the Azure link above for the deployed course. For local development, serve
this repository root:

```sh
python3 -m http.server 3000 --bind 0.0.0.0
```

Open `/prototype/#/topic/1.1.1` through your development environment's supported
preview connection to start the first lesson. Module 1.2 starts at
`/prototype/#/topic/1.2.1`; module 1.3 starts at `/prototype/#/topic/1.3.1`.
Reviews are at `/prototype/#/quiz/1.1`, `/prototype/#/quiz/1.2` and
`/prototype/#/quiz/1.3`; the searchable index is at `/prototype/#/curriculum`.
The local preview keeps practice answers in source JSON and scores in memory.
The production build switches to the authenticated `/api` service, strips answer
keys and rationales from browser JSON, and saves explicit completion, resume
location and server-graded attempts in Cosmos DB. Only acknowledged saves count
as saved. Quiz-only revisions preserve reading completion and earlier attempts;
current scores apply only to the current quiz version. See [progress storage and costs](docs/PROGRESS_STORAGE.md) for the
implementation and current verification limits.

Web availability is **5/5 (100%)** for module 1.1, **9/9 (100%)** for module 1.2,
**5/5 (100%)** for module 1.3, **19/35 (54.3%)** for domain 1, and
**19/197 (9.6%)** overall. Editorially published coverage remains **0/197**.
These are content-production measures, not learner completion or exam weights.

## Curriculum and project records

- [Complete English index: 197 topics](docs/COURSE_INDEX.md)
- [Editorial coverage by domain and objective](docs/EDITORIAL_PROGRESS.md)
- [Official pilot-outline mapping and verified sources](docs/OFFICIAL_ALIGNMENT.md)
- [Architecture and Azure recommendation](docs/ARCHITECTURE.md)
- [Lesson structure, diagrams and figures](docs/LESSON_TEMPLATE.md)
- [Advanced assessment design and review standard](docs/ASSESSMENT_STANDARD.md)
- [Review record for the 76-question advanced revision](docs/ASSESSMENT_REVIEW.md)
- [Module 1.3 sources and independent review](docs/MODULE_1_3_REVIEW.md)
- [Content schema and authoring instructions](content/README.md)
- [Progress storage, API behavior and costs](docs/PROGRESS_STORAGE.md)
- [Delivery status and next milestones](PROJECT_STATUS.md)
- [Structured curriculum](content/catalog.json)

The outline originates from `anouarjridi/ISC2IA`; its source commit is recorded
in the catalog. It contains 6 domains, 41 objectives, and 197 topics, including
13 existing LaTeX lesson sources. Topic 1.2.9 and all five module 1.3 lessons
were authored for the web because the book has no corresponding lesson sources.
Module 1.3 covers reliability, lifecycle degradation, model collapse, evaluation
metrics and operational modes. Its references include NIST, primary research
and official metric documentation. The complete outline was mapped
to the official ISC2 Artificial Intelligence Security Pilot Exam Outline,
effective October 26, 2026; see the linked evidence and limits. The final
credential name remains unannounced. This is an independent learning project,
not official ISC2 training or an official examination question bank.

## Keep the record current

`content/catalog.json` is the editorial inventory. Each topic has a stable ID,
source availability, web status, quiz status, and a content version. Preserve
IDs when renaming lessons. Status values are `planned`, `draft`, `review`, and
`published`. Existing source text alone does not count as a published web lesson.

After content work, update the affected topic statuses, then run:

```sh
python3 scripts/report_progress.py
```

This validates the hierarchy, lessons, figures, and quizzes, then refreshes the
complete index and coverage report. Update `PROJECT_STATUS.md` with what changed,
verification results, and the next action. Do not invent a project-wide completion percentage from
unestimated software tasks; use explicit milestones alongside content coverage.

`scripts/import_outline.py /path/to/ISC2IA` established the initial catalog.
It deliberately refuses to overwrite an existing catalog, protecting later
editorial work. Review future source changes before merging them into the catalog.

## Validate changes

Content validation uses Python's standard library. Browser checks use Node.js,
Playwright, and Chromium:

```sh
python3 scripts/validate_course.py
npm ci --ignore-scripts --no-audit --no-fund
npm test
npm --prefix api ci --ignore-scripts --no-audit --no-fund
npm run test:api
npm run test:progress
npm run test:production
```

The test uses `BROWSER_EXECUTABLE_PATH` when set, then `/usr/bin/chromium` if
present, otherwise Playwright's browser. If neither browser is available, run
`npx playwright install chromium` before testing. The suite starts its own local
server and checks 247 routes, all nineteen lessons, 38 figures and 104 questions,
mobile layout, search, scoring/retry, reload behavior, and content-load recovery.
Results and figure screenshots go to `test-results/`; the desktop overview is
at [docs/module-1.1-desktop.png](docs/module-1.1-desktop.png). The API tests use
an injected repository and progress-UI tests use a mock service; their passing
results do not prove live Cosmos DB persistence.

## Implementation

The interface uses plain HTML/CSS/JavaScript with structured JSON lessons and
HTML sections. The backend uses CommonJS JavaScript on Node.js 22, packaged as
a separate Flex Consumption Function App linked to Static Web Apps Standard.
Cosmos DB serverless stores versioned progress and immutable quiz attempts.
The linked app uses 512 MB instances, a maximum of forty instances, and no
always-ready instances. Its runtime charges, storage and telemetry are
additional to Static Web Apps and Cosmos; see the migration cost guidance.
Content remains separate from rendering so future lessons can be added without
redesigning the site. See [the architecture](docs/ARCHITECTURE.md) and
[storage design and verification limits](docs/PROGRESS_STORAGE.md).

The initial course baseline was pushed to GitHub as commit `01ec0f4`; the
expanded course and production implementation were pushed as `aceb1b3` on `main`.
Azure Static Web Apps Standard is deployed in East US 2 in the verified
`VS Enter MCT` subscription. Live anonymous-access and identity-redirect checks
passed, and the owner confirmed signed-in course access on 2026-12-10.
Unassigned-user and external-tenant rejection tests remain unperformed. No GitHub Actions workflow is configured. The
production artifact contains only course assets and authentication configuration,
excluding source tools, documentation, and caches.
