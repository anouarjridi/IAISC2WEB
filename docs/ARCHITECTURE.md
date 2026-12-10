# IAISC2WEB architecture proposal

Status: production architecture proposal. The local course preview and module 1.1 content are implemented; the Azure platform, authentication, and synchronized progress are not. All proposed Azure resources remain unprovisioned. MCT benefit eligibility, current pricing, plan features, and official certification alignment still require verification. Documentation retrieval was blocked during initial planning; the current environment has unrestricted networking.

Historical environment evidence: Azure sign-in was verified on the previous cloud machine for `helpme@jridi.org`, with the subscription displayed as `VS Enter MCT`. This observation does not establish that the current machine is authenticated, that deployment permissions are available, or that the proposed services are covered by MCT benefits. Recheck the intended tenant, subscription, access, and available credit before any provisioning.

## Product and audience

Build an English, self-paced AI security course for users of the owner's Microsoft Entra organization. Learners sign in, browse domains and objectives, study lessons, answer quizzes, and resume their progress from another device. An editorial dashboard separately tracks course production.

Use familiar learning patterns—an outline sidebar, lesson reading area, previous/next navigation, knowledge checks, explanations, bookmarks, and a domain dashboard. Create original content and visual design. Do not copy proprietary ISC2 training screens, question banks, or branding, and do not imply official ISC2 endorsement.

The current source outline contains 6 domains, 41 objectives, and 197 topics, with 13 English LaTeX lesson sources. Module 1.1 now has five complete web lessons, ten editable SVG figures, four questions per lesson, and eight module review questions: 28 questions in total. Web availability is 5/5 (100%) for module 1.1, 5/35 (14.3%) for domain 1, and 5/197 (2.5%) overall. All five lessons and quizzes have status `review`; editorially published coverage is still zero. This inventory is not a verified official examination blueprint or weighting.

The preview loads versioned JSON lessons and practice quizzes from the catalog. Its plain HTML/CSS/JavaScript interface supports lesson navigation, search, responsive figures, explained scoring and retry. Scores exist only in memory and clear on reload; answer keys are downloadable. Production identity, persistence, and server scoring remain separate implementation work.

## Recommended Azure design

| Component | Proposal | Purpose |
| --- | --- | --- |
| Web application | Azure Static Web Apps, on a plan supporting custom tenant-specific authentication and the required API integration | Deliver the course interface and protected content routes |
| Identity | Microsoft Entra ID, single-tenant app registration | Organization-only sign-in and centrally managed access |
| API | A separately managed Azure Functions application, integrated with Static Web Apps | Validate identities, record lesson completion, score quizzes, and expose learner/admin APIs |
| Persistence | Azure Cosmos DB for NoSQL | Store per-user progress, quiz attempts, and content-version references |
| Content | Reviewed versioned lesson files and a structured curriculum manifest in Git | Add and revise lessons without redesigning the application; current files are JSON with HTML sections |
| Deployment | GitHub Actions to a staging environment, followed by controlled production promotion | Repeatable builds and review before release |

Static Web Apps Standard is the expected starting plan for custom authentication and linked APIs; confirm the current feature matrix, regional availability, and subscription support. The choice of a separately managed Function App allows explicit identity, configuration, and operational control. It does not imply that its cost is included in Static Web Apps.

Choose a supported Functions hosting plan and Cosmos DB capacity mode after checking regional support, expected users, request volume, and budget. A small serverless database is a candidate, not an assumption that all usage is free. Establish Azure budget alerts and monitor Functions, database, logging, and bandwidth usage. Budget alerts do not impose a hard spending cap. Confirm the exact MCT subscription offer and remaining credit in Azure before provisioning.

### When App Service is preferable

Use Azure App Service instead if the project needs substantial server-side rendering, long-running application processes, framework-specific server features, or a single server application with integrated session handling. It also offers a simpler conceptual deployment for a conventional full-stack application, with the tradeoff of maintaining the server runtime and choosing an appropriate hosting plan.

