# The models of release-kit's step protocol

This folder contains two TLA+ models. They share no state.

- `ReleaseSteps.tla` models how runs release an npm target through steps that check and then act.
- `ReleaseFiles.tla` models how runs release a `files` target, alone or beside an npm target.

The header of each model names the source files that it models (`Models:`). If you change how those files probe, write, retry or take a concurrency group, change the model too. The comments in the models explain each action, property and constant.

`npm run test:model-checks` in the package checks every configuration with [everystate](../../../../../../.agents/skills/formal-verification/SKILL.md) and asserts each result (`tests/features/steps/lib/*.model-checks.test.ts`). To run one by hand, use this command at the repository root. It reads `ReleaseSteps.cfg`:

```sh
npx everystate -workers auto projects/release-kit/packages/release-kit/tooling/models/ReleaseSteps.tla
```

For another configuration, use absolute paths, because everystate resolves a relative `-config` against its own package:

```sh
npx everystate -config "$PWD/projects/release-kit/packages/release-kit/tooling/models/ReleaseStepsStageGap.cfg" "$PWD/projects/release-kit/packages/release-kit/tooling/models/ReleaseSteps.tla"
```

A value that no later step reads goes back to its first value (`Forget`). Otherwise the checker counts states apart that behave alike, and takes two to three times as long. Do the same with each variable that you add.

In both models, a step that reads and then writes is two actions. There are two exceptions: the platform makes the write create-if-absent, or the concurrency group of the step keeps every other writer of that fact out.

## The model of an npm release

`ReleaseSteps.cfg` covers two runs, two versions and two crashes (about 620,000 states, 20 seconds). It proves:

- No version is offered with two different contents.
- A rejected version is never deployed or published.
- A tag has one GitHub Release.
- A release is published only for a version that is on the registry.
- Every version ends as released, or as closed after a rejection. `latest` is then at the intended release.

The last point assumes that runs continue to start. It also assumes that a person merges, decides every staged version, and records every rejection made on npmjs.com. A version is rejected if the history of its Deployment says so, whatever the newest status is. The planner reads the same history.

Each of these configurations turns one design choice off and fails:

| Configuration                                     | Without it                                                                                                                                 |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `ReleaseStepsRebuild.cfg` (`ReproducibleBuild`)   | A rejected version is freed on npm, and a run that built another digest stages the other contents.                                         |
| `ReleaseStepsRebuildLiveness.cfg` (the same)      | A run stages a version and is cut off, the version is approved, and every later run builds another digest: it is never tagged or released. |
| `ReleaseStepsUnserialized.cfg` (`Serialized`)     | Two runs both probe the tag, find no release and each create a draft.                                                                      |
| `ReleaseStepsUnguarded.cfg` (`HandledGuard`)      | A second run stages a version whose rejection is recorded, and the person approves it.                                                     |
| `ReleaseStepsNoSweep.cfg` (`SweepRejectedDrafts`) | A run probes the tag, the version is rejected, the run creates the draft and is cut off: nothing ever deletes it.                          |

Two more configurations show what the code cannot prevent:

- **`ReleaseStepsStageGap.cfg`**: a rejection can be recorded after `Publish` reads its guard and before `npm stage publish`. The rejected version is then staged again, and an approval publishes it. The guard reads GitHub and the stage writes npm, so no lock covers both. The code accepts this gap.
- **`ReleaseStepsRejectedStatus.cfg`**: a rejection is not always the newest status. A deploy job that read before the rejection adds `pending` after it. Thus every reader of a rejection asks the history (`recordsRejection`).

`supersede` publishes the draft before it sets `inactive`. In the other order, a version that is approved late keeps its draft for ever.

The model leaves out:

- An approval between the sweep's read of npm's staged publishes and its `npm stage reject`. npm refuses the reject, the job fails, and the next run plans the published version again.
- A second Deployment of one version, which `versionDeployment` and `release-kit reject` can make at the same time. The code reads the newest.
- Promotion along an `after` chain, rollback, snapshot lanes, teardown, Pages, follow-on releases, prerelease trains, the release pull request and verification.
- The dist-tag that `release-kit approve` restores immediately after a late approval. In the model, the next run corrects it.
- Uploads to a GitHub Release, short failures that a step retries, permissions, and old reads of the registry.

## The model of files and their gate

This model covers two runs, two versions and two files. A person can attach one of the files with `release-kit attach`. It proves:

- A published release contains every file complete.
- No rejected version is published.
- No version is published before npm has published it.
- A tag has one GitHub Release, and a published version has a Deployment.
- A newer version never loses the latest badge to an older one.
- No complete draft is forgotten.
- Every version ends as released or rejected, with nothing left open.

