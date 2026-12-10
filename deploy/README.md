# Private Azure course bundle

Current production URL: **https://white-beach-07a250e0f.3.azurestaticapps.net/prototype/**.
Deployed on 2026-12-10 with 14 lessons, 28 figures, and 76 practice questions.
The first assigned learner is `helpme@jridi.org`. The course's fourteen lessons
remain in editorial review despite being available on the production host.

The production artifact serves the course at `/prototype/` and its data at
`/content/`. Azure Static Web Apps authenticates requests before serving those
files. The new progress release packages a managed Node.js 22 API for Cosmos
DB persistence and server grading. Both managed-Functions deployment attempts
failed with the same activation error. The root cause is unknown; the earlier
static course remains the last successful release, and authenticated
save/reload has not yet been verified. Production browser JSON omits answer
keys and rationales; feedback is returned by the API after submission.

## Build and validate

From the repository root, using the intended Microsoft Entra tenant UUID:

```sh
npm --prefix api ci --ignore-scripts --no-audit --no-fund
npm run test:api
npm run test:progress
python3 scripts/check_production_build.py
python3 scripts/build_production.py --tenant-id YOUR_TENANT_UUID
python3 scripts/build_api.py
```

The generated `dist/` contains the course interface, catalog, sanitized
lessons/quizzes, figures, Azure configuration, and small build metadata. It
excludes repository history, scripts, documentation, backend files, package
caches, and source-book files. Its `course-runtime` mode is `azure`.
`api-dist/` separately contains the managed Functions handlers, locked runtime
dependencies, and server grading manifest; it is not part of the static
content directory. The source preview remains unchanged. Deploy both generated
artifacts through the deployment helper, never the repository root.

`--output` accepts a dedicated directory under this repository, excluding source
and metadata directories. Rebuilding replaces only an empty directory or a
previous generated bundle whose file hashes still match its ownership record.
Modified or unrecognized files cause the build to stop rather than erase them.

## Required Azure and Entra configuration

- Azure Static Web Apps **Standard**, which supports custom authentication.
- A single-tenant Microsoft Entra application, with the site's exact callback
  URL registered as `https://SITE_HOST/.auth/login/aad/callback`.
- A user-assigned managed identity attached only to this static web app, and a
  federated identity credential on the Entra application trusting that identity.
- Application setting `AZURE_CLIENT_ID`: the Entra application's client ID.
- Application setting `OVERRIDE_USE_MI_FIC_ASSERTION_CLIENTID`: the managed
  identity's client ID, not the application client ID or identity object ID.
- Backend settings `COSMOS_ENDPOINT`, `COSMOS_KEY`, `COSMOS_DATABASE`,
  `COSMOS_CONTAINER`, `COURSE_TENANT_ID`, `COURSE_SITE_ID`, and `COURSE_ORIGIN`;
  see [the API configuration](../api/README.md). The Cosmos key belongs only in
  backend application settings, never in the frontend or deployment metadata.
- Entra assignment/role policies matching the authorized organization learners.
  The tenant-specific issuer alone does not distinguish member from guest users.

The generated configuration has no anonymous content route, uses the exact
tenant issuer, disables GitHub/Twitter sign-in, and redirects unauthenticated
content requests to Entra. No navigation fallback bypasses route authorization.
The root route redirects authenticated readers to `/prototype/`.

Use the deployment token only through the supported deployment tool's private
environment input. Never add it, an Azure token, or an application secret to
this repository or the artifact. The managed-identity configuration above does
not require an Entra application client secret. The managed Functions backend
has no managed-identity/Key Vault-reference support, so its Cosmos credential
is a separate account key held only in backend settings.

## Current resources and subsequent releases

Non-secret deployment identifiers are recorded in [production.json](production.json).
The `VS Enter MCT` subscription contains resource group `rg-iaisc2web-prod`,
Static Web App `iaisc2web-prod` (Standard), and the dedicated managed identity
`id-iaisc2web-prod`. The app and identity are in **East US 2**. Azure refused a
new Static Web App in West Europe with `RequestDisallowedByAzure`; the group's
West Europe metadata location does not change the app's hosting region.

The verified public retail base price is **USD 9/month**, excluding taxes and
usage beyond the included 100 GB bandwidth (USD 0.20/GB). This is a retail
estimate, not verification of the account's remaining MCT credit. The new
progress release uses managed Functions inside the existing Static Web Apps
plan and Cosmos account `cosmos-iaisc2web-prod` (serverless, East US 2), database
`course`, container `learnerProgress`, partition `/learnerKey`. No separate
Functions hosting plan or Front Door add-on was selected. Cosmos retail rates
are USD 0.25 per million RU plus USD 0.25 per GB-month; see [cost assumptions and
retention](../docs/PROGRESS_STORAGE.md). The Static Web App incurs charges while
the Standard resource exists.

