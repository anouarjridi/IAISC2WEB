# AI Security Learning Path

An evolving English course project for members of one Microsoft Entra organization.
The product goal is a self-paced learning site with original lessons, quizzes, and
per-learner progress synchronized across devices.

Current delivery: five complete English web lessons for module **1.1**, ten
editable SVG figures, and 28 explained practice questions: four per lesson
(20 total), plus eight module review questions. All five lessons are available
for editorial review. The catalog also provides the full planned course index.

This course preview runs in the Cloud development workspace. Entra authentication,
cloud storage, server-side scoring, and Azure deployment are not implemented.

## Explore the course

From this repository root:

```sh
python3 -m http.server 3000 --bind 0.0.0.0
```

Open `/prototype/#/topic/1.1.1` through your development environment's supported
preview connection to start the first lesson. The module review is at
`/prototype/#/quiz/1.1`; the searchable index is at `/prototype/#/curriculum`.
Practice answers are visible in the downloaded JSON. Scores stay in memory and
clear on reload; learner progress is not synchronized or persisted.

Web availability is **5/5 (100%)** for module 1.1, **5/35 (14.3%)** for domain 1,
and **5/197 (2.5%)** overall. Editorially published coverage remains **0/197**.
These are content-production measures, not learner completion or exam weights.

## Curriculum and project records

- [Complete English index: 197 topics](docs/COURSE_INDEX.md)
- [Editorial coverage by domain and objective](docs/EDITORIAL_PROGRESS.md)
- [Architecture and Azure recommendation](docs/ARCHITECTURE.md)
- [Lesson structure, diagrams and figures](docs/LESSON_TEMPLATE.md)
- [Content schema and authoring instructions](content/README.md)
- [Delivery status and next milestones](PROJECT_STATUS.md)
- [Structured curriculum](content/catalog.json)

The outline originates from `anouarjridi/ISC2IA`; its source commit is recorded
in the catalog. It contains 6 domains, 41 objectives, and 197 topics, including
13 existing LaTeX lesson sources. The official ISC2 exam outline and weights
have not yet been verified. This is an independent learning project, not an
official ISC2 course or an exam question bank.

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
```

The test uses `BROWSER_EXECUTABLE_PATH` when set, then `/usr/bin/chromium` if
present, otherwise Playwright's browser. If neither browser is available, run
`npx playwright install chromium` before testing. The suite starts its own local
server and checks 245 routes, all five lessons, ten figures and 28 questions,
mobile layout, search, scoring/retry, reload behavior, and content-load recovery.
Results and figure screenshots go to `test-results/`; the desktop overview is
at [docs/module-1.1-desktop.png](docs/module-1.1-desktop.png).

## Intended implementation

The proposed production stack is a TypeScript web interface, Azure Static Web
Apps with tenant-specific Entra authentication, Azure Functions, and Cosmos DB.
The current interface uses plain HTML/CSS/JavaScript and structured JSON lessons
with HTML sections. Content stays separate from rendering so future lessons can
be added without redesigning the site. Framework and Azure plan choices remain
open; see the architecture proposal.

No Azure resources, deployment credentials, or GitHub workflows have been
created. Verify the MCT offer, service eligibility, pricing, and tenant policy
before provisioning. No GitHub commit or push is implied by these local files.
