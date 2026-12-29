# The models of release-kit's step protocol

Two TLA+ models: `ReleaseSteps.tla`, how release-kit's runs release an npm target through check-then-act steps, and `ReleaseFiles.tla`, how they release a `files` target, alone or beside an npm target ([below](#the-model-of-files-and-their-gate)). They share no state. The header of each names the source files it models (`Models:`): a change to how those probe, write, retry or take a concurrency group changes the model with it. The comments in the specs say what each action, property and constant stands for.

`npm run test:models` in the package checks every configuration with [everystate](../../../../../../.agents/skills/formal-verification/SKILL.md) and asserts each one's result (`tests/features/steps/lib/*.model.test.ts`). Run one by hand from the repository root:

```sh
npx everystate -workers auto projects/release-kit/packages/release-kit/tooling/models/ReleaseSteps.tla
```

That reads `ReleaseSteps.cfg`. Another configuration needs absolute paths, since everystate resolves a relative `-config` against its own package:

```sh
npx everystate -config "$PWD/projects/release-kit/packages/release-kit/tooling/models/ReleaseStepsStageGap.cfg" "$PWD/projects/release-kit/packages/release-kit/tooling/models/ReleaseSteps.tla"
```

In both models a step that reads and then writes is two actions, unless the platform makes the write create-if-absent or the step's concurrency group keeps every other writer of that fact out.

## The model of an npm release

`ReleaseSteps.cfg` proves for two runs, two versions and two crashes (about 1,240,000 states, a minute or two): no version is ever offered with two contents, a rejected one is never deployed or published, a tag has one GitHub Release, a release is published only for a version on the registry, and every version ends released or closed out as rejected with `latest` at the intended release.

The last one assumes that runs keep being started and that a person eventually merges, decides every staged version and records every rejection made on npmjs.com. A version counts as rejected by its Deployment's history, which is what the planner reads, whatever the newest status.

Each of these configurations turns one design choice off and fails:

| Configuration                                     | Without it                                                                                                                                 |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `ReleaseStepsRebuild.cfg` (`ReproducibleBuild`)   | A rejected version is freed on npm, and a run that built another digest stages the other contents.                                         |
| `ReleaseStepsRebuildLiveness.cfg` (the same)      | A run stages a version and is cut off, the version is approved, and every later run builds another digest: it is never tagged or released. |
| `ReleaseStepsUnserialized.cfg` (`Serialized`)     | Two runs both probe the tag, find no release and each create a draft.                                                                      |
| `ReleaseStepsUnguarded.cfg` (`HandledGuard`)      | A second run stages a version whose rejection is recorded, and the person approves it.                                                     |
| `ReleaseStepsNoSweep.cfg` (`SweepRejectedDrafts`) | A run probes the tag, the version is rejected, the run creates the draft and is cut off: nothing ever deletes it.                          |

Two more show what the code cannot rule out:

- **`ReleaseStepsStageGap.cfg`** drops the assumption that no rejection is recorded between `Publish` reading its guard and `npm stage publish`. A rejected version is then staged again, and an approval publishes it. The guard reads GitHub and the stage writes npm, so no lock of the code covers both: a residual the code keeps.
- **`ReleaseStepsRejectedStatus.cfg`** checks what the design does not promise, that a rejection is the newest status. A deploy job that read before the rejection adds `pending` after it, so every reader of a rejection asks the history (`recordsRejection`).

`supersede` publishes the draft before it sets `inactive`. The model's first draft did not, and a version approved late kept its draft for ever.

It leaves out:

- An approval between the sweep's read of npm's staged publishes and its `npm stage reject`: npm refuses the reject, the job fails, and the next run plans the published version afresh.
- A second Deployment of one version, which `versionDeployment` and `release-kit reject` can make side by side: the code reads the newest.
- Promotion along an `after` chain, rollback, snapshot lanes, teardown, Pages, follow-on releases, prerelease trains, the release pull request and verification.
- The dist-tag that `release-kit approve` restores right after a late approval: the model leaves it to the next run's drift correction.
- Uploads to a GitHub Release, transient failures retried inside a step, permissions, and stale reads of the registry.

## The model of files and their gate

Two runs, two versions and two files, of which one may be a person's, attached by `release-kit attach`. It proves that a published release carries every file whole, no rejected version is published, none is published before npm has published it, a tag has one GitHub Release, a published version has a Deployment, a newer version never loses the latest badge to an older one, no complete draft is forgotten, and every version ends released or rejected with nothing left open.

Convergence assumes that every version's run is run again, since a version cut off before its Deployment is known to no other run; beside npm also that a person decides every staged version and records every rejection. Where the target may be removed, only a version whose Deployment names files is promised to carry them, and a run of a commit that has the target must be run again.

The design's configurations differ in their files, cuts and deleted files, and the tests check them all. With a person's file the bounds multiply, so larger ones were run once by hand and passed too: one cut and one deleted file (7,340,571 states, over five minutes), two cuts (3,864,628 states), and that two versions beside npm settle (two minutes).

Each of these turns one choice off and fails:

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

`ReleaseFilesPublishGap.cfg` drops the assumption that nobody deletes a file between the deploy job's last read of the draft and its publication, and fails. GitHub publishes a draft whatever it holds, so no read closes that gap: a residual the code keeps.

The deploy job settles all its versions oldest first because the model found that one settled after the newer ones took the latest badge from them.

It leaves out:

- The build job, a file's content, and files another runner builds.
- The moment in which `attach` has read a half-uploaded file and not yet deleted it. An upload in progress looks like one that broke off, so a second person takes its place; where that upload ends in between, a whole file is gone until the second's own upload ends.
- What a person does by hand on GitHub but deleting a file, and any change of the configuration but the removal of the `files` target: the planner's tables and the scenarios hold what the code does there.
- A job cancelled while it waits for its concurrency group, which counts as a run cut off before the job.
- A target removed before the deploy job made the Deployment: nothing says then that the draft was made for files, so npm's approval publishes it as it is.
- A failed Deployment, which is tried again as an open one, a second Deployment of a version, and drafts a token does not see.
- A version approved on npmjs.com, which starts no run: the next one publishes it.
- A Pages sibling, several lanes, prerelease trains, transient failures and permissions.