The Entra application uses `AzureADMyOrg`. Its enterprise application requires
assignment, and the initial assigned account was verified as a tenant `Member`.
To add learners, open **Microsoft Entra → Enterprise applications → IAISC2WEB
Course Production → Users and groups**, and assign the **Course Learner** role
only to intended member accounts. Keep assignment required; do not broaden the
application to other tenants or add guest accounts without an explicit decision.
The managed identity is trusted through a federated credential and attached only
to this course app. No client secret was created.

After content edits, validate and build before uploading:

```sh
python3 scripts/report_progress.py
npm test
npm run test:api
npm run test:progress
python3 scripts/check_production_build.py
python3 scripts/build_production.py --tenant-id 951ccdc4-80f8-4326-886e-678171aa9cf6
python3 scripts/build_api.py
python3 scripts/deploy_azure.py \
  --subscription-id 5f3e6f83-9c48-4f06-bf21-f3f1d18a1908 \
  --resource-group rg-iaisc2web-prod --site-name iaisc2web-prod \
  --tenant-id 951ccdc4-80f8-4326-886e-678171aa9cf6
python3 scripts/check_production_access.py \
  --url https://white-beach-07a250e0f.3.azurestaticapps.net \
  --tenant-id 951ccdc4-80f8-4326-886e-678171aa9cf6 \
  --client-id 6b508a37-ad53-43e3-877e-63868b9cb529
```

The upload command changes production. It uses Microsoft's Linux x64 deployment
client, pinned to a verified release and SHA-256 from the official release
manifest. It downloads into a writable cache, preserves TLS verification, and
passes the deployment token only in the child process environment. The token is
neither written to a file nor printed. Azure CLI authentication is required;
`--az` can select an existing CLI or the Cloud wrapper. No GitHub workflow is
configured yet; committing files does not automatically deploy them.

The course release passed all 246 course routes, all 76 questions, and live
anonymous protection of page/JSON/SVG paths. The new persistence implementation
passed 26 API tests using an injected repository, the mock progress-UI suite
including account isolation, and eleven production-build checks.
The sign-in redirect targets the intended tenant and application, including the
platform's initial nonce-cookie redirect. The owner confirmed successful interactive sign-in and course display on
2026-12-10. Negative tests with unassigned/external identities remain unperformed;
they are not established by the anonymous redirect test.

Progress deployment `7d7438e3-bff4-4108-9eeb-9c84ee9d0cd2` failed after
199 seconds with “Failed to deploy Azure Functions”; Azure build status is
`Failed`. The bounded retry `76d99d49-120b-4d5e-9382-064f39a5489b` failed
after 76.778 seconds with the same error. No further unchanged retries are
being made. The root cause is unknown; the earlier static course remains the
last successful release.
A direct live Cosmos integration check was blocked by the Cloud proxy with
`CONNECT 403`; it did not establish persistence success or failure from Azure.
Authenticated real-user completion/quiz save, reload, and cross-device checks
remain pending. Record the deployment outcome and these checks before claiming
verified cloud progress.

Further runtime diagnosis loaded a temporary copy of the API using official,
checksum-verified Node.js 22.24.0 and Core Tools 4.17.0 (Functions runtime
4.1055.300.26527). Both HTTP routes indexed, and web/script lifecycles were
healthy. Storage health was unhealthy because `AzureWebJobsStorage` was omitted;
this is not a Cosmos test or an Azure activation result. Obtain managed-host
diagnostics or evaluate separately hosted linked Consumption Functions as a
future choice; no such resource has been created. See
[the diagnostic record](../docs/AZURE_DEPLOYMENT_DIAGNOSTICS.md)
for the failure evidence and unresolved limits.

## Release checks

Offline checks establish the artifact's contents and configuration; they do not
prove Azure has applied them. After deployment, verify that anonymous requests
to the root, `/prototype/`, catalog, lesson JSON, and SVG assets require login.
Verify Entra redirects use the intended tenant and application. Then test a real
authorized learner, an unassigned user, and an external-tenant user before
claiming the complete access policy works. Recheck direct asset URLs as well as
the course page. A deployed URL is separate from editorial publication status.

Sources checked on 2026-12-10:

- [Azure Static Web Apps custom authentication](https://learn.microsoft.com/en-us/azure/static-web-apps/authentication-custom)
- [Azure Static Web Apps configuration](https://learn.microsoft.com/en-us/azure/static-web-apps/configuration)
- [SWA CLI deployment](https://azure.github.io/static-web-apps-cli/docs/cli/swa-deploy/)
- [Managed identity federation](https://learn.microsoft.com/en-us/entra/workload-id/workload-identity-federation-config-app-trust-managed-identity)
- [Azure retail pricing API](https://learn.microsoft.com/en-us/rest/api/cost-management/retail-prices/azure-retail-prices)
- [Static Web Apps pricing](https://azure.microsoft.com/en-us/pricing/details/app-service/static/)
