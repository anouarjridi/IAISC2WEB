# Linked Functions migration

Updated: **2026-12-10**. The linked Flex Consumption API is deployed and both
HTTP routes are indexed. Exclusive Easy Auth protection and three direct-host
rejection probes passed after deployment. Backend settings were copied and
verified in memory. The linked frontend release succeeded. On 2026-12-10,
`helpme@jridi.org` confirmed lesson 1.1.1 completion and its quiz score persisted
after reload. Real cross-device and second-learner isolation checks remain
unperformed.

The prior managed-host failures remain historical in
[the diagnostic record](AZURE_DEPLOYMENT_DIAGNOSTICS.md). A real packaging
permission defect was fixed during the linked migration; a common cause for
the earlier managed failures has not been established.

## Selected replacement

Use a **Flex Consumption** Function App with **Node.js 22**, **512 MB** instances,
and **no always-ready instances**, in East US 2. Link it to the existing
`iaisc2web-prod` Standard site. The learner continues using the same course URL
and same-origin `/api` routes; no Entra provider, tenant, or assignment policy
change is intended. Retain the same `COURSE_SITE_ID`, `COURSE_TENANT_ID`, and
`COURSE_ORIGIN` so deriving learner ownership does not change.

| Resource | Name/configuration | Verified resource state |
| --- | --- | --- |
| Static Web App | `iaisc2web-prod`, Standard | Existing |
| Cosmos account/database/container | `cosmos-iaisc2web-prod` / `course` / `learnerProgress` | Existing |
| Functions storage | `stiaisc2webapi5f3e`, Standard LRS | Created |
| Log Analytics | `log-iaisc2web-prod`, 30-day retention, 0.05 GB/day ingestion cap | Created |
| Function App | `func-iaisc2web-prod`, Flex Consumption, Node.js 22, 512 MB, maximum 40 instances | Corrected API deployed; two routes indexed; direct-host probes return 401 |
| Application Insights | `func-iaisc2web-prod`, attached to the named workspace | Created |

Readback confirmed `alwaysReady: []`. The generated FC plan is
`ASP-rgiaisc2webprod-b4fa`, and the direct host is
`func-iaisc2web-prod.azurewebsites.net`. Its deployment package container is
`app-package-funciaisc2webprod-8578504` in the named storage account. These
resource observations were supplemented by Easy Auth readback and direct-host
rejection tests before and after the corrected API deployment.

## Migration evidence

- The linked Easy Auth v2 configuration was hardened to require the exclusive
  Static Web Apps provider. Three direct-host attack probes, including a forged
  principal, returned 401 **before application deployment**.
- ZIP deployment `ecf5f069-38ba-4870-953e-eb101e52cd13` was accepted with
  deployment status 4 and CLI exit 0. Trigger synchronization nevertheless
  returned 503, and the host was not operational. Acceptance is not a successful
  end-to-end deployment check.
- Logs reported **“Zip permission validation failed”**. The generated API
  artifact had files at mode 0600 and directories at 0700; the ZIP recorded
  files as 100600 without explicit directory entries. The builder now normalizes
  generated directories to 0755 and files to 0644, validates other-user read and
  traversal access, and creates explicit Unix directory/file entries in ZIPs.
  All **25 production checks** passed, including umask-077 regression, source
  permission preservation, invalid-mode rejection, ZIP structure/modes, ARM
  settings readback, and rejection of managed uploads over a linked backend.
  These findings do not prove the cause of the earlier managed failures.
- Corrected ZIP deployment `a32f1848-d76e-483d-87d0-b14fbde16ea9` completed
  with CLI exit 0. Azure now lists `progress` and `progress/{*path}`. All three
  direct-host probes returned 401 again after deployment. Easy Auth readback
  confirms the exclusive SWA provider, other providers disabled, Return401,
  HTTPS and no excluded paths. The intervening 503 probes were not counted as
  security passes.
- After current link/auth/probe checks passed, the seven Cosmos/COURSE settings
  were transferred to the Function App in memory and matched on readback. The
  original course site ID and origin were preserved. Secrets were not printed
  or written to files. This is configuration evidence, not a live database save.

The linked Function App has a direct hostname, unlike the previous managed API.
Its direct endpoint must therefore be protected before course code or Cosmos
credentials are installed. Create the empty Function App, link it through
Static Web Apps, read back its Easy Auth configuration, and verify that the
`AzureStaticWebApps` provider requires authentication. Test direct requests both
without a principal and with a forged `x-ms-client-principal`; they must be
rejected with 401/403. A bare 404 from an empty host is not proof of protection.

