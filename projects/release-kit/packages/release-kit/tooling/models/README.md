# The model of release-kit's step protocol

`ReleaseSteps.tla` is a TLA+ model of how release-kit's runs release an npm target through check-then-act steps. Its header names the source files it models (`Models:`); a change to how those probe, write, retry or take a concurrency group changes the model with it. `npm run test:models` in the package checks every configuration below with [everystate](../../../../../../.agents/skills/formal-verification/SKILL.md) and asserts each one's result (`tests/features/steps/lib/stage-jobs.model.test.ts`); CI runs it as the turbo task `test:models`.

Run one configuration by hand from the repository root:

```sh
npx everystate -workers auto projects/release-kit/packages/release-kit/tooling/models/ReleaseSteps.tla
```

That reads `ReleaseSteps.cfg` and passes (exit 0, about 1,240,000 distinct states, a minute or two). Another configuration runs with absolute paths, since everystate resolves a relative `-config` against its own package:

```sh
npx everystate -config "$PWD/projects/release-kit/packages/release-kit/tooling/models/ReleaseStepsStageGap.cfg" "$PWD/projects/release-kit/packages/release-kit/tooling/models/ReleaseSteps.tla"
```

## What it models

One npm target, versions `1..NumVersions` merged to the default branch over time, and one approval lane, `prod`, whose approval is `npm stage publish` approved by a person with 2FA. Two runs of the workflow are in flight at once, each walking the merged versions in order. A run's jobs enter three critical sections one after the other and leave each before the next: the publish job in the target × lane concurrency group, the release job in the Project's release group, the deploy job in the target × lane group again. The person is in no group. A step that reads and then writes is two actions, unless the platform makes the write create-if-absent or the section's group keeps every other writer of that fact out.

| Action                                      | Stands for                                                                                                                                                                                                   |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `Start`                                     | a push to the default branch or a manual run starts the workflow                                                                                                                                             |
| `Build`                                     | the `build` job writes the artifact and its `artifact.json` digest, once per run                                                                                                                             |
| `PubCheck`, `PubStage`                      | the publish job enters the lane group; `Publish` reads the registry and the guard (`publishNpm`), then `npm stage publish` (create-if-absent on npm, a digest that differs is a final failure); it leaves    |
| `RelRead`                                   | the release job enters the release group and reads the `Publish` back (`readBack`): tag and draft, sweep a version npm freed, or fail for one never staged                                                   |
| `TagAndProbe`, `RelCreate`                  | the `Tag` step (create-if-absent) with the `GitHubRelease` step's probe, then its action (create the draft), two actions because GitHub accepts a second draft on the same tag; the job leaves               |
| `RelSweep`                                  | the release job deletes the draft left on a version npm freed; the job leaves                                                                                                                                |
| `DepPlan`                                   | the deploy job enters the lane group and plans afresh: sweep a version with a recorded rejection, whatever the registry holds of it, await the approval of a staged one, finish or supersede a published one |
| `DepEnsure`                                 | the Deployment of a version awaiting or finishing its approval and its newest status as the job read it, which the status writes start from: made where there is none; `finishApproval` is done at `success`, writes nothing on a recorded rejection and makes a new one where the version's is closed otherwise |
| `DepReread`, `DepPending`                   | `awaitApproval`: read the Deployments again (a rejection recorded meanwhile sweeps instead), then `pending` as the Deployment's first status                                                                 |
| `DepInProgress`, `DepPublish`, `DepSuccess` | `finishApproval`: `in_progress`, the draft GitHub Release published, `success`, each status judged against the Deployment as the write before left it                                                        |
| `DepPublish`, `DepSupRead`, `DepInactive`   | `supersede`: the draft published, then the version's Deployment read and, where it has an open one, `inactive`; it makes none                                                                                |
| `DepSweep`                                  | `sweepRejected`: the deploy job rejects the staged publish and deletes the draft left on a version with a recorded rejection                                                                                 |
| `DriftRead`, `DriftWrite`                   | drift correction: read the lane's intended release (its newest successful Deployment), then move `latest` to it                                                                                              |
| `NextVersion`, `Fail`                       | the deploy job ends and leaves the lane group, or a job ends with a final failure                                                                                                                            |
| `Crash`                                     | a run cut off before any step (cancelled, runner lost, retries exhausted), at most `MaxCrashes` times; it leaves the groups it held                                                                          |
| `Merge`                                     | a release pull request merges                                                                                                                                                                                |
| `Approve`                                   | `npm stage approve` (on npmjs.com or by `release-kit approve`): the version is published and takes `latest`                                                                                                  |
| `RejectOnNpm`, `RecordReject`               | `npm stage reject` frees the version; `release-kit reject`'s second half records it on the Deployment and deletes the draft, in no group (a manual run's `reject` input does the same from its deploy job)   |

Every status write is `advance` judged by the table of status transitions (`Moves`, the `advances` of `features/observe/model/deployments.ts`): only an open Deployment (new, `pending`, `in_progress`) moves, and a closed one, a recorded rejection included, keeps its status. The model's table (`MovesFrom`) has the code's rows for the points the model has; it leaves out `queued` and `error`, which no step writes, and has `failure` only as a recorded rejection. The rejection's marker is the one status written beside the table: `RecordReject` adds it only where `Rejects` holds (the `rejects` of the same file: an open Deployment, or none yet), never on a released or superseded version.

