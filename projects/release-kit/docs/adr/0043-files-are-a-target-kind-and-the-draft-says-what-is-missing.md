# Files are a target kind, and the draft release says which of them are missing

- Status: accepted
- Date: 2026-12-27
- Issue: #3008

## Context

release-kit ships npm packages and Pages sites. A Project may also ship files: a program built for several platforms, a schema or a software bill of materials beside a package, a large folder that only one person's machine can build. GitHub Releases are where they belong, and immutable releases stay on (`setup` turns them on), so a release holds every file before it is published and nothing changes afterwards.

Decided with the owner before this design: files are declared in `release.config.ts` and versioned like every target; the workflow attaches what it can build, and one command run by a person attaches the rest; the release stays a draft until every declared file is there, and the next run publishes it; no self-hosted runner is needed.

What the code and the platforms say:

- **Several targets of one workspace already share a release** by definition (ADR 0020), but nothing holds that release back until all of them are done: `releaseSite` publishes any draft on the tag, and `finishApproval` publishes it on npm's approval.
- **An upload is held in memory and stops after 30 seconds.** `uploadAsset` reads the whole file (`fileSystem.readFile`), and every request of the connection carries `HttpClient.timeout(REQUEST_TIMEOUT)`. Sending 1 GiB that way peaked at 4.4 GB of memory in a local measurement.
- **Streaming over the present client does not work.** `FetchHttpClient` removes `Content-Length` and sends a stream in chunks, while GitHub [requires the header](https://docs.github.com/en/rest/releases/assets#upload-a-release-asset). `NodeHttpClient.layerNodeHttp` of `@effect/platform-node`, already a dependency, sent the same 1 GiB with its length at a peak of 430 MB.
- **An asset can exist without its bytes.** After an upstream failure GitHub "may leave an empty asset with a state of `starter`". release-kit does not read the state today and counts an asset by its name.
- **GitHub's limits**: a file is [under 2 GiB](https://docs.github.com/en/repositories/releasing-projects-on-github/about-releases), a release holds up to 1000, a second asset of a name is refused with 422, names with special characters are changed on upload, and only a token with push access sees drafts.
- **`tar` keeps what a folder needs, if it is left alone.** The site archive is made with the system's `tar`, which keeps symbolic links and executable bits. macOS keeps the signature of a script or a data file in extended attributes: a signed app with such a file verified after a plain `tar` round trip, and failed with "code object is not signed at all" with `COPYFILE_DISABLE=1`, with or without `--no-mac-metadata` or `--no-xattrs`. A plain `tar` also writes the packer's user name into the archive.
- **release-kit runs on macOS and Linux only** (`SUPPORTED_ENVIRONMENT`, the manifest's `os`).

## Decision

### A target kind, `files`

A `files` target ships a workspace's **release files** as assets of its version's GitHub Release. Alone, it makes a release of files only. Beside an `npm` or `pages` target of the same workspace, it adds files to that target's release, with no second concept. A workspace has at most one `files` target, as of every kind.

```ts
{
  kind: 'files',
  workspace: '@acme/studio',
  files: [
    { name: 'studio-{version}-macos-arm64.tar.gz', pack: ['dist/Studio.app'], builder: 'person' },
  ],
}
```

A release file has:

- `name`, required: the asset's name, which identifies the file everywhere. `{version}` stands for the version, as in `tag`. Two files of a target never share a name, nor take the name of the workspace's npm tarball or site build; names that differ only in upper and lower case count as one, since the two files are one on the disk of a macOS builder and of whoever downloads both. Only letters, digits, `.`, `-` and `_` are taken, with no `.` at either end, since GitHub changes others and the file would then never be found. A version in the name keeps downloads of two versions apart; a name without one gives a stable address under `releases/latest/download/`.
- exactly one of:
  - `file`: one file, attached as it is. A folder is refused.
  - `pack`: files and folders packed into one archive, each at its top level under its own base name, so two entries of one base name are refused. The name's ending is the format: `.tar.gz`.
- `builder`: where the file is built.
  - absent: the workflow's build job.
  - `{ runsOn: 'macos-26' }`, or a list of labels: a job of its own on that runner.
  - `'person'`: a person's machine, by `release-kit attach`.
- `buildScript`: a script of the workspace's manifest, run as `npm run <script>` in its folder before the file is taken, by whichever builder; files with the same builder and script share one run. Absent: the file is taken as it lies there, built by the workflow's `setup` input or by the person. A script and not a turbo task, since a repository of one package need not have turbo.

Paths are relative to the workspace, without `..`, never name its folder itself and take `{version}`. Names are compared when the configuration loads, `{version}` standing for itself, and once more by the plan with the version filled in, since `a-1.2.0.json` meets `a-{version}.json` only at 1.2.0. The configuration is TypeScript, so a list of platforms is a `map` and needs no matrix syntax.

New terms: **release file** (above), **builder** (above), **waiting for files** (a release tagged and drafted that lacks a release file), **attach** (put a release file on a draft). `Target` gains the kind; `Artifact` gains "a release file".

### Packing

- The system's `tar` with gzip, one `-C <folder> <base name>` per entry (`./<base name>` where it starts with `-` or `@`, which `tar` reads as an option or an archive), `/usr/bin/tar` before any other so that no other `tar` on the path drops what the signature needs. `COPYFILE_DISABLE`, `TAR_OPTIONS`, `TAR_WRITER_OPTIONS` and `GZIP` are removed from its environment. Links, executable bits and extended attributes stay as `tar` keeps them; the owner is written as `0:0` without names. A macOS access list on a file is one of its attributes and names users, and no option of `tar` drops it alone; a build rarely sets one.
- A link that is absolute or leaves the archive on its way, through another link too, is refused, since it is broken on every other machine. A link to another entry of the archive is packed where both are packed from one folder, since they then lie beside each other as they do on disk; from different folders it would lead to another file, so it is refused. A dangling link inside the archive is packed as it is: it means on every machine what it means here, and some builds make them. So a link that opens here only because this disk takes two spellings for one name (`Lib` and `lib`) is refused: it would dangle elsewhere.
- A missing path, a `file` that is a folder or empty, and an entry that holds no file at any depth are refused, since they are what a build that did nothing leaves behind. An empty folder beside files is packed. Two entries whose names differ only in upper and lower case are refused like two of one name, since one overwrites the other on macOS and Windows.
- What `tar` would leave out or damage without an error is refused: a name that starts with `._` (macOS's `tar` skips the file), a socket, pipe or device, and a file that changed while it was packed (macOS's `tar` fills up one that shrinks).
- A file with holes (long stretches never written, which the disk leaves out) is packed whole. macOS's `tar` would otherwise write it in GNU's sparse form, which BusyBox's `tar` and npm's unpack to another name and size without a word; `--no-read-sparse` turns that off. bsdtar has the option since libarchive 3.6 and macOS since 15.4, while Node.js 26 runs from macOS 13.5 on. An older `tar` is refused with the update as its next step: no other `tar` on the path keeps the signature, so there is nothing to fall back to. GNU `tar` writes holes whole unless `--sparse` is given.
- Archives are written to a temporary folder outside the workspace and removed afterwards, whether or not the packing succeeds. The size is checked once the archive is written: GitHub takes only files under 2 GiB.

### Lanes, approval and what is published when

- A `files` target carries `release` lanes without `after`. A published file has a fixed address and no pointer to move, so there is nothing to promote, roll back or preview: `declinedBy` declines `push`, `pull_request` and `dispatch` lanes and chained ones.
- Beside an npm target, a version's files go to the lane its npm version goes to, since the two share one release. Otherwise a stable version goes to `prod` where the target carries it, else to its only release lane; a `files` target alone in its workspace with several first release lanes, none of them `prod`, is refused as the configuration loads. A version that has a Deployment keeps its lane. A prerelease goes to the lane of its pre tag (ADR 0027), its GitHub Release marked as one. No version needs to be stable first.
- Beside a `files` target, every target of the workspace has its `tag` and its first lanes; the configuration check says so where they differ. An npm and a Pages target without one keep the tags they have. A configuration without a `release` lane that starts a chain has nowhere to release files into and is refused.
- **One gate publishes the release**: every release file is there with GitHub's state `uploaded`, no rejection is recorded, and an npm sibling's version is published on the registry. The deploy job of the target × lane passes it and publishes. Where a site is the sibling, the release job does, since the `pages` job needs a published release; the deploy job then records the files' Deployment. An older version whose run was cut off before it attached the site, and is run again once a newer site is served, gets its files' release without a site build, since no lane takes that site any more. npm's own Deployment succeeds on approval as before, whatever the files do: npm serves the version, and holding it open would make drift correction move the dist-tag back.
- **Approval.** Beside an npm target, npm's approval is the lane's. Any other `files` target in a lane with `approval: true` is refused at load in the first version. The design for later is the Pages sign-off: a manual run with `target`, `version` and `lane`, before which the draft is not published.
- **The latest badge** goes to a release only where the Project claims it and no newer version of the lane is released or already published, so a file attached late to an older version never takes it. Published counts before its Deployment says `success`: a run cut off between the two, or a person who published the draft, has given the newer version the badge, and nothing would give it back.
- **An older version published late** takes no place of a newer one: its Deployment ends `inactive`, not `success`. The lane's intended release of a `files` target is therefore the highest version released there, not the newest Deployment that succeeded, as it is for npm, where a rollback is a Deployment of an older version.

### The state, and where it lives

release-kit stores nothing. The draft's assets say what is attached. The target's Deployment in the lane says the rest: it is `pending` while the release waits, with the reason in its description, and `success` once the release is published. Its payload gains two optional keys: `kind: 'files'`, which keeps it apart from a sibling's Deployment of the same workspace, and `files`, the names the version was drafted with and who builds each. A later change of the configuration therefore never changes what an older version waits for, and an older version is still found once a newer one is merged, as npm's are. Neither waits for the other.

From changeset to release:

1. A changeset names the workspace; the release pull request versions it; merging it starts the run.
2. `plan` (untagged version) → `verify` → `build` and one `files` job per runner → `publish` (npm sibling) → `release`: tag, one draft, the workflow's files attached → `deploy`.
3. Every file there: `deploy` publishes the release, Deployment `success`. Done in one run.
4. A person's file missing: Deployment `pending`, "Waiting for 1 file: …". The run succeeds; its summary and `status` print the command.
5. The person runs `release-kit attach`. It attaches the files and, once none is missing, starts the release workflow, exactly as `release-kit approve` does today (the Deployment's payload names the run, the run its workflow file).
   Beside an npm target it starts nothing before the approval: the run that `release-kit approve` starts publishes the release then. Whichever comes last, the file or the approval, starts the run that publishes. A version approved on npmjs.com is published by the next run, as without files.
6. That run's `deploy` job finds the gate open and publishes. It builds and verifies nothing, also while a person's file is still missing: the plan job sees the draft, and a release with nothing left to tag, draft or attach starts neither job, only its lane's deploy leg. So no failing build keeps npm's approval from being recorded.

The `deploy` job makes the Deployment before it publishes, so that a version is known from the first write of that job on, and reads the draft once more right before it publishes. A file of the workflow that is missing there was deleted by a person since the release job attached it: the Deployment is `pending` and the job fails, since only a run of the version's own commit builds the file again. A Deployment that failed is tried again by the next run, never forgotten. No version waits for another: the job tries each, reports what it settled and then fails with the first failure.

A file may be attached while that job runs. So for a version it found incomplete, or not published on npm, the job makes the Deployment first and only then reads the draft and npm again: it publishes where the gate is open by now, and sweeps the version where its rejection was recorded. `attach` does the two the other way round: it uploads, then looks for the Deployment, and starts the workflow where there is one. One of the two therefore always sees the other, and no complete draft is left that nobody publishes. All versions of the job, the incomplete one among them, are settled oldest first, so that the newest one published ends with the latest badge.

A draft without a Deployment is published by a run of the tagged commit alone, though a later run finds every file it knows of on it: the tagged commit may have declared more, and nothing else says so. A version keeps the lane and the tag its Deployment names, for its rejection too, whatever the configuration says since.

A version whose release was published before its workspace had the target is left alone: its files start with the next version. It is told by its release, which carries none of the declared files, and the missing Deployment. One published with every file and no Deployment is a draft that a person published while its run was cut off, and its Deployment is recorded; one published with some of the files is named in the plan, since nothing is attached to a published release. A draft published by hand before any file was on it looks like the first case, and is left alone too.

A version tagged before the target existed, but never published, has no run that builds its files, so no rerun helps: the plan says to release a new version. That holds beside npm too: a version staged before its workspace had the target can still be approved, and is then on npm, but its draft is never published.

**The target may leave the configuration while a version waits.** The Deployment of the files is the record of what the draft was made for, so an open one holds the draft whatever the configuration says now, and nothing publishes it without those files.

- Beside an npm target that stays, the version is finished from its Deployment alone, which names its lane, its tag and its files: `attach` still takes a person's file, the gate still publishes. A file of the workflow the draft lacks needs a rerun of the run that tagged the version, whose commit has the target.
- A workspace with no target left is released no more. The plan and `status` name each such version, what it lacks and the ways out: put the target back until it is released, or give it up with the manual run's `reject` input; one that npm may hold is given up on npm, for which its targets have to be back.
- No summary calls such a version published before its GitHub Release is.
- A target removed before the deploy job made the Deployment leaves no record, so the version is npm's alone from then on. A lane removed from the configuration is not read either.

### The command

```sh
release-kit attach <package>@<version> --config <path> [--file <name>]…
```

Run in a checkout of the release's tag. `--file` picks files by asset name, for a release whose files need different machines; without it, every file with `builder: 'person'` is taken. The token is `GITHUB_TOKEN`, else `gh`'s (`gitHubIdentity`); it needs `contents: write`, `deployments: read` and `actions: write`, all part of write access.

Checks, all before the first upload, each refusal naming its next step:

1. The version is this Project's `files` target at the checked-out manifest, and each `--file` is one of its files for a person.
2. The tag exists on GitHub and `HEAD` is its commit. The next step is `git fetch origin tag <tag> && git switch --detach <tag>`.
3. The checkout has no changed file and no untracked one, but for the declared files of a person themselves: a file of the workflow that lies there changed may have gone into the build. Looked at only where a file is still to be attached. Ignored files are not looked at, since built content usually is one.
4. A draft is on the tag and the version waits. Published with the file: done. Published without it, or rejected: refused, release a new version.
5. `buildScript` is run where there is one. Then the file exists, and no entry of it is older than the released commit: an older one was built from something else. What git tracks and nothing changed is left out, since check 2 proves it and a checkout gives it the current time. Each entry of `pack` counts by the newest of its other files, since a build may copy a file with the time it had. Nothing is compared where git tracks everything.
6. The files are packed, a `file` that is attached as it is copied, and each is under 2 GiB as it will be sent. What is uploaded is thus what was checked, though a later `buildScript` cleans the folder or writes the file anew.

Then each file, one after another:

- **Not there**: uploaded.
- **Half uploaded** (any state but `uploaded`): deleted, then uploaded.
- **There**: kept, and neither packed nor uploaded again. The command says when it was attached, by whom and with which digest, and that it was not compared with the build at hand: a second build rarely has the same bytes. So a rerun ends where the first run would have.

The draft is read again right before each upload, since packing and the uploads before it may take an hour: a version rejected or published meanwhile is refused then, and a file somebody else attached is kept. After each upload the digest GitHub recorded is compared with the one computed while sending; a difference deletes the asset and fails. There is no `--replace`: replacing a file on a draft a run may be publishing can publish the release without it (see "Evidence"). A wrong file is removed by a person on the draft's page while no run is in progress, and attached again.

```text
$ release-kit attach @acme/studio@1.4.0 --config packages/studio/release.config.ts
acme/studio, studio@1.4.0 at 3f9c2ab, draft; 1 of 3 files is missing.
Packing studio-1.4.0-macos-arm64.tar.gz from dist/Studio.app
Packed 2.9 GiB into 1.2 GiB (limit 2 GiB)
Uploading studio-1.4.0-macos-arm64.tar.gz: 10 % (123 MiB of 1.2 GiB, 11 MiB/s, 1m 40s left)
…
Attached studio-1.4.0-macos-arm64.tar.gz with sha256:5d41…c592, as GitHub recorded it.
Every file is attached. Started .github/workflows/release.yml on main, which publishes the release.
```

After that the person has nothing to do. Where GitHub refuses the start, the files stay attached, and the command names the workflow to run by hand; any later run publishes too.

### Uploading

The `GitHub` port's upload streams from the file over `NodeHttpClient.layerNodeHttp`, with `Content-Length` from the file's size, and hashes what it sends. It replaces the present body for npm tarballs and sites too. Instead of the 30 seconds, an upload fails once no byte has moved for 60 seconds, or once GitHub has not answered 5 minutes after the last byte; the total is not limited. A `POST` is sent once, as today: the rerun finds and clears what a cut-off upload left. Digests of artifacts are computed over a stream as well. Progress is a line per tenth.

### A job per runner

The files with `builder: { runsOn }` are built in the workflow's `files` job, beside the build job: a matrix with one leg per target and runner, whose labels count as one runner whatever their order and case, and none for a runner whose files the draft has already. Each leg re-plans like every job and builds the files of its target and runner (`release-kit job files`); the build job builds the files without a runner.

- **Nothing is written before everything is built.** `publish` needs both jobs, and `release` needs `publish`. A job skipped for want of work skips [every job behind it](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax#jobsjob_idneeds) unless their `if` holds a status check function, and `files` is skipped in every run without such files. So `publish` starts unless the run was cancelled, where the build job succeeded and the `files` job neither failed nor was cancelled. `!failure() && !cancelled()`, which `release` has, would not do there: a job that GitHub cancels at its time limit may end as cancelled and not as failed. Behind such a leg the release job does start, and fails on the missing file before its first write.
- **A failed leg leaves the others running** (`fail-fast: false`), so "Re-run failed jobs" builds only its files, and finds what the others uploaded.
- **Artifacts are named after what they hold**, the target and the runner's labels, each character GitHub may refuse written as its code point. An artifact's name is taken once per run, so the legs cannot share one, and a number of the leg would name other files once a rerun plans fewer legs. The release job downloads them by their common start, only where the plan has such files.
- **No concurrency group.** A group runs one job at a time, so legs in the Project's release group would run hour-long builds one after another. A leg needs no group: it reads the repository and writes to its own run alone. In `ReleaseSteps.tla` `Build` is in no critical section either, and only the release job must be alone. The cost is that two runs at once may build the same files twice.
- **Permissions** are the build job's without `pages: read`, which only a site's build needs: `contents: read` and `deployments: read`. A `buildScript` gets no token there either.
- **`build-timeout` and `build-setup`** hold for each leg as for the build job. A `build-setup` that differs by system reads `RUNNER_OS`.
- **No Windows runner.** release-kit does not run there. A `runsOn` with one of the labels GitHub gives Windows runners is refused as the configuration loads, and the first step of a leg refuses a runner whose labels did not say so, in a line that PowerShell and bash read alike. A program for Windows is cross-compiled on macOS or Linux.

### The builds' time, and the files on their way to the release job

GitHub cancels a job at its limit without a word, and a native build may take an hour. So the reusable workflow takes a `build-timeout` in minutes, 60 where the caller gives none, and each job that builds first tells release-kit when that is. A build script or a site's build is stopped five minutes before it, and its failure names the input; scripts that follow each other share the time. What a build prints goes to release-kit's standard error as it comes, so that a build that is stopped has shown how far it came, and standard output keeps release-kit's own answers. The wait ends with the build's own process: a helper it leaves running holds nothing up, and is stopped with the build's process group. The release job, which downloads and uploads every file, has a fixed limit of 60 minutes, since an upload that stands still ends by itself.

The build job, and each leg of the `files` job, hands its files over as a workflow artifact. GitHub's documentation says of it:

- [The upload action](https://github.com/actions/upload-artifact#readme) names no limit on the size of an artifact or of a file in it, and 500 artifacts per job. The limit that holds is the plan's [artifact storage](https://docs.github.com/en/billing/concepts/product-billing/github-actions), 500 MB on GitHub Free to 50 GB on Enterprise Cloud, shared with GitHub Packages: a file near 2 GiB is more than a small plan includes. The page says nothing of an exception for public repositories, so none is assumed.
- The action compresses what it uploads (zlib level 6) unless it is told not to. Release files are mostly compressed already, so the workflow uploads with `compression-level: 0`. The artifact drops file modes, which a packed archive keeps for its own content.
- An artifact is kept for 90 days by default; the workflow keeps it for 7, long enough to rerun a failed job, after which the whole run builds again.
- A [standard hosted runner](https://docs.github.com/en/actions/reference/runners/github-hosted-runners) has 14 GB of disk. The build job holds what was built, and each file twice for a moment, packed and handed over; the action's code streams the upload and the download, so neither writes a second copy, and the release job holds each file once. Files that sum up to several GiB beside a large build need a larger runner (`runs-on`).

### Who could publish wrong bytes

| Way in                                                    | What stops it                                                                                                                                                                                                                        |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| A stale build, another commit, local changes              | The checks 2, 3 and 5; `buildScript`, which builds at the released commit                                                                                                                                                            |
| Bytes damaged on the way, or two people uploading at once | The digest compared after each upload; one asset per name on GitHub                                                                                                                                                                  |
| A pull request from a fork                                | Its token is read-only and sees no draft; the configuration changes only through review                                                                                                                                              |
| Code of a dependency in a build                           | Build jobs hold a read-only token, which `buildScript` does not get; the release job runs no `buildScript`, only the install and the `setup` input it runs today                                                                     |
| Someone with write access attaching a file by hand        | Nothing new: they can already change the default branch. The release job's summary lists each file's size, digest and uploader before the release is final, the deploy job's once it is, and GitHub's release attestation fixes them |

What stays: nobody can prove that a file built by a person came from the commit. The summary marks such files "built by a person".

### Rejection, verification, dry runs, concurrency

- **Rejection.** With an npm sibling, npm's rejection deletes the draft, its files with it, and closes the files' Deployment; `release-kit reject` does all of it, and a rejection made on npmjs.com is recorded with the manual run's `reject` input, as without files. Once npm has published the version it can no longer be given up. A version released with a site waits for nobody, so it cannot be given up either.
  - **Alone.** A `files` target with no sibling that will never get its file is given up with the manual run's `reject` input, which records the rejection inside the lane's concurrency group and deletes the draft; `release-kit reject` refuses it and names that run, since outside the group it can race a publication.
  - **For both.** A version that is published, or that no run ever tagged, is refused. A draft a run in flight still makes of a rejected version is deleted by the next deploy job. A deploy job that read the version right before npm's rejection was recorded may still set the files' Deployment `pending` over it; the next deploy job closes it again.
- **Verification** is as for every release, once, before anything is built.
- **A dry run** builds and packs every file of the workflow, checks names and sizes, and attaches nothing.
- **No waiting job is dropped.** By default GitHub keeps [one job of a group running and one waiting](https://docs.github.com/en/actions/concepts/workflows-and-actions/concurrency) and cancels the one that waited when another comes. A version whose publish, release or deploy job was cancelled so may be unknown to every later run, and was then never released or named. So every group of the workflow has `queue: max`, which lets up to 100 jobs wait and still runs one at a time. GitHub does not promise their order, and none is needed: each job settles an older version after a newer one without moving the lane or the latest badge back.
- **Concurrency.** The release job still is the only maker of drafts, in the Project's release group; publishing and rejecting are in the target × lane group. `attach` is in no group and needs none: it never makes a draft, and release-kit never takes an attached file away, so an open gate stays open. Only a person's deletion between the deploy job's last read and its publication gets past the gate, since GitHub publishes a draft whatever it holds. Two people who attach one file at the same time have a gap of the same kind: the second takes the first's upload in progress for one that broke off, and deletes it. Where it ended in the moment before, a whole file is gone until the second's own upload ends.

### Evidence

A TLA+ sketch of this protocol (two runs, two cuts, one file from the workflow, one from a person, with and without an npm sibling) passes: no release is published incomplete, unapproved or rejected, a tag has one release, and every version ends published or rejected. It fails for each variant left out above: assets counted by name (a half-uploaded file is published), a file replaced on the draft (the release is published without it), a rejection recorded outside the group (a rejected version is published), and an unserialized release job (two drafts).

The build brought it in as a second model beside `ReleaseSteps.tla`, which keeps describing npm: `ReleaseFiles.tla` ([its README](../../packages/release-kit/tooling/models/README.md)) has the workflow's files, a person's file with `attach`, a person who deletes one, and the rejection; and the npm sibling with its approval and rejection. It found that an older version could take the latest badge from a newer one whose run was cut off before its last status, and, once a person's file was in it, from a newer one the same deploy job had just published; the rules above now rule both out. It also fails where the deploy job does not read an incomplete draft again: the last file is attached, or the version approved, and nothing publishes the release. Beside npm it also fails for a gate that does not ask npm, for an approval that publishes the draft itself, for a rejection that leaves the files' Deployment open, and for one a deploy job wrote `pending` over that no later one closes again.

With the `files` target removed while a version waits, the model fails where only the configuration is asked: npm's approval then publishes the draft without its files. It also found that the run that tagged an older version, run again once npm alone had released a newer one, took the latest badge from it.

## What is built so far

A `files` target is released with every builder: the build job, a runner of its own, and a person with `release-kit attach`; alone in its workspace, beside an npm target, or beside a Pages target, there with files of the workflow. The docs describe it for users on the page "Files" (`/release-kit/docs/targets/files`).

## What the first version builds, and what it leaves room for

| Case                                                | First version                                                             | Later, without breaking a configuration                                                                                                              |
| --------------------------------------------------- | ------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| A large folder built by one person                  | yes                                                                       | a rehearsal of `attach` before the release                                                                                                           |
| A program for several platforms, each on its runner | macOS and Linux runners                                                   | a Windows runner, once release-kit runs on Windows; until then a Windows program is cross-compiled on Linux or attached as a `file`                  |
| Files from the workflow and by hand in one release  | yes                                                                       |                                                                                                                                                      |
| Extra files on an npm release                       | yes                                                                       |                                                                                                                                                      |
| Extra files on a Pages release                      | files of the workflow                                                     | files built by a person, refused at load now: put them in a workspace of their own                                                                   |
| One file as it is; several packed                   | yes                                                                       | globs and exclusions in `pack` and `file`: `*`, `?`, `[`, `]`, `!`, `\` and braces other than `{version}` are refused now, so they can get a meaning |
| `.zip`                                              | attached as a `file` a build script made                                  | packed by release-kit: `pack` with such a name is refused now                                                                                        |
| A repository of one package; only files             | yes; it needs a `package.json` with a name and a version                  |                                                                                                                                                      |
| Prereleases                                         | yes                                                                       |                                                                                                                                                      |
| Approval of files alone                             | refused at load now                                                       | a manual run's sign-off                                                                                                                              |
| Checksum file                                       | no: GitHub shows each asset's SHA-256 and attests an immutable release    | a `checksums` key on the target, written from GitHub's digests before the gate opens                                                                 |
| Build attestations                                  | no: the release attestation covers the files' integrity, not their origin | in the jobs that build, with no key                                                                                                                  |

An entry of `pack` may later be an object (`{ path, as }`) beside the string.

**A workspace with an npm and a Pages target takes no `files` target**: it is refused at load. The three would share one release, which the site needs published in the run that makes it, while npm's approval holds it back. The files, or the site, go into a workspace of their own.

## What changes

- **Configuration**: the kind, its Schema and descriptions, its problems (one pure check each).
- **Observe**: the release files on each version's releases with their state, size and uploader; the target's Deployments, earlier versions included.
- **Plan**: a `files-planner.ts` beside `site-plan.ts`, with what to release, what waits and what is ready. The `files` matrix is a new output.
- **Steps**: `githubReleaseStep` splits into the draft and the attaching of one file; the gate is one function with the two callers named above; `publishDrafts` leaves a release with a `files` sibling to it.
- **Workflow**: a `files` job per target and runner, read-only, which `publish` also needs and `release` waits for through it ([A job per runner](#a-job-per-runner)). Every repository rewrites its copy with `release-kit workflow`.
- **Status and summary**: a section per `files` target: the lane's intended release, each version that waits, its missing files, and the command.
- **Documents**: the glossary, a docs page "Files", the workflow's and approval's pages, the `releasing` skill, a `minor` changeset.
- **Tests**: planner tables; scenarios through the shipped workflow with a cut after every write; the live upload over a real local server, with its length, a stall and a peak of memory; a packed app-like folder with links, modes and attributes.

For npm and Pages without a `files` sibling nothing changes: tags, asset names, steps, jobs, approval, dist-tags and the Deployment payloads stay as they are, and their scenarios pass unedited. Two exceptions are meant: a half-uploaded tarball or site no longer counts as attached, and a job that waits for its concurrency group is no longer cancelled by the next one.

## Considered options

- **A `files` field on every target.** Rejected: a release of files only would still need a kind, so there would be two ways to say one thing.
- **A target per file or per platform.** Rejected: targets of one workspace share a release, and each would repeat tag, lanes and feeding.
- **One `path` key, with packing decided by what is found there.** Rejected: what a configuration ships would depend on the disk, and a single program that must keep its executable bit could not be packed.
- **`builder: 'person'` as a runner label or a flag beside `runsOn`.** Rejected: a label can be anything, and two keys can contradict each other. One key follows a lane's `source`.
- **Dropping macOS metadata from archives.** Rejected on the measurement above; its cost is `._` files where such an archive is unpacked on Linux.
- **`attach` publishing the release itself.** Rejected: the gate would have a second place outside the concurrency group, and the person's machine would decide on npm's approval.
- **Waiting inside the run for the person.** Rejected by ADR 0024.

## Consequences

- A release can wait for days, and `status` shows it. A version whose npm sibling is already approved cannot be rejected any more, so its draft waits until its file is attached.
- An upload that breaks off starts again from zero, since GitHub cannot resume one.
- An archive packed on macOS is unpacked with macOS's own `tar` where a signature must hold; an unpacker that ignores its metadata can break the signature.
- A run cut off after it tagged a version and before it attached the workflow's files is finished by rerunning that run, as today: a later run is on another commit and never attaches files built from it. So is one cut off after the files were attached and before its deploy job made the Deployment, since nothing else tells a later run of the version. The release job could make the Deployment earlier only with `deployments: write`, which it does without. GitHub reruns a run [up to 30 days after it first ran](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/re-run-workflows-and-jobs), and a draft may wait longer: after that a new version is released, and the old one given up where that is still possible. Every message that names such a rerun says so.
- The build job sees no drafts, which only a token with `contents: write` lists, so it builds the files of a draft whose tag somebody deleted, and nobody needs them. Wider permissions for the job that runs the repository's own code would cost more than that build.
- A minor edit of a tracked file on the person's machine stops `attach`; a second git worktree on the tag avoids it.

## Appendix: configurations

Each is one target or one `targets` list; `name`, `lanes` and `verify` are as in any Project, shown in full once.

A large folder built by one person, in a Project of files only:

```ts
export default defineConfig({
  lanes: { prod: { approval: false, source: 'release' } },
  name: 'studio',
  targets: [
    {
      files: [{ builder: 'person', name: 'studio-{version}-macos-arm64.tar.gz', pack: ['dist/Studio.app'] }],
      kind: 'files',
      tag: 'studio@{version}',
      workspace: '@acme/studio',
    },
  ],
  verify: { workflow: 'ci.yml' },
});
```

A small file the workflow builds, attached as it is:

```ts
{ files: [{ buildScript: 'schema', file: 'dist/schema.json', name: 'schema.json' }], kind: 'files', workspace: '@acme/schema' }
```

A program for several platforms, each on its runner, with the Windows one cross-compiled:

```ts
const PLATFORMS = [
  { name: 'macos-arm64', runsOn: 'macos-26' },
  { name: 'macos-x64', runsOn: 'macos-26-intel' },
  { name: 'linux-x64', runsOn: 'ubuntu-latest' },
];

const files = [
  ...PLATFORMS.map(({ name, runsOn }) => {
    return { builder: { runsOn }, buildScript: 'compile', name: `widgets-{version}-${name}.tar.gz`, pack: ['dist/widgets', 'LICENSE'] };
  }),
  { buildScript: 'compile:windows', file: 'dist/widgets.exe', name: 'widgets-{version}-windows-x64.exe' },
];
```

Files from the workflow and by hand in one release:

```ts
files: [
  { buildScript: 'manual', file: 'dist/manual.pdf', name: 'studio-{version}-manual.pdf' },
  { builder: 'person', name: 'studio-{version}-macos-arm64.tar.gz', pack: ['dist/Studio.app'] },
];
```

An npm package with extra files on the same release (a `pages` target takes the place of `npm` the same way):

```ts
targets: [
  { kind: 'npm', workspace: '@acme/widgets' },
  {
    files: [
      { buildScript: 'sbom', file: 'dist/sbom.json', name: 'widgets-{version}-sbom.json' },
      { file: 'schema.json', name: 'schema.json' },
    ],
    kind: 'files',
    workspace: '@acme/widgets',
  },
];
```

One file under a chosen name, and several packed into one archive:

```ts
files: [
  { file: 'dist/index.umd.js', name: 'widgets.js' },
  { name: 'widgets-{version}-examples.tar.gz', pack: ['examples', 'fixtures', 'LICENSE'] },
];
```

A repository of one package: its `release.config.ts` lies at the root, and `workspace` is the root manifest's name. A prerelease adds `prerelease: 'next'` and a `next` lane, and changes nothing in `targets`.