Only after these checks may the code and backend configuration be installed.
The Cosmos key belongs in backend Function App settings, never browser content,
Git, output logs, or deployment metadata. The existing managed identity used
for Entra login federation is separate from Cosmos access. Unlike managed
Functions, a standalone Function App can support managed identity; changing
database credential strategy is a separate implementation choice, not a
property established by this migration.

After matching all seven copied values against the Function App, the legacy
`COSMOS_*` and `COURSE_*` settings were removed from Static Web Apps. Readback
confirmed that only its two Entra federation settings remain. The Cosmos key
is now configured only in Function App backend settings; no secret values were
printed or written to files.

Linked frontend release `1823a33d-8cbc-4e33-aebd-ef4d2f1ff94f` then succeeded
in 15.7 seconds. ARM reported Ready at 12:26:10 UTC. The existing Succeeded
backend mapping remained intact. SWA page/JSON/SVG and forged API requests
redirected to the correct Entra tenant/application, while disabled providers
returned 404. Direct backend probes returned 401 again at 12:26:29 UTC after
backend configuration. The owner subsequently marked lesson 1.1.1 complete,
submitted its quiz, reloaded, and confirmed: “Oui, la progression et le score
sont conservés”. This confirms that learner's authenticated save/reload journey;
cross-device and second-real-learner checks remain unperformed.

## Reference CLI sequence

These reference commands reproduce the selected configuration; inspect current
resources before using them.
Azure CLI 2.94.1 help was checked for the Flex, workspace, quota, and backend-link
options. Inspect existing resources before re-running creation commands.
Use the approved subscription and an authenticated CLI; no login tokens or
secret values belong in this document.

```sh
az storage account create \
  --resource-group rg-iaisc2web-prod --name stiaisc2webapi5f3e \
  --location eastus2 --sku Standard_LRS --kind StorageV2 \
  --https-only true --min-tls-version TLS1_2 \
  --allow-blob-public-access false --output none

az monitor log-analytics workspace create \
  --resource-group rg-iaisc2web-prod --workspace-name log-iaisc2web-prod \
  --location eastus2 --sku PerGB2018 --retention-time 30 --output none

az monitor log-analytics workspace update \
  --resource-group rg-iaisc2web-prod --workspace-name log-iaisc2web-prod \
  --quota 0.05 --output none

az functionapp create \
  --resource-group rg-iaisc2web-prod --name func-iaisc2web-prod \
  --storage-account stiaisc2webapi5f3e --flexconsumption-location eastus2 \
  --runtime node --runtime-version 22 --functions-version 4 \
  --instance-memory 512 --maximum-instance-count 40 \
  --workspace log-iaisc2web-prod --output none

az staticwebapp backends link \
  --resource-group rg-iaisc2web-prod --name iaisc2web-prod \
  --backend-resource-id /subscriptions/5f3e6f83-9c48-4f06-bf21-f3f1d18a1908/resourceGroups/rg-iaisc2web-prod/providers/Microsoft.Web/sites/func-iaisc2web-prod \
  --backend-region eastus2 --output none
```

No `--always-ready-instances` value is requested. Read the resulting scale
configuration back and confirm that no always-ready instances were allocated;
do not infer the effective configuration solely from an omitted argument.
Record maximum-instance configuration as well as the selected memory size.

Next, read back Easy Auth and run the direct-host rejection check:

```sh
az rest --method GET \
  --url 'https://management.azure.com/subscriptions/5f3e6f83-9c48-4f06-bf21-f3f1d18a1908/resourceGroups/rg-iaisc2web-prod/providers/Microsoft.Web/staticSites/iaisc2web-prod/linkedBackends?api-version=2025-03-01' \
  --query 'value[].{backend:properties.backendResourceId,status:properties.provisioningState}'

az webapp auth show \
  --resource-group rg-iaisc2web-prod --name func-iaisc2web-prod \
  --query '{enabled:platform.enabled,required:globalValidation.requireAuthentication,action:globalValidation.unauthenticatedClientAction,swaEnabled:identityProviders.azureStaticWebApps.enabled,swaBinding:identityProviders.azureStaticWebApps.registration.clientId}'

python3 scripts/check_linked_backend_access.py \
  --function-url https://func-iaisc2web-prod.azurewebsites.net \
  --course-origin https://white-beach-07a250e0f.3.azurestaticapps.net
```

