# Managed API deployment diagnostics

Historical managed-API evidence, **2026-12-10**. This is local support context,
not a support request posted externally. **The managed-failure root cause remains
unproven.** A subsequent linked Flex migration fixed a real package-permission
defect and activated the API; see [current migration evidence](AZURE_FUNCTIONS_MIGRATION.md).
The owner subsequently confirmed completion and quiz-score persistence after
reload on 2026-12-10; cross-device and second-real-learner isolation remain
unverified.

## Observed Azure failure

- Site: `iaisc2web-prod`, Static Web Apps Standard, East US 2.
- First progress deployment: `7d7438e3-bff4-4108-9eeb-9c84ee9d0cd2`.
- The deployment failed after 199 seconds with **“Failed to deploy Azure
  Functions”**. Azure Resource Manager reports the production build as `Failed`.
- The queried function inventory was empty after the failed deployment.
- No matching failed operation appeared in the queried ARM activity window.
  That absence is not a Functions host log and does not rule out a service-side
  activation failure, configuration problem, or another cause.
- The bounded retry `76d99d49-120b-4d5e-9382-064f39a5489b`, using the same
  verified artifact, failed after **76.778 seconds** with the same error.
  No further unchanged retries are being made. Azure managed-host activation
  remains blocked, and the root cause is unknown.

The API uses the existing Static Web Apps managed Functions integration with
`apiRuntime: node:22`; no separately hosted Function App is involved. Cosmos
account `cosmos-iaisc2web-prod`, database `course`, and container
`learnerProgress` are created. Their existence does not establish that the
managed API can reach them. No credential values belong in this diagnostic file.

## Checks that passed, and their limits

| Check | Result | What it establishes |
| --- | --- | --- |
| API tests | 26 passed | Contract, identity isolation, grading, retry/concurrency and repository behavior using injected dependencies |
| Progress UI tests | Mock-service suite passed, including account isolation | Browser behavior against controlled responses, not live Cosmos persistence |
| Production build | 11 checks passed | Artifact contents, configuration and separation of server answer material from browser assets |
| Actual local Functions host | Worker initialized and two HTTP functions indexed | The packaged API loads and registers under the checked local runtime |

The local host check used official, checksum-verified **Node.js 22.24.0** and
**Azure Functions Core Tools 4.17.0**, reporting Functions runtime
**4.1055.300.26527**. It loaded a `/tmp` copy of the packaged API without adding
an extension bundle, feature flags, or source/artifact changes.

At `2026-12-10T11:32:34.438Z`, the host reported:

```text
Worker process started and initialized.
learnerProgress: [GET] /api/progress
learnerProgressOperations: [GET,PUT,POST] /api/progress/{*path}
```

Both `web_host.lifecycle` and `script_host.lifecycle` were `Healthy`.
The local `/admin/host/status` probe returned `Running` with runtime version
`4.1055.300.26527`.
Storage health was **Unhealthy**, with `Unable to create client for
AzureWebJobsStorage`, because that setting was deliberately omitted locally.
This check is not an all-components health pass, a Cosmos connection test, or
proof of activation in the Azure managed environment. Evidence is recorded in
`test-results/functions-host-checks.json`. The temporary host was stopped and
its diagnostic port confirmed closed. No Cosmos credentials or learner
operations were used during this check.

## Verification still missing

A direct Cosmos integration check from the Cloud development environment was
blocked by its proxy with `CONNECT 403`. It produced no successful live
persistence result and does not demonstrate failure from the Azure-hosted API.
The managed-host attempts remain failed. After the linked migration, the owner
confirmed completion and quiz-score persistence after reload on 2026-12-10.
That end-to-end confirmation does not make the direct Cloud-to-Cosmos test pass.
Cross-device and second-real-learner isolation checks remain unperformed.

## Subsequent migration

A linked Flex Consumption Function App was provisioned and protected. Its first
ZIP produced an explicit permission-validation error; fixing generated file and
directory modes allowed the corrected ZIP to deploy and both routes to index.
That demonstrates recovery of the linked host, not a proven common cause for
the managed failures recorded above. The migration document contains resource,
authentication, deployment and owner-confirmed live-save evidence.

## Uncorroborated similar reports

[Community issue 1826](https://github.com/Azure/static-web-apps/issues/1826) and
[community issue 1827](https://github.com/Azure/static-web-apps/issues/1827)
describe potentially similar managed-host deployment/activation symptoms.
They are investigation leads only. No common cause, platform-wide outage, or
applicability to this site has been established. They do not replace this
deployment's logs or an Azure support diagnosis.
