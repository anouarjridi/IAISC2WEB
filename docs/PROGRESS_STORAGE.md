# Persistent learner progress and storage costs

Updated: **2026-12-10**. The Cosmos resources and a linked Flex Consumption
Function App are created. The corrected API ZIP deployed, both HTTP routes
indexed, and three direct-host rejection probes returned 401. The linked
frontend release succeeded. On 2026-12-10, the owner confirmed lesson 1.1.1
completion and its quiz score remained saved after reload. Real cross-device
and second-learner isolation checks remain unperformed.

## Selected hosting and resources

The browser calls `/api` on the existing Static Web Apps Standard site, which
proxies requests to `func-iaisc2web-prod` in East US 2. The separate Function App
uses Node.js 22, 512 MB, at most forty instances, and no always-ready instances.
Easy Auth v2 protects its direct endpoint. The prior managed-Functions failures
are historical; see [the migration record](AZURE_FUNCTIONS_MIGRATION.md).
The API uses locked dependencies in `api/package-lock.json`.

| Component | Selected configuration | Status at this update |
| --- | --- | --- |
| Course hosting | Existing `iaisc2web-prod`, Static Web Apps Standard | Deployed; the owner confirmed course access |
| API | Linked Flex Consumption Functions, same-origin `/api`, Node.js 22 | Corrected ZIP deployed; two routes indexed; direct-host rejection passed |
| Cosmos DB account | `cosmos-iaisc2web-prod`, serverless, East US 2 | Created |
| Database | `course` | Created |
| Container | `learnerProgress`, partition key `/learnerKey` | Created |
| Consistency and transport | Session consistency; minimum TLS 1.2 | Selected account configuration |
| Backup | Periodic, locally redundant, every four hours, eight-hour retention | Selected account configuration |

The account disables key-based metadata writes. This restricts resource
management using account keys; it does not turn a data-access key into a
read-only or per-learner credential. Application authorization remains necessary.

Single-tenant Entra authentication and the application's assignment requirement
remain unchanged. The linked API requires Easy Auth v2's exclusive
AzureStaticWebApps provider bound to the course hostname, HTTPS, Return401 and
no excluded paths. The API validates the authenticated `aad` principal and
derives ownership server-side; caller-supplied learner IDs are not authoritative.

## Credentials and the hosting tradeoff

The current API retains Cosmos account-key access. The seven Cosmos/COURSE
settings were transferred in memory to the Function App and matched on readback;
no secret values were printed or written to files. After verifying the match,
the legacy Cosmos/COURSE settings were removed from Static Web Apps; its two
Entra federation settings remain. The Cosmos key is now configured only in the
Function App backend, never browser content, Git, reports or logs. The endpoint and
database/container names are configuration; the account key is the secret.

The former managed hosting lacked backend managed identity. The linked Function
App supports it, but a Cosmos RBAC/managed-identity migration is a separate,
unimplemented change. The existing identity used for Entra sign-in federation
continues its original role.

The API reads `COSMOS_ENDPOINT`, `COSMOS_KEY`, `COSMOS_DATABASE`,
`COSMOS_CONTAINER`, `COURSE_TENANT_ID`, `COURSE_SITE_ID`, and `COURSE_ORIGIN`
from backend configuration. `COURSE_ORIGIN` must be the site's exact HTTPS
origin; `COURSE_SITE_ID` is a stable server-owned scope. Changing the tenant
or site scope changes the derived learner key.

Keep this Cosmos account dedicated to the course. Rotate its keys by updating
the backend setting, verifying access, and then retiring the old key. No
credential value belongs in these instructions.

## What is stored

Each learner's partition key is a SHA-256 digest scoped by the tenant, site,
`aad` provider, and Static Web Apps user ID. This is a pseudonymous identifier,
not an Entra object ID and not anonymization. No email address is stored in
Cosmos DB. The response includes a separate opaque `user.id` for frontend
account-change detection and `displayName` for display; neither is accepted
from the browser as authority to select stored records.

The Static Web Apps user ID is specific to the site. Deleting a user from the
app and adding them again can create a new ID and therefore a new learner
partition. Do not silently merge records based on an email address. Any future
account-migration process needs explicit ownership verification.

| Record | Purpose and behavior |
| --- | --- |
| Lesson completion | Explicit learner action, tied to the lesson/content version; opening a page does not complete it |
| Resume location | The most recently acknowledged visit, used to resume learning independently of completion |
| Quiz attempt | Immutable, server-graded submission with a UUID used for idempotent retries |
| Quiz summary | Latest and best results kept separately, with bounded recent history for display |
| Version and timestamps | Identify which content and assessment were completed; record server-confirmed changes |

The `progress` document in each learner partition contains versioned lesson
and quiz records, a revision counter, the resume location, and the twenty most
recent attempt summaries. Separate `attempt:<uuid>` documents retain immutable
submission results. Previous-version completions remain identifiable as old
versions; they do not silently count as completion of a changed lesson. Latest
and best scores are calculated separately for each quiz version.

