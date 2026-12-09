# The model of release-kit's step protocol

`ReleaseSteps.tla` is a TLA+ model of how release-kit's runs release an npm target through check-then-act steps (spec #1280, ticket #1282). It was written and checked before the code that runs the steps, so it describes the design in the spec, not code. Run it with [everystate](../../../../.agents/skills/formal-verification/SKILL.md) from the repository root:

```sh
npx everystate projects/release-kit/tooling/models/ReleaseSteps.tla
```

That reads `ReleaseSteps.cfg` and passes (exit 0, about 320,000 distinct states, under 10 s with `-workers auto`). A broken variant runs with absolute paths, since everystate resolves a relative `-config` against its own package:

```sh
npx everystate -config "$PWD/projects/release-kit/tooling/models/ReleaseStepsRebuild.cfg" "$PWD/projects/release-kit/tooling/models/ReleaseSteps.tla"
```

## What it models

One npm target, versions `1..NumVersions` merged to the default branch over time, and one approval lane, `prod`, whose approval is `npm stage publish` approved by a person with 2FA. Two runs of the workflow are in flight at once, each walking the merged versions in order. Each action is one step of the code:

| Action                        | Stands for                                                                                                                                                             |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Start`                       | a push to the default branch or a manual run starts the workflow                                                                                                       |
| `Build`                       | the `build` stage writes the artifact and its `artifact.json` digest, once per run                                                                                     |
| `Acquire`                     | the publish job enters the target × lane concurrency group                                                                                                             |
| `Publish`                     | the `Publish` step: probe the registry, then `npm stage publish`; a version already there is done when its digest matches and a final failure when it differs          |
| `Tag`                         | the `Tag` step: create the tag on the released commit (create-if-absent)                                                                                               |
| `RelProbe`, `RelCreate`       | the `GitHubRelease` step's probe (list releases on the tag) and its action (create the draft), two actions because GitHub accepts a second draft on the same tag       |
| `Deploy`                      | the `Deploy` step: staged → Deployment `pending` and the run ends; published → publish the draft and record `success`, or `inactive` for a superseded late approval    |
| `Drift`                       | drift correction: move `latest` back to the lane's intended release (its newest successful Deployment)                                                                 |
| `NextVersion`, `Fail`         | the job ends (successfully or with a final failure) and leaves the concurrency group                                                                                   |
| `Crash`                       | a run cut off before any step (cancelled, runner lost, retries exhausted), at most `MaxCrashes` times                                                                  |
| `Merge`                       | a release pull request merges                                                                                                                                          |
| `Approve`                     | `npm stage approve` (on npmjs.com or by `release-kit approve`): the version is published and takes `latest`                                                            |
| `RejectOnNpm`, `RecordReject` | `npm stage reject` frees the version; the manual run's `reject` input records it on the Deployment and deletes the draft (the two halves of `release-kit reject`, too) |

The promises it checks:

| Property                    | Kind      | Promise                                                                                                                             |
| --------------------------- | --------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `OneContentPerVersion`      | invariant | no version is ever staged or published with two different contents                                                                  |
| `RejectedNeverDeployed`     | invariant | a rejected release never gets a successful Deployment, never becomes `latest` and is never published                                |
| `OneReleasePerTag`          | invariant | at most one GitHub Release exists on a tag                                                                                          |
| `ReleasedOnlyWhenPublished` | invariant | a GitHub Release is published only for a version published on the registry                                                          |
| `ReleasesConverge`          | liveness  | once crashes stop and people act, every version ends fully released or closed out as rejected, and `latest` is the intended release |

Liveness assumes runs keep being started and keep stepping, and that a person eventually merges, decides every staged version and records every rejection made on npmjs.com.

## The design choices and their counterexamples

Four constants switch one design choice each. `ReleaseSteps.cfg` sets all four to `TRUE` and passes; each other configuration sets one to `FALSE` and fails as described. They are the counterexamples fed back to the spec (#1280).

| Configuration                     | Choice turned off                                                            | Result                                                                                                                                                                                                                                         |
| --------------------------------- | ---------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ReleaseStepsRebuild.cfg`         | `ReproducibleBuild`: a rebuild of the same version gives the same digest     | `OneContentPerVersion` (exit 12): a run stages v1 and is cut off before tagging; the rerun builds again with another digest; the person rejects v1 on npm; the rerun finds v1 freed and untagged and stages the other contents                 |
| `ReleaseStepsRebuildLiveness.cfg` | the same, checking convergence alone                                         | `ReleasesConverge` (exit 13): a run stages v1 and is cut off after its last step; v1 is approved; every later run builds another digest, so its `Publish` fails for good and v1's draft release is never published nor its Deployment recorded |
| `ReleaseStepsUnserialized.cfg`    | `Serialized`: the release step runs in the target × lane concurrency group   | `OneReleasePerTag` (exit 12): two runs both probe the tag, find no release and each create a draft                                                                                                                                             |
| `ReleaseStepsUnguarded.cfg`       | `HandledGuard`: `Publish` never stages a tagged or recorded-rejected version | `RejectedNeverDeployed` (exit 12): a run stages v1 and is cut off; the person rejects and records the rejection; the rerun stages v1 again and the person approves it                                                                          |
| `ReleaseStepsNoSweep.cfg`         | `SweepRejectedDrafts`: `Deploy` deletes a draft left on a rejected version   | `ReleasesConverge` (exit 13): a run has probed the tag (no release) when the person rejects and records the rejection; the run then creates the draft, and nothing ever deletes it                                                             |

Two mutations of the spec itself, tried once and reverted: publishing the draft release while the version is only staged fails `ReleasedOnlyWhenPublished`; a drift step that never moves `latest` fails `ReleasesConverge`.

## What it leaves out

- Each step other than the GitHub Release step is one atomic action. The registry publish and tag creation are create-if-absent on the platform, so a split probe and act behaves the same; the Deployment status writes are not (a run that read "staged" can post `pending` after a rejection was recorded), which the model does not cover.
- The rejection check in `Publish` reads GitHub and the stage writes npm, which are two systems; the model takes them as one step.
- One target, one lane: no promotion along an `after` chain, no rollback, no snapshot lanes, lane instances or teardown, no Pages kind, no follow-on releases, no prerelease trains, no release pull request or verification.
- The late-approval restore that `release-kit approve` does right after approving: the model leaves the dist-tag to the next run's drift correction.
- Transient failures retried inside a step, permissions, and the registry's eventual consistency (a stale dist-tag read).

Bounds: two runs, two versions, two crashes. Last confirmed against the spec as of #1280; there is no code yet to confirm it against.