The initial course is predominantly read-heavy content plus short authenticated API calls, so Static Web Apps is the proposed default. Avoid deploying both products for the same role without a concrete requirement.

## Authentication and authorization

1. Register the application for the organization's tenant only. Configure the tenant-specific issuer and exact callback URLs; do not use a general multitenant issuer as an organization membership check.
2. Require application assignment and assign the intended employee learner group and administrator group. Define whether guests are permitted; for the current organization-only scope, default to excluding guest accounts until explicitly authorized. Apply the organization's Conditional Access and MFA policies as appropriate.
3. Configure the selected Static Web Apps authentication provider, disable unwanted providers, and restrict course/content and API routes. Unauthorized access must fail closed. An application route fallback must never turn a protected API or content path into a public response.
4. Derive a stable user identifier from validated identity, using the tenant and subject/object identity rather than an email address. Never accept a client-supplied user ID as authority to read or update progress.
5. Protect the Function App's direct endpoint as well as requests routed through Static Web Apps. A client-supplied `x-ms-client-principal` header is not authentication. Use the supported linked-backend protection and validate its trust boundary; alternatively validate Entra access tokens server-side for the intended tenant, audience, issuer, signature, and expiry. Test that forged headers and direct unauthenticated backend calls are rejected before release.
6. Map learner and administrator permissions explicitly. Hiding an admin button does not authorize an API. Enforce roles and ownership on every server operation.
7. Prefer platform-managed sessions with secure cookies. Do not store access tokens in frontend local storage. Restrict CORS, validate input, and apply CSRF protections appropriate to the chosen session mechanism. Use managed identity and database RBAC where supported; otherwise keep connection secrets in Azure configuration/Key Vault, never in the frontend or Git.

If the course must be private, do not embed all lesson text in a publicly downloadable JavaScript bundle. Serve lesson content through protected routes or an authenticated content API, and test the generated assets for unintended disclosure. Preview environments must not silently expose production course content or learner data.

## Content model and learning experience

Keep stable IDs such as `1`, `1.2`, and `1.2.3`, independent of filenames or titles. The curriculum manifest describes each domain, objective, and topic, its display order, source reference, editorial status, content version, and lesson/quiz paths. Current JSON lessons contain objectives, prerequisites, titled HTML sections, a summary, and practice questions; see [the content schema](../content/README.md). Their HTML is trusted, reviewed repository content, not learner input. No estimated durations have been invented. A future authoring format can compile to the same content model. Move correct answers and scoring rules to the server for production assessments.

The preview currently uses hash routes such as `/prototype/#/topic/1.1.1`,
`/prototype/#/quiz/1.1`, and `/prototype/#/curriculum`. Suggested production routes:

- `/dashboard`: resume learning and see domain progress.
- `/course`: complete outline with available and planned lessons clearly distinguished.
- `/learn/1/1.2/1.2.3`: lesson, terminology, worked scenario, and summary.
- `/quiz/1.2`: objective knowledge check with feedback after submission.
- `/review`: bookmarks and topics needing revision.
- `/admin/content`: authorized editorial progress and release status.

Each lesson should have learning objectives, explanations, a worked security scenario, diagrams and figures, key distinctions, and a revision summary. Module 1.1 provides four explained questions after each lesson and eight after the module. Add domain review assessments as domain content becomes available. These counts are course design choices, not ISC2 requirements. No pass threshold or mastery rule is implemented.

## Progress, assessment, and versioning

Maintain distinct metrics rather than one ambiguous percentage:

| Metric | Definition |
| --- | --- |
| Learning completion | Completed required learning units / required units in the learner's assigned course release |
| Quiz score | Correct answers / scored questions in a submitted attempt; report the attempt and assessment version |
| Editorial coverage | Web-published lessons / all planned topics, with separate counts for source-only, draft, reviewed, and published lessons |

