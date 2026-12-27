# Platform services, their fakes and retries

Read this before adding or changing a platform port method (`GitHub`, `Npm`, `Git`, `Site`, `Archiver`, `BuildScripts`), a fake of one, or how a platform failure is retried. The rest of release-kit's `AGENTS.md` does not need it.

## The services

- One `Context.Service` per platform in `src/shared/api/<service>.ts`, its live implementation as `make` and its layer as `static readonly layerNoDeps = Layer.effect(this, this.make)`, named for the platform services it still requires. `src/app/cli.ts` provides each `layerNoDeps` over `NodeServices.layer`, `FetchHttpClient.layer` and `UPLOAD_CLIENT` (`src/app/upload-client-layer.ts`) and annotates a failure with its fix on the workflow run (`withFailureAnnotation`).
- A test provides the service itself (`Effect.provideService(Runner, …)` or `Effect.provideServiceEffect(Runner, Runner.make)`), never the layer.
- The failures of a service sit in `src/shared/model/<service>-failures.ts` ("How a command fails" in `AGENTS.md`).
- `Site` packs a site and `Archiver` release files, each with `tar` through `bounded-command.ts`, and they stay two: a site's archive holds one folder's contents and is unpacked by release-kit, which refuses links, while release files are packed side by side with their links, attributes and signatures for a person to unpack. So only `Archiver` picks the system's `tar` (`/usr/bin/tar` first) and removes the variables that change what it does.
- `BuildScripts` runs a script of a workspace's manifest with `npm run`, without `GITHUB_TOKEN` and `GH_TOKEN` in its environment, since the script is the target's own code and has no use for them. It is stopped after 15 minutes; the build job's own limit of 20 covers all its steps and scripts and cancels the job without a fix.
- A helper an adapter calls, with no `Context.Service` of its own, sits beside it in `src/shared/api/`; `github-live.ts` assembles the `github-*.ts` helpers, so a new GitHub method goes into the helper that fits and is wired there.
- GitHub has two HTTP clients. `HttpClient` is `fetch`; `UploadClient` (`src/shared/api/upload-client.ts`) is Node's own HTTP client, since `fetch` sends a stream chunked, without its length. `UploadClient` follows no redirect, so an upload's token reaches no other host.
- A new port method gets its live implementation, its fake in `tests/helpers/` and, where it reads, a case in the contract (`tests/helpers/platform-contracts.ts`; GitHub's in `tests/helpers/github-read-contract.ts`).

## Retries

A platform that cannot answer now (a 5xx, a 429, a spent rate limit, a network error, no answer within 30 seconds) is retried inside the layer: five tries in all, with pauses of 2, 4, 8 and 16 seconds (`transient-retry.ts`), before it becomes the port's failure with a rerun fix. Any other refusal is the port's failure with its fix at once.

- HTTP reads, and GitHub's `PUT`, `PATCH` and `DELETE`, retry on the client (`HttpClient.retryTransient` with `retryOn: 'errors-only'`, honouring `Retry-After` and a rate limit's reset up to a minute). `withResponsesFailed` first fails a transient answer as a `StatusCodeError`, so answers and failures share one budget of five tries, and `answerOfStatusFailure` turns the last failure back into its answer for the reader.
- A GitHub create (`POST`) is sent once, since GitHub may have acted before its answer was lost; the step's probe finds it on the rerun.
- An upload is sent once too, without the 30 seconds: it fails once no byte has moved for 60 seconds, or once GitHub has not answered 5 minutes after the last one (`upload-body.ts`). The file is streamed and digested as it is sent, and an asset GitHub recorded otherwise than it was sent (state, size, or digest where GitHub gives one) is deleted before the upload fails.
- An asset counts as attached only in the state `uploaded` (`carriesAsset` of `github-records.ts`): an upload that broke off may leave its name behind as `starter`, which the step deletes and uploads again.
- A command line's `*Unavailable` is retried with `retryTransient(<failure class>)`. A command that has not ended in time, or that a signal ended, fails with a rerun fix rather than an install fix (`git-cli.ts`'s `spawnGit`, over `gitRunWithin` of `@microeinhundert/git`, for git; `runInTerminal` reads the handle's `exitStatus`, since Node fails its `exitCode` where a signal ended the process).

## Fakes and the world

- One in-memory world (`tests/helpers/fake-world.ts`) is shared by every service's fake; `world-services.ts`'s `inWorld` provides all eight. A new fact of a platform goes into the world and the fake that reads or writes it. A release is a scenario run through `release-scenario.ts`'s `workflowRun`, which runs the shipped workflow's jobs one by one (`workflow-jobs.ts`'s `workflowRunOn`).
- `tests/helpers/recorded-runner.ts` stays the Runner's double for the command's in-process tests.
- The live services are tested over a scripted `fetch` and process spawner, with the test clock moved past every retry (`tests/helpers/elapsed-retries.ts`). Uploads and deletions of release assets run over a real local server (`tests/helpers/upload-server.ts`), since only a connection shows the length header, backpressure and a cut. One reads contract per service runs against the fake, the live service over scripted HTTP and, with `RELEASE_KIT_LIVE_CONTRACTS=1`, the live service itself (GitHub reads `GITHUB_REPOSITORY`, npm the public registry); it skips itself where its probe read is not answered.
- Every read and write of platform facts in the fakes (`readWorld`, `writeWorld`) yields first, so concurrent runs interleave there. `cutOffAfter(world, n)` stops the next run right after its write `n` (the run is a fiber of its own, so no cause handler carries it past the cut); `stale-reads.ts`'s `staleOnce` stages a race between a step's probe and its write. The fake Changesets bumps the world's workspaces without dependents and runs no `version` script.
- A scenario's jobs are those of the shipped workflow file (`tests/helpers/shipped-jobs.ts` reads their `if` and `permissions`): a job runs only where its `if` holds of the plan job's outputs, and its fake GitHub refuses what its token may not do (`tests/helpers/job-token.ts`), so build and publish are blind to drafts (`contents: read`) and only a job with `deployments: write` writes a Deployment.
