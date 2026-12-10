# Learner progress API

This Node.js 22 API runs in **Flex Consumption Functions linked to Azure Static
Web Apps**. The production `/api/*` route requires authentication, and the
Function App's direct hostname is protected by Easy Auth v2 with the exclusive
AzureStaticWebApps provider bound to the course hostname. Direct anonymous and
forged-principal probes must return 401/403 before code or credentials are
installed. The edge-supplied principal is trusted only within that verified
integration; do not expose these handlers as an unrestricted standalone server.

The linked deployment indexes both HTTP routes and passed the direct-host
probes. On 2026-12-10, the owner confirmed lesson 1.1.1 completion and its quiz
score persisted after reload. Real cross-device and second-learner isolation
checks remain unperformed; see [the migration record](../docs/AZURE_FUNCTIONS_MIGRATION.md).

## Runtime configuration

Required backend Function App application settings:

- `COSMOS_ENDPOINT`, `COSMOS_KEY`, `COSMOS_DATABASE`, `COSMOS_CONTAINER`.
- `COURSE_TENANT_ID`: the single tenant configured by Static Web Apps.
- `COURSE_SITE_ID`: the stable full ARM identifier of this Static Web App.
- `COURSE_ORIGIN`: its exact HTTPS origin, without a trailing slash.

The current migration retains account-key access, with the Cosmos key held
only in backend Azure application settings. The linked Function App supports
managed identity, but a database RBAC migration has not been implemented. The
Cosmos key is never part of a frontend bundle, manifest, log, response or
repository file. The database and container are
provisioned separately; the API does not create metadata using the account key.
The container partition key is `/learnerKey`.

The server validates `aad`, the authenticated role and the platform user ID,
then derives a partition key from the configured tenant/site and that ID. A
separate opaque `user.id` is returned for frontend account-change detection.
Neither key uses the email address. Display names are read from the principal
only when responding; names and email addresses are not persisted.

The Static Web Apps user ID is app-specific. Deleting and re-adding a user to
Static Web Apps may change that ID and will not automatically migrate progress.

## API contract

All mutation requests require `Origin: COURSE_ORIGIN`,
`Content-Type: application/json`, and `X-Course-Request: 1`. If present,
`Sec-Fetch-Site` must be `same-origin`. The body limit is 8 KiB, enforced while
reading the request stream. Unknown body fields are rejected, including caller
identifiers, timestamps and scores.

| Request | Body / query | Response |
| --- | --- | --- |
| `GET /api/progress` | None | Complete progress snapshot |
| `PUT /api/progress/lessons/{topicId}` | `{version, completed}` | Complete updated snapshot |
| `PUT /api/progress/resume` | `{topicId, version}` | Complete updated snapshot |
| `POST /api/progress/attempts` | `{attemptId, quizId, version, answers}` | Saved server score, answers and feedback |
| `GET /api/progress/attempts` | Optional `quizId`; `limit` 1–50, default 20 | `{attempts, hasMore, nextCursor: null}` |

Quiz identifiers are `lesson:1.1.1` or `module:1.1`. Answers are zero-based
option indices. `attemptId` is a UUID generated once for a submission and reused
when retrying after uncertain network delivery. Reusing the same UUID with the
same quiz/version/answers returns the original saved response; different data
under that UUID returns 409. A deliberate new practice attempt gets a new UUID.

Snapshots contain `user: {id, displayName}`, `courseVersion`, monotonic
`revision`, `updatedAt`, `lessons`, `resume`, `quizzes`, `recentAttempts` and
`persisted: true`. Completion records include their content version and server
timestamp. Quiz summaries contain the current version's attempt count, latest
score and best score. Practice scores do not establish an official pass mark.

The recent-history endpoint is intentionally bounded; it does not paginate past
the latest 50 matching attempts. All attempts remain stored, and latest/best
summaries include the entire history for their assessment version. There is no
automatic TTL, bulk reset or deletion endpoint in this release.

Errors use `{error: {code, message}}`. Status codes are 400 for malformed fields,
401 for a missing platform identity, 403 for rejected origin/CSRF guards, 404 for
unavailable content/routes, 409 for stale versions or conflicting attempt IDs,
413 for oversized requests, 415 for an unsupported content type, and 503 when
storage cannot safely complete the operation. Internal Cosmos diagnostics and
credentials are never returned.

## Storage and concurrency

Each learner partition contains a `progress` document and immutable
`attempt:<UUID>` documents. The progress document retains completion and quiz
summary records **by content/assessment version**. A new version does not erase
the previous version, and an old completion is not silently promoted to the
current version. Lesson completion is explicit; opening a page only updates the
resume position.

Writes use ETag-conditional replacements with bounded conflict retries. A quiz
attempt is created in the same Cosmos transactional batch as its latest/best and
attempt-count update. A batch conflict rolls back both operations. Duplicate
requests cannot double-count a saved attempt. Failed storage operations return
an error rather than a saved-success response.

## Authoritative content and checks

From `api/`:

```sh
npm ci --ignore-scripts --no-audit --no-fund --cache /tmp/iaisc2-npm-cache
npm run manifest
npm test
```

`scripts/build_manifest.cjs` deterministically compiles the available, versioned
course questions into `content-manifest.json`. It validates source paths, IDs,
versions and answer data. The server manifest retains the correct answers and
explanations; the production frontend builder removes those fields from its
downloadable lesson and quiz JSON.

The 26 API tests cover identity isolation, same-name users, origin guards,
caller-field rejection, content versions, scoring, idempotency, concurrent
updates, history bounds, storage failures, stream limits and SDK conflict forms.
They use an injected repository and do not establish live persistence. The owner
separately confirmed completion and quiz-score persistence after reload on
2026-12-10. The direct Cloud-to-Cosmos integration check was blocked by the proxy
and remains unpassed; actual cross-device and second-real-learner checks remain
unperformed.

For integration checks, import `createService` from `src/service.cjs` and
`CosmosRepository` from `src/repository.cjs`. Use an isolated synthetic
`COURSE_SITE_ID` namespace and delete only the synthetic partitions created by
that check. Runtime code has no test-identity bypass or configurable anonymous
mode.

## Portable deployment artifact

From the repository root, build a package with explicit portable permissions:

```sh
python3 scripts/build_api.py --zip /tmp/iaisc2-api-portable.zip
```

The builder normalizes generated directories to 0755 and files to 0644,
validates read/traversal access, and records explicit ZIP directory entries.
It preserves source permissions and excludes deployment credentials. The
previous restrictive generated permissions caused the first linked ZIP to fail
host validation despite upload acceptance. The corrected ZIP deployment indexed
both routes; this does not prove that the earlier managed-host failures had the
same cause. Deploy the API separately from the frontend as described in the
migration record.