A lesson's `version` and catalog `contentVersion` identify its reading content.
Its independent `quiz.version` identifies the assessment; older lessons without
that field fall back to the lesson version. Module assessments use their own
`version`. A quiz-only revision therefore preserves completed reading and resume
state. Earlier attempts stay in history with a Previous version label, while
current latest/best scores start with attempts on the new assessment. The API
rejects a new submission from a stale quiz version; an exact retry of an already
stored UUID still returns its original result.

Adding available lessons increases the reading-completion denominator without
clearing earlier completed records. A learner's percentage can therefore fall
when new material is added even though the completed-lesson count is unchanged.
Release `2026-12-10.3` adds five lessons and six new assessments at version 1;
existing reading versions and version 2 assessment results are preserved.

The API grades questions against `api/content-manifest.json`, generated from
the reviewed repository content. Production browser JSON omits answer keys and
rationales; feedback comes from the API after submission. The manifest contains
the assessment data required for grading without lesson HTML.

Optimistic concurrency through ETags and transactional batches within the
learner partition protects related updates. A quiz retry uses the same attempt
UUID so a network retry cannot silently create duplicate attempts. Only a
successful server acknowledgement may be displayed as a saved change.

The interface does not use browser storage for progress, tokens, or an offline
write queue. A failed save must remain visibly unsaved and offer a retry. The
stored server state, rather than a local percentage, supports resuming on
another device after login.

## API contract

The implementation is in `api/src/service.cjs`, with Cosmos access in
`api/src/repository.cjs`. Every route derives the learner partition from the
edge-authenticated principal; no route accepts another learner's partition key.

| Request | JSON body or query | Successful response |
| --- | --- | --- |
| `GET /api/progress` | None | Full snapshot: opaque user ID/display name, course version, revision, update time, lesson records, resume location, quiz summaries and recent attempts |
| `PUT /api/progress/lessons/{topicId}` | `{ "version": 1, "completed": true }` | Full acknowledged snapshot; `false` explicitly clears completion for that version |
| `PUT /api/progress/resume` | `{ "topicId": "1.1.1", "version": 1 }` | Full acknowledged snapshot; does not complete the lesson |
| `POST /api/progress/attempts` | `{ "attemptId": "<UUID>", "quizId": "lesson:1.1.1", "version": 1, "answers": [0, 1, 2, 3] }` | Stored score, timestamp, version, submitted answers, per-option feedback and resulting progress revision |
| `GET /api/progress/attempts` | Optional `quizId`; `limit` from 1 to 50, default 20 | `{ "attempts": [...], "hasMore": true/false, "nextCursor": null }` |

Quiz IDs use `lesson:<topicId>` or `module:<objectiveId>`, for example
`module:1.2`. Answers are zero-based option indices in question order. Every
question must be answered. The API validates the available content and version
against its own manifest. Reusing the same attempt UUID with the same payload
returns the original result; reusing it for different answers returns a
conflict. The recent-history endpoint is intentionally bounded; it does not yet
provide pagination through all retained attempts.

Writes require JSON, the exact configured `Origin`, and
`X-Course-Request: 1`; a supplied Fetch Metadata site must be `same-origin`.
Bodies are limited to 8,192 bytes. Responses use `Cache-Control: no-store`.
The principal header is trusted only through the verified Static Web Apps link
and backend Easy Auth boundary. The same handlers must not run as an
unprotected public server accepting caller-supplied principal headers.

Errors use `{ "error": { "code": "...", "message": "..." } }`.
The implemented statuses distinguish invalid input (400), missing authentication
(401), rejected request origin (403), unavailable content/route (404), stale
content or idempotency/concurrency conflict (409), oversized bodies (413), wrong
content type (415), and unavailable storage (503). Raw database diagnostics,
credentials, and internal learner keys are not returned. A 503 is never
presented as a successful save.

## Database cost

The following **East US 2 retail prices in USD** were verified using the Azure
Retail Prices API on 2026-12-10. They are estimates before tax, not a quotation
of the MCT subscription's invoice or remaining credit.

| Meter | Retail price |
| --- | ---: |
| Azure Cosmos DB serverless request units | **$0.25 per 1 million RU** |
| Azure Cosmos DB data stored | **$0.25 per GB per month** |

For example, **1 GB stored for a month plus 1 million RU costs approximately
$0.50 for those two meters**. The estimate excludes additional consumption,
any separately charged backup or data transfer, and other services. It is not
a guaranteed bill or a spending cap.

An RU is a measure of database work, not one HTTP request. Reads, writes,
queries, document size, indexing, and retries affect consumption. A page visit
or quiz submission may cause more than one database operation. Actual request
charges and storage should be measured before projecting a learner count into
a monthly bill. Serverless avoids a provisioned-throughput reservation; it
does not make operations or storage free.