The provider binding must identify the existing Static Web Apps hostname, with
authentication enabled and required. The helper requires rejection without
redirects and writes a success report only when its probes pass. Inspect
excluded paths and other enabled providers as part of configuration validation;
the summarized CLI query alone is not the complete release gate.

Use the modern ARM `linkedBackends` collection for link readback. During this
migration it showed the successful Function App mapping while legacy
`az staticwebapp functions show` / `userProvidedFunctionApps` inspection was
empty. An empty legacy collection alone does not justify deleting or recreating
the link. The deployment helper now requires the modern mapping to identify
the intended Function App and have `provisioningState: Succeeded`.

Build and upload a new portable API archive, using an unused ZIP path:

```sh
python3 scripts/build_api.py --zip /tmp/iaisc2-api-portable-release.zip
az functionapp deployment source config-zip \
  --subscription 5f3e6f83-9c48-4f06-bf21-f3f1d18a1908 \
  --resource-group rg-iaisc2web-prod --name func-iaisc2web-prod \
  --src /tmp/iaisc2-api-portable-release.zip \
  --build-remote false --timeout 600 --output none
```

Then use `scripts/deploy_azure.py --backend linked` with the exact Function App
resource ID and normal course subscription/tenant/group/site arguments. This
uploads only the frontend and validates the existing link, backend auth and
settings. The managed upload mode is now rejected when a linked backend exists.
See [the deployment guide](../deploy/README.md) for the full release command.
After each API deployment, repeat the direct-host probes and inspect trigger
indexing before claiming activation. The owner has confirmed a real authenticated save/reload; repeat an appropriate
learner check after subsequent releases.

## Cost guidance

Checked East US 2 public retail rates are in **USD before tax**. Credits,
subscription-wide grants, eligibility, and consumption affect the actual bill;
the remaining MCT credit is unknown.

| Component | Checked rate / basis |
| --- | --- |
| Existing Static Web Apps Standard | Approximately $9/month; 100 GB included bandwidth, then $0.20/GB |
| Flex on-demand execution | $0.000026 per GB-second of billable execution |
| Flex requests | $0.40 per million billable executions |
| Functions storage, Hot LRS | $0.0184 per GB-month, plus transactions and applicable transfer |
| Cosmos serverless | $0.25 per million RU, plus $0.25 per GB-month |
| Log Analytics Analytics Logs | $2.76 per billable GB ingested at the checked paid tier |

Flex's execution and compute grants are shared at subscription scope and depend
on the applicable offer. Do not promise that this app will be free because its
individual usage is small. No always-ready instances are planned; adding them
would introduce different ongoing charges.

For illustration, **50,000 billable GB-seconds plus 100,000 billable executions
cost $1.34** at those Flex rates, before storage, telemetry, database, transfer,
tax, or other charges. This is a consumption example, not a monthly forecast.
Concurrency, cold starts, execution duration, and traffic determine actual use.
For Cosmos, one GB stored plus one million RU is approximately **$0.50/month**
for those two meters; one RU is not one HTTP request.

The Log Analytics retail feed includes a zero-priced starting ingestion tier
and a paid tier starting at five GB. Any applicable allowance is not a promise
that this subscription's telemetry is free. The workspace's 0.05 GB/day cap is
an ingestion control, **not a hard spending cap**: enforcement can lag, charges
from other meters continue, and logs can be missing once ingestion stops.
At a nominal 0.05 GB/day for thirty days, 1.5 GB would cost $4.14 at the paid
rate before any allowance; this arithmetic is not an upper spending limit.
Thirty-day retention must be assessed against the selected table plan and
included-retention rules before projecting extra retention charges.

## Verification gates

Before describing the migration as working, record actual resource creation,
runtime/scale settings, backend linking, Easy Auth enforcement, rejected direct
and forged-principal requests, successful deployment, and host startup. Then
verify an assigned learner's explicit completion and quiz save through the SWA
URL, reload persistence, cross-device resume, and another learner's isolation.
Local/mocked tests and an empty protected Function App do not establish these
end-to-end behaviors.

Sources: [Flex Consumption](https://learn.microsoft.com/en-us/azure/azure-functions/flex-consumption-plan),
[linking Functions](https://learn.microsoft.com/en-us/azure/static-web-apps/functions-bring-your-own),
[Functions pricing](https://azure.microsoft.com/en-us/pricing/details/functions/),
[Azure Monitor daily caps](https://learn.microsoft.com/en-us/azure/azure-monitor/logs/daily-cap),
and [Azure Retail Prices API](https://learn.microsoft.com/en-us/rest/api/cost-management/retail-prices/azure-retail-prices).
