# Private Azure course deployment

Production course: **https://white-beach-07a250e0f.3.azurestaticapps.net/prototype/**.
Fourteen lessons, 28 figures and 76 practice questions are available; all
fourteen lessons remain in editorial review despite being hosted in production.

The linked progress release is deployed. Corrected API ZIP
`a32f1848-d76e-483d-87d0-b14fbde16ea9` indexed both HTTP routes. Frontend
release `1823a33d-8cbc-4e33-aebd-ef4d2f1ff94f` succeeded and ARM reports Ready.
On 2026-12-10, `helpme@jridi.org` confirmed lesson 1.1.1 completion and its quiz
score remained saved after reload. Cross-device and second-real-learner isolation
checks remain unperformed.

## Resources and access boundary

The existing `iaisc2web-prod` Static Web App (Standard) proxies `/api` to
`func-iaisc2web-prod`, a Node.js 22 Flex Consumption app in East US 2. It uses
512 MB instances, a maximum of forty instances and no always-ready instances.
Cosmos account `cosmos-iaisc2web-prod` stores `course/learnerProgress` records
partitioned by `/learnerKey`. Functions storage is `stiaisc2webapi5f3e`.
Application Insights uses `log-iaisc2web-prod` with thirty-day retention and a
0.05 GB/day ingestion cap, which is not a hard spending cap.

Non-secret identifiers are in [production.json](production.json). Resource group
`rg-iaisc2web-prod` has West Europe metadata location; the applications and
storage are in East US 2. The earlier regional refusal and managed-host failures
are preserved in the project history and diagnostic record.

Course login remains single-tenant Entra with assignment required. The initial
learner is `helpme@jridi.org`. To add authorized organization members, use
**Microsoft Entra → Enterprise applications → IAISC2WEB Course Production →
Users and groups** and assign **Course Learner**. Do not silently include guests
or broaden the tenant policy. Unassigned/external-identity denial tests remain
unperformed.

Backend Easy Auth v2 requires the exclusive AzureStaticWebApps provider bound
to the course hostname, with HTTPS, Return401, no excluded paths and other
providers disabled. Three direct-host anonymous/forged-principal probes returned
401 after deployment and again after backend configuration. The backend must
remain protected even when a caller bypasses the course URL.

The Cosmos key belongs only in backend settings; it is never part of a static
bundle, Git, reports or logs. Seven Cosmos/COURSE settings were transferred and
verified in memory. Matching legacy Cosmos/COURSE settings were then removed
from Static Web Apps, leaving only its two Entra federation settings. The
Cosmos key is now configured only in Function App backend settings. The original
course site ID and origin are preserved.
Entra federation still uses the existing user-assigned managed identity without
an Entra client secret. See [API configuration](../api/README.md).

## Build and validate

From the repository root:

```sh
python3 scripts/report_progress.py
npm ci --ignore-scripts --no-audit --no-fund
npm --prefix api ci --ignore-scripts --no-audit --no-fund
npm test
npm run test:api
npm run test:progress
python3 scripts/check_production_build.py
python3 scripts/build_production.py --tenant-id 951ccdc4-80f8-4326-886e-678171aa9cf6
python3 scripts/build_api.py --zip /tmp/iaisc2-api-next-release.zip
```

Choose a new, unused ZIP path. The API builder normalizes generated directories
to 0755 and files to 0644, validates read/traversal access and includes explicit
ZIP directory entries. It preserves source permissions. Restrictive generated
modes caused the first linked package to fail host permission validation even
though its upload was accepted.

`dist/` contains only the frontend, sanitized lesson/quiz JSON, figures and
configuration. Browser JSON omits answer keys and rationales; `course-runtime`
is `azure`. `api-dist/` contains the separate backend, locked dependencies and
server grading manifest. The source preview remains memory-only. Do not deploy
the repository root or expose `api-dist/` as static content.

## Release the linked backend and frontend

These commands change production. Keep the existing backend link and Easy Auth
protection. Read back the modern ARM `linkedBackends` mapping and validate
backend access before uploading; legacy `functions show` can be empty despite
an existing valid link. See [migration commands](../docs/AZURE_FUNCTIONS_MIGRATION.md).

```sh
az functionapp deployment source config-zip \
  --subscription 5f3e6f83-9c48-4f06-bf21-f3f1d18a1908 \
  --resource-group rg-iaisc2web-prod --name func-iaisc2web-prod \
  --src /tmp/iaisc2-api-next-release.zip \
  --build-remote false --timeout 600 --output none

python3 scripts/check_linked_backend_access.py \
  --function-url https://func-iaisc2web-prod.azurewebsites.net \
  --course-origin https://white-beach-07a250e0f.3.azurestaticapps.net

python3 scripts/deploy_azure.py \
  --subscription-id 5f3e6f83-9c48-4f06-bf21-f3f1d18a1908 \
  --resource-group rg-iaisc2web-prod --site-name iaisc2web-prod \
  --tenant-id 951ccdc4-80f8-4326-886e-678171aa9cf6 \
  --backend linked \
  --function-resource-id /subscriptions/5f3e6f83-9c48-4f06-bf21-f3f1d18a1908/resourceGroups/rg-iaisc2web-prod/providers/Microsoft.Web/sites/func-iaisc2web-prod

python3 scripts/check_production_access.py \
  --url https://white-beach-07a250e0f.3.azurestaticapps.net \
  --tenant-id 951ccdc4-80f8-4326-886e-678171aa9cf6 \
  --client-id 6b508a37-ad53-43e3-877e-63868b9cb529
```

The linked frontend upload validates the exact Function App mapping, Easy Auth
and backend settings and uploads only the static artifact. Managed mode is
rejected when a linked backend exists. The helper uses Microsoft's checksummed
deployment client and supplies its deployment token only through the child
process environment. Credentials must not be printed or persisted to files.
No GitHub workflow is configured; a commit/push does not deploy automatically.

## Evidence and remaining checks

The current production suite passed **26 checks**. API tests passed 29 cases
using an injected repository; the progress UI passed against a mock service,
including account isolation and independent quiz versions. Course checks derive
their scope from the catalog; the module 1.3 release contains 247 routes and 104 questions.
These local results do not prove live Cosmos persistence.

After the linked release, anonymous page/JSON/SVG and forged API requests through
SWA redirected to the intended Entra login; disabled providers returned 404.
Direct backend attack probes returned 401. The exact tenant/client redirect and
backend link were verified. The assigned owner then confirmed completion and
quiz-score persistence after reload on 2026-12-10. Cross-device state, real
two-learner isolation and negative Entra identity cases remain separate checks.

The advanced assessment release `2026-12-10.2` is deployed with all sixteen
quizzes at version 2 and reading versions unchanged. New signed-in verification
of retained reading, previous attempt history and a saved version 2 result is
pending; the earlier owner confirmation does not establish that new check.

Module 1.3 adds five reading units and six assessments at version 1 in content
release `2026-12-10.3`. Existing reading and assessment versions remain unchanged.
Its actual deployment and validation results are recorded in `production.json`
and `../PROJECT_STATUS.md`.

Pricing and grant assumptions are in [the migration guide](../docs/AZURE_FUNCTIONS_MIGRATION.md)
and [storage guide](../docs/PROGRESS_STORAGE.md). Flex execution, storage and
telemetry are additional meters; the roughly USD 9/month Static Web Apps base
and example USD 0.50/month Cosmos subtotal are not a complete bill. MCT credit
coverage and remaining credit are not verified.
