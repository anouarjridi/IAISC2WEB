# Managed API deployment diagnostics

Updated: **2026-12-10**. This is local support context, not a support request
posted externally. **The root cause is unknown.** The earlier static course
remains deployed; the new progress API and live persistence are unverified.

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
Successful managed-host activation, authenticated completion/quiz saves, reload
and cross-device persistence, and real two-learner data isolation remain to be
verified. The owner's earlier confirmed login/course display tested the static
course, not this new progress implementation.

## Next technical step

Obtain Azure managed-host activation diagnostics for both deployment IDs, or
evaluate a separately hosted linked Consumption Functions backend as a future
hosting choice. No such backend has been provisioned; it would need its own
identity, endpoint protection, deployment and cost evaluation. A local host
pass does not justify attributing the failure to Azure itself. The previous
static course remains the last successful production release.

## Uncorroborated similar reports

[Community issue 1826](https://github.com/Azure/static-web-apps/issues/1826) and
[community issue 1827](https://github.com/Azure/static-web-apps/issues/1827)
describe potentially similar managed-host deployment/activation symptoms.
They are investigation leads only. No common cause, platform-wide outage, or
applicability to this site has been established. They do not replace this
deployment's logs or an Azure support diagnosis.