Aggregate learning completion at objective, domain, and course level from the underlying units; do not average percentages of unequal groups. Display how many units remain unpublished so an incomplete curriculum cannot look like the entire certification syllabus is complete. A source LaTeX lesson counts as available source material, not as a published web lesson or finished quiz.

Initially, track lesson reading completion separately from quiz mastery. Learners explicitly mark a lesson complete; merely opening a page is not evidence of mastery. A subdomain can show, for example, `4/5 lessons read` and `quiz not passed` independently. If a later course policy requires both, calculate a separate validated-completion indicator and show that rule.

The API retrieves the learner's stored records from validated identity, checks topic and release IDs against the server-side manifest, and performs idempotent completion updates. Persist timestamps and versions. Use conditional writes/version fields to prevent accidental loss of progress from two devices. Partition learner records by stable tenant/user identity and enforce ownership server-side; a partition key alone is not authorization.

For quizzes, return prompts and options without correct-answer keys. On submission, the server selects the versioned answer key, scores the attempt, and records the result. Return explanations after submission. Preserve attempt history and distinguish latest score, best score, and pass status. Avoid claims that these practice results predict official examination success. Protect against duplicate submissions and define retry/rate limits.

Pin a learner's enrollment to a published curriculum release. Cosmetic edits can preserve completion; substantial learning-objective changes may require revalidation. Define that decision explicitly at publication and retain historical attempts. Never silently rewrite past scores or reset all progress on every content edit.

## Editorial workflow and delivery stages

1. **Foundation:** the course shell, content manifest, index, search, and editorial reporting are implemented. Official-outline alignment, tenant configuration, Azure entitlement, and progress rules remain to be confirmed.
2. **Module and platform:** objective `1.1` has five complete English web lessons and original quizzes awaiting editorial publication. Implement Entra sign-in and server-persisted progress, then validate the complete authenticated journey with at least two distinct learner identities and one administrator before deployment.
3. **Content expansion:** migrate the remaining eight available source lessons in `1.2`, then author missing topics, with a quiz and editorial review for each completed objective.
4. **Learning features:** expand the existing topic search and add bookmarks, domain reviews, and instructor reporting when the core workflow is proven. Introduce labs, spaced repetition, or AI tutoring only after their content, privacy, and cost implications are assessed.

Every content change follows draft → review → publication. Current Python validation checks content paths, hierarchy, lesson structure, HTML restrictions, SVG metadata, and quiz answer/rationale consistency. Browser tests cover all 245 current routes, the five lessons and 28 questions, mobile layout, and asynchronous loading/retry. These technical checks do not establish pedagogical accuracy or official alignment. A future production release should update the manifest atomically with its lessons and assessment versions and retain the prior release for rollback.

Before production, verify organization-only sign-in, guest policy, learner-to-learner data isolation, admin authorization, server scoring, refresh and cross-device persistence, protected content delivery, keyboard accessibility, and responsive layouts. Define learner-data retention and deletion, database recovery, operational alerts, and an export path appropriate to the organization's needs.

## Decisions still to confirm

- Exact ISC2 certification title, current official outline version, and domain weights.
- Azure/MCT subscription offer, supported services, region, and monthly budget.
- Entra tenant, learner/admin group assignments, and whether guest accounts are prohibited.
- Quiz sizes, pass rules, retakes, and how major content revisions affect completion.
- Whether lesson content is private to the organization or intentionally public while learner data remains private.

Reference pages for later verification: [Azure Static Web Apps](https://learn.microsoft.com/azure/static-web-apps/overview), [custom authentication](https://learn.microsoft.com/azure/static-web-apps/authentication-custom), [Azure App Service](https://learn.microsoft.com/azure/app-service/overview), and [ISC2 certifications](https://www.isc2.org/certifications). These links are reference destinations, not evidence that their current contents were verified during this task.