The last point has these assumptions:

- The run of every version is run again, because no other run knows a version that was cut off before its Deployment.
- Beside npm, a person decides every staged version and records every rejection.
- If the target can be removed, only a version whose Deployment names files must contain them. A run of a commit that has the target must be run again.

The configurations of the design differ in their files, cuts and deleted files. The tests check them all. A file from a person makes the state space much larger, so three larger checks were run once by hand. They passed:

- one cut and one deleted file: 2,637,134 states, four and a half minutes;
- two cuts: 875,165 states, one and a half minutes;
- two versions beside npm come to an end: 906,996 states, three and a half minutes.

Each of these configurations turns one choice off and fails:

| Configuration                                        | Without it                                                                                              |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `ReleaseFilesByName.cfg` (`CountsWhole`)             | A run cut off in its last upload is rerun, finds every name on the draft and publishes half a file.     |
| `ReleaseFilesNoReread.cfg` (`RereadsGate`)           | A file deleted after the deploy job planned is missing from the release.                                |
| `ReleaseFilesRejectOutside.cfg` (`RejectsInGroup`)   | A version is found unpublished, a deploy job publishes it, then its rejection is recorded.              |
| `ReleaseFilesLateDeployment.cfg` (`DeploymentFirst`) | Cut off between publication and Deployment, no later run knows the version.                             |
| `ReleaseFilesLatestBySuccess.cfg` (`SeesPublished`)  | v2's run is cut off after publishing; v1's finds no newer success and takes the badge for good.         |
| `ReleaseFilesUnserialized.cfg` (`Serialized`)        | Two runs both find no draft and each make one.                                                          |
| `ReleaseFilesHalfKept.cfg` (`ReplacesHalf`)          | GitHub refuses a second file of a half-uploaded one's name for ever.                                    |
| `ReleaseFilesReplaced.cfg` (`KeepsWhole`)            | A second `attach` replaces a file after the deploy job's last read, and half of it is published.        |
| `ReleaseFilesForgotten.cfg` (`LooksAgain`)           | The last file comes after the job planned, from an `attach` that finds no Deployment and starts no run. |
| `ReleaseFilesNpmForgotten.cfg` (the same)            | File and approval both come between the plan and the Deployment, and neither starts a run.              |
| `ReleaseFilesNpmUnasked.cfg` (`GateAsksNpm`)         | The release is published while its version is still staged.                                             |
| `ReleaseFilesNpmPublishesDraft.cfg` (`LeavesToGate`) | npm's approval publishes the draft before a person attached their file.                                 |
| `ReleaseFilesNpmLeftOpen.cfg` (`ClosesFiles`)        | A rejected version's files wait for ever.                                                               |
| `ReleaseFilesNpmReopened.cfg` (`ClosesAgain`)        | A rejection falls between a deploy job's last read and its `pending`, and no later run closes it.       |
| `ReleaseFilesRemovedUnasked.cfg` (`AsksDeployment`)  | The target is removed while the draft lacks files, and npm's approval publishes it without them.        |
| `ReleaseFilesRemovedBadge.cfg` (`CountsNpmAlone`)    | v2 is released without files; v1's run, on a commit with the target, takes the badge from it.           |

`ReleaseFilesPublishGap.cfg` shows a gap that the code accepts, and fails. A person can delete a file after the deploy job's last read of the draft and before its publication. GitHub publishes a draft whatever it contains, so no read closes this gap.

The deploy job settles all its versions, oldest first. The model showed that a version settled after the newer ones takes the latest badge from them.

The model leaves out:

- The build job, the content of a file, and files that another runner builds.
- The moment between `attach` reading a half-uploaded file and deleting it. An upload that runs looks like one that broke off, so a second person replaces it. If the first upload ends at that moment, a complete file is missing until the second upload ends.
- What a person does by hand on GitHub, except the deletion of a file.
- A change of the configuration, except the removal of the `files` target. The tables of the planner and the scenarios cover the other changes.
- A job that is cancelled while it waits for its concurrency group. This counts as a run that is cut off before the job.
- A target that is removed before the deploy job made the Deployment. Nothing then says that the draft was for files, so npm's approval publishes it as it is.
- A failed Deployment, which is tried again as an open one. A second Deployment of a version. Drafts that a token does not see.
- A version that is approved on npmjs.com, which starts no run. The next run publishes it.
- A Pages sibling, several lanes, prerelease trains, short failures and permissions.