The promises it checks:

| Property                    | Kind      | Promise                                                                                                                             |
| --------------------------- | --------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `OneContentPerVersion`      | invariant | no version is ever staged or published with two different contents                                                                  |
| `RejectedNeverDeployed`     | invariant | a rejected release never gets a successful Deployment, never becomes `latest` and is never published                                |
| `OneReleasePerTag`          | invariant | at most one GitHub Release exists on a tag                                                                                          |
| `ReleasedOnlyWhenPublished` | invariant | a GitHub Release is published only for a version published on the registry                                                          |
| `ReleasesConverge`          | liveness  | once crashes stop and people act, every version ends fully released or closed out as rejected, and `latest` is the intended release |

Liveness assumes runs keep being started and keep stepping, and that a person eventually merges, decides every staged version and records every rejection made on npmjs.com, however often a run stages the version again in between (strong fairness, since a rejection can be recorded only while the registry lacks the version). A version counts as closed out as rejected by the rejection in its Deployment's history, which is what the planner reads, whatever the Deployment's newest status.

## The design choices and their counterexamples

Four constants switch one design choice each. `ReleaseSteps.cfg` sets all four to `TRUE` and passes; each other configuration sets one to `FALSE` and fails as described.

| Configuration                     | Choice turned off                                                                            | Result                                                                                                                                                                                            |
| --------------------------------- | -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ReleaseStepsRebuild.cfg`         | `ReproducibleBuild`: a rebuild of the same version gives the same digest                     | `OneContentPerVersion` (exit 12): a run stages v1; the person rejects v1 on npm; a second run, which built another digest, finds v1 freed and untagged and stages the other contents              |
| `ReleaseStepsRebuildLiveness.cfg` | the same, checking convergence alone                                                         | `ReleasesConverge` (exit 13): a run stages v1 and is cut off; v1 is approved; every later run builds another digest, so its `Publish` fails for good and v1 is never tagged, released or deployed |
| `ReleaseStepsUnserialized.cfg`    | `Serialized`: the release job runs in the Project's release concurrency group                | `OneReleasePerTag` (exit 12): two runs both probe the tag, find no release and each create a draft                                                                                                |
| `ReleaseStepsUnguarded.cfg`       | `HandledGuard`: `Publish` never stages a tagged or recorded-rejected version                 | `RejectedNeverDeployed` (exit 12): a run stages v1; the person rejects and records the rejection; a second run stages v1 again and the person approves it                                         |
| `ReleaseStepsNoSweep.cfg`         | `SweepRejectedDrafts`: the release and deploy jobs delete a draft left on a rejected version | `ReleasesConverge` (exit 13): a run has probed the tag (no release) when the person rejects and records the rejection; the run then creates the draft and is cut off, and nothing ever deletes it |

## The assumption and the limit

Two more configurations hold the model to its word about what the code does not serialize.

| Configuration                    | What it drops or checks                                                                                                   | Result                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ReleaseStepsStageGap.cfg`       | the assumption `GuardedStageAtomic`: no rejection is recorded between `Publish` reading the guard and `npm stage publish` | `RejectedNeverDeployed` (exit 12): a run stages v1; the person rejects it on npm; a second run's `Publish` finds v1 freed and neither tagged nor recorded as rejected; the person records the rejection; the second run stages v1 again, and an approval then publishes a rejected version. The guard reads GitHub and the stage writes npm, so no lock of the code covers both: this is a residual the code keeps, and `ReleaseSteps.cfg` passes only under the assumption |
| `ReleaseStepsRejectedStatus.cfg` | the invariant `RejectionIsNewestStatus`, which the design does not promise                                                | exit 12: the deploy job's second read finds no rejection; the person rejects and records; the job then adds `pending` from what it read. The rejection stays in the Deployment's history, which every reader of a rejection uses (`recordsRejection`), under a newest status that says `pending`                                                                                                                                                                            |

A mutation of the spec itself, which its first draft had: a `supersede` that sets `inactive` without publishing the draft fails `ReleasesConverge`, since a version approved late keeps its draft for ever. The code publishes the draft first, and so does the model.

## What it leaves out

- The registry probe and the guard's reads in `Publish` are one action (`PubCheck`), as are the release job's reads (`RelRead`) and the deploy job's plan (`DepPlan`): each is a set of reads with no write between them.
- The sweep's read of npm's staged publishes and its `npm stage reject` are one action (`Sweep`): an approval between the two makes npm refuse the reject and the job fail, and the next run plans the published version afresh.
- One Deployment per version: `versionDeployment` lists and then creates, and `release-kit reject` does the same outside every group, so two can be made for one version; the code reads the newest of a version, the model keeps one.
- The lane group is always taken; no configuration switches it off.
- One target, one lane: no promotion along an `after` chain, no rollback, no snapshot lanes, lane instances or teardown, no Pages kind, no follow-on releases, no prerelease trains, no release pull request or verification.
- The late-approval restore that `release-kit approve` does right after approving: the model leaves the dist-tag to the next run's drift correction.
- Transient failures retried inside a step, permissions, and the registry's eventual consistency (a stale dist-tag read).

Bounds: two runs, two versions, two crashes.
