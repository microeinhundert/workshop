# Platform services, their fakes and retries

Read this before adding or changing a platform port method (`GitHub`, `Npm`, `Git`, `Site`, `Archiver`, `BuildScripts`), a fake of one, or how a platform failure is retried.

## The services

- One `Context.Service` per platform in `src/shared/api/<service>.ts`, its live implementation as `make` and its layer as `layerNoDeps` (the `effect` skill has the form). `packages/release-kit/src/app/cli.ts` provides each `layerNoDeps` over `NodeServices.layer`, `FetchHttpClient.layer` and `UPLOAD_CLIENT` (`packages/release-kit/src/app/github-upload-client-layer.ts`) and annotates a failure with its fix on the workflow run (`withFailureAnnotation`).
- A test provides the service itself (`Effect.provideService(Runner, …)` or `Effect.provideServiceEffect(Runner, Runner.make)`), never the layer, but for a `*.live.test.ts`, which reads through the shipped layer.
- The failures of a service sit in `src/shared/model/<service>-failures.ts` ([How a command fails](agents/where-new-code-goes.md#how-a-command-fails)).
- `Site` packs a site and `Archiver` release files, each with `tar` through `bounded-command.ts`, and they stay two: a site's archive holds one folder's contents and is unpacked by release-kit, which refuses links, while release files are packed side by side with their links, attributes and signatures for a person to unpack. So only `Archiver` picks the system's `tar` (`/usr/bin/tar` first) and removes the variables that change what it does.
- `BuildScripts` runs a script of a workspace's manifest with `npm run`, without `GITHUB_TOKEN` and `GH_TOKEN` in its environment, since the script is the target's own code and has no use for them.
- A helper an adapter calls, with no `Context.Service` of its own, sits beside it in `src/shared/api/`; `github-live.ts` assembles the `github-*.ts` helpers, so a new GitHub method goes into the helper that fits and is wired there.
- GitHub has two HTTP clients. `HttpClient` is `fetch`; `UploadClient` (`packages/release-kit/src/shared/api/github-upload-client.ts`) is Node's own HTTP client, since `fetch` sends a stream chunked, without its length. `UploadClient` follows no redirect, so an upload's token reaches no other host.
- A new port method gets its live implementation, its fake in `tests/helpers/` and, where it reads, a case in the contract (`packages/release-kit/tests/helpers/platform-contracts.ts`; GitHub's in `packages/release-kit/tests/helpers/github-read-contract.ts`).

## Retries

A platform that cannot answer now (a 5xx, a 429, a spent rate limit, a network error, no answer within 30 seconds) is retried inside the layer: five tries in all, with pauses of 2, 4, 8 and 16 seconds (`transient-retry.ts`), before it becomes the port's failure with a rerun fix. Any other refusal is the port's failure with its fix at once.

- HTTP reads, and GitHub's `PUT`, `PATCH` and `DELETE`, retry on the client (`HttpClient.retryTransient` with `retryOn: 'errors-only'`, honouring `Retry-After` and a rate limit's reset up to a minute).
- A GitHub create (`POST`) is sent once, since GitHub may have acted before its answer was lost; the step's probe finds it on the rerun.
- An upload is sent once too, without the 30 seconds: it fails once no byte has moved for 60 seconds, or once GitHub has not answered 5 minutes after the last one (`github-upload-body.ts`). The file is streamed and digested as it is sent, and an asset GitHub recorded otherwise than it was sent (state, size, or digest where GitHub gives one) is deleted before the upload fails.
- A command line's `*Unavailable` is retried with `retryTransient(<failure class>)`. A command that has not ended in time, or that a signal ended, fails with a rerun fix rather than an install fix (`git-cli.ts`'s `spawnGit`, over `gitRunWithin` of `@microeinhundert/git`, for git; `runInTerminal` reads the handle's `exitStatus`, since Node fails its `exitCode` where a signal ended the process).
- A rerun fix is worded for a job. On a person's machine (`run-place.ts`) the services a person's command runs say what to do there instead: `GitHub` through `wordedFor` of `github-rest.ts`, `BuildScripts`, `Git.workingTree`, and `Npm.addDistTag` where npm asks for a one-time password. A new failure of these names the next step for both.

## Fakes and the world

- One in-memory world (`packages/release-kit/tests/helpers/fake-world.ts`) is shared by every service's fake; `world-services.ts`'s `inWorld` provides all eight. A new fact of a platform goes into the world and the fake that reads or writes it. A release is a scenario run through `release-scenario.ts`'s `workflowRun`, which runs the shipped workflow's jobs one by one (`workflow-jobs.ts`'s `workflowRunOn`).
- `packages/release-kit/tests/helpers/recorded-runner.ts` stays the Runner's double for the command's in-process tests.
- The live services are tested over a scripted `fetch` and process spawner, with the test clock moved past every retry (`packages/release-kit/tests/helpers/elapsed-retries.ts`). Uploads and deletions of release assets run over a real local server (`packages/release-kit/tests/helpers/upload-server.ts`), since only a connection shows the length header, backpressure and a cut. One reads contract per service runs against the fake, the live service over scripted HTTP and, with `npm run test:live`, which only a person starts, the live service itself (`*.live.test.ts`: GitHub reads `GITHUB_REPOSITORY`, npm the public registry).
- Every read and write of platform facts in the fakes (`readWorld`, `writeWorld`) yields first, so concurrent runs interleave there. `cutOffAfter(world, n)` stops the next run right after its write `n` (the run is a fiber of its own, so no cause handler carries it past the cut); `stale-reads.ts`'s `staleOnce` stages a race between a step's probe and its write.