The existing Static Web Apps Standard base price is approximately **$9/month**,
with 100 GB bandwidth included and then $0.20/GB at the checked retail rate.
The API now uses a separately metered Flex Consumption plan, plus Functions
storage and telemetry. Using the simple database example, the Static Web Apps
base plus database subtotal is **$9.50/month before tax**; that subtotal excludes
Flex compute/executions, storage, logs and other charges. See the migration cost
table for those rates and the limits of shared grants and ingestion caps. Remaining MCT credit and
the actual subscription's billing treatment are unknown. No free-service or
zero-cost guarantee is made.

## Retention and recovery

Records have no automatic expiry in this initial design. A bounded recent
history returned to the interface does not mean older immutable attempts have
been deleted. An authorized learner-data deletion process remains a separate
future implementation; the API does not expose a general administrative delete
operation merely to support learner progress.

The selected four-hour/eight-hour periodic backup policy is not continuous
point-in-time recovery. Locally redundant backups are not a cross-region
disaster-recovery arrangement. Restore permissions, procedures, and a recovery
exercise must be established before claiming a tested recovery capability.

## Verification record and remaining checks

The 29 API tests passed using an injected repository. The progress UI's mock-API
suite passed, including account isolation and quiz-only version transitions, and 26 production-build checks
passed. These tests cover the implemented contract and package boundaries;
they do not prove access to the live database.

Release `2026-12-10.2` deployed assessment version 2 without changing reading
versions. The owner-confirmed save/reload below concerns the earlier assessment;
signed-in verification of the new version transition is pending.

The direct Cosmos integration check was blocked by the Cloud environment's
proxy with `CONNECT 403`. No successful live persistence check was obtained.
This describes the development environment's network path, not a confirmed
failure of the Azure-hosted API. Deployment
`7d7438e3-bff4-4108-9eeb-9c84ee9d0cd2` failed after 199 seconds with “Failed
to deploy Azure Functions”; Azure records build status `Failed`. The bounded
retry `76d99d49-120b-4d5e-9382-064f39a5489b` failed after 76.778 seconds
with the same error. No further unchanged retries are being made. The root
cause remains unproven. At that stage, the static course remained the last
successful release. The subsequent linked deployment below supersedes that
blocked deployment state.

A further local check loaded the actual packaged API using checksum-verified
Node.js 22.24.0, Core Tools 4.17.0 and Functions runtime 4.1055.300.26527. Both
HTTP routes indexed. Web/script host lifecycles were healthy, but storage health
was unhealthy because `AzureWebJobsStorage` was deliberately omitted. No source,
extension-bundle or feature-flag changes were needed for this temporary-copy
check. It proves package loading, not live storage or managed-host activation.
The subsequent linked Flex migration deployed a corrected ZIP with explicit
0755/0644 directory/file permissions. Two API routes indexed and direct-host
rejection passed. The permission defect explains the first linked ZIP host
validation error; it does not prove the cause of the earlier managed failures.
See [migration evidence](AZURE_FUNCTIONS_MIGRATION.md) for current deployment
state and owner-confirmed authenticated-save evidence.

The linked frontend also deployed successfully. Link/auth readback and direct
anonymous/forged-principal rejection passed; the build checks validate omission
of server answer material from browser assets. These are separate from live
learner-data behavior.

The owner separately completed lesson 1.1.1, submitted its quiz and reloaded
on 2026-12-10, confirming: “Oui, la progression et le score sont conservés”.
This confirms the authenticated Azure API save/reload journey for that learner.
It does not turn the blocked direct Cloud-to-Cosmos test into a passing check.
Cross-device resume, real two-learner isolation and negative Entra identities
remain untested; mock isolation checks cover only their controlled scenarios.
Live failure/concurrency behavior and actual consumption can be checked
separately as needed.

## Sources

- [Static Web Apps managed Functions](https://learn.microsoft.com/en-us/azure/static-web-apps/apis-functions):
  integrated `/api`, managed-identity and Key Vault limitations, and no separate
  external managed-Functions endpoint.
- [Static Web Apps configuration](https://learn.microsoft.com/en-us/azure/static-web-apps/configuration#platform):
  the supported-runtime table includes `node:22`; checked live on 2026-12-10.
- [Static Web Apps user information](https://learn.microsoft.com/en-us/azure/static-web-apps/user-information):
  the site-specific user ID, edge-supplied principal, and user lifecycle behavior.
- [Static Web Apps application settings](https://learn.microsoft.com/en-us/azure/static-web-apps/application-settings)
  and [quotas](https://learn.microsoft.com/en-us/azure/static-web-apps/quotas).
- [Cosmos DB serverless](https://learn.microsoft.com/en-us/azure/cosmos-db/serverless)
  and [periodic backup](https://learn.microsoft.com/en-us/azure/cosmos-db/periodic-backup-restore-introduction).
- [Azure Retail Prices API](https://learn.microsoft.com/en-us/rest/api/cost-management/retail-prices/azure-retail-prices):
  the verified serverless RU meter is `Azure Cosmos DB serverless` / `RUs` /
  `1M RUs`, filtered to East US 2; storage uses the `Data Stored` meter.
