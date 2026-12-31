# Files are a target kind, and the draft release says which of them are missing

- Status: accepted
- Date: 2026-12-27
- Issue: #3008

## Context

A Project may ship files beside or instead of npm packages and Pages sites: a program built for several platforms, a schema beside a package, a large folder that only one person's machine can build. GitHub Releases are where they belong. Immutable releases stay on (`setup` turns them on), so a release holds every file before it is published and nothing changes afterwards.

Decided with the owner before this design: files are declared in `release.config.ts` and versioned like every target; the workflow attaches what it can build and one command run by a person attaches the rest; the release stays a draft until every declared file is there, and the next run publishes it; no self-hosted runner is needed.

What the platforms say:

- **GitHub's limits**: a file is [under 2 GiB](https://docs.github.com/en/repositories/releasing-projects-on-github/about-releases), a release holds up to 1000, a second asset of a name is refused, special characters in a name are changed on upload, and only a token with push access sees drafts. An upload that broke off may leave [an empty asset with a state of `starter`](https://docs.github.com/en/rest/releases/assets#upload-a-release-asset).
- **Uploads need a length.** GitHub requires `Content-Length`, while `fetch` sends a stream in chunks without it. Reading the file into memory instead peaked at 4.4 GB for 1 GiB; streaming over `@effect/platform-node`'s own client, with the length, at 430 MB.
- **macOS keeps the signature of a script or a data file in extended attributes.** A signed app with such a file verified after a plain `tar` round trip and failed with "code object is not signed at all" with `COPYFILE_DISABLE=1`, with or without `--no-mac-metadata` or `--no-xattrs`.
- **Workflow artifacts** count against the plan's [artifact storage](https://docs.github.com/en/billing/concepts/product-billing/github-actions), 500 MB on GitHub Free to 50 GB on Enterprise Cloud, so a file near 2 GiB is more than a small plan includes. A [standard hosted runner](https://docs.github.com/en/actions/reference/runners/github-hosted-runners) has 14 GB of disk, and the build job holds each file twice for a moment: several GiB of files need a larger runner (`runs-on`).

## Decision

### A target kind, `files`

A `files` target ships a workspace's **release files** as assets of its version's GitHub Release: alone, or beside an `npm` or a `pages` target of the same workspace, whose release they join.

- **A file is identified by its asset name**, so names that GitHub would change or that differ only in case are refused.
- **`file` or `pack`, written out.** `file` attaches one file as it is, `pack` packs files and folders into a `.tar.gz`. What an archive would lose, damage or break on another machine without an error (a link that leaves it, a socket, a `._` name, an entry with no file in it) is refused. Links, modes, extended attributes and so signatures stay; the packer's name does not.
- **`builder` says where a file is built**: the build job, a runner of its own (`{ runsOn }`), or a person's machine (`'person'`).
- **`buildScript` is a script of the manifest and no task of a task runner**, since a repository of one package need not have one.
- **No Windows runner**, since release-kit runs on macOS and Linux only. A Windows program is cross-compiled there, or attached as a `file`.

### Lanes and approval

- A `files` target carries `release` lanes without `after`: a published file has a fixed address and no pointer to move, so there is nothing to promote, roll back or preview. Its lane's intended release is the highest version released there, not the newest Deployment.
- Beside an npm target, the files go to the lane of its version, and npm's approval is the lane's. Any other `files` target in a lane with `approval: true` is refused in the first version.
- A workspace with an npm and a Pages target takes no `files` target: the three would share one release, which the site needs published in the run that makes it while npm's approval holds it back.

### One gate publishes the release

Every release file is there in the state `uploaded`, no rejection is recorded, and an npm sibling's version is published on the registry. The deploy job of the target and lane passes the gate; beside a site the release job does, since the `pages` job needs a published release. npm's own Deployment succeeds on approval whatever the files do: npm serves the version, and holding it open would make drift correction move the dist-tag back.

### The state

release-kit stores nothing. The draft's assets say what is attached, and the files' Deployment says the rest: `pending` while the release waits, `success` once it is published, with the names of the files the version was drafted with and who builds each in its payload.

- **The Deployment, not the configuration, says what a version waits for.** So a later change of the configuration, the removal of the target included, never publishes an older version without its files, and never keeps it from being found.
- **The deploy job makes the Deployment, then reads the draft and npm again; `attach` uploads, then looks for the Deployment.** One of the two therefore always sees the other, and no complete draft is left that nobody publishes.
- **A newer version keeps the latest badge from its publication on**, not from its Deployment's `success`, since a run cut off between the two would lose it for good.
- **A version of the workspace from before it had the target** is left alone where it was published. Where it was tagged and never published, no run builds its files: a new version is released.

### `release-kit attach`

A person runs it in a checkout of the release's tag. It checks everything before the first upload: the tag, `HEAD`, a clean checkout, a draft that still waits, a build no older than the released commit, the size. A file that is there whole is kept and never replaced, since replacing one on a draft that a run may be publishing can publish the release without it; a wrong file is deleted by a person on the draft's page. Once no file is missing it starts the release workflow, as `release-kit approve` does. It publishes nothing itself.

### The jobs

- Files of a named runner are built in the `files` job, one leg per target and runner. Nothing is staged or tagged before every one of them is built. The legs are in no concurrency group: they write to their own run alone, and in one they would build one after another.
- A build job holds a read-only token, which a `buildScript` does not get, and the release job runs no `buildScript`. So no code of a dependency can write to the release.
- A build is stopped five minutes before GitHub's limit (`build-timeout`), since GitHub cancels a job without a word.
- Every concurrency group has `queue: max`. By default GitHub cancels a waiting job when another comes, and a version whose job was cancelled so may be unknown to every later run.

### Rejection

Beside npm, npm's rejection gives the files up too. Files alone are given up with the manual run's `reject` input, which records it inside the lane's concurrency group: `release-kit reject` refuses it, since outside the group it can race a publication. A published version cannot be given up, nor one released with a site.

### What nobody can prove

That a file a person built came from the commit. The summary marks such files "built by a person" and lists each file's size, digest and uploader before the release is final. Anyone with write access can attach a file by hand, as they can already change the default branch.

## Evidence

A TLA+ model of the protocol, [`ReleaseFiles.tla`](../../packages/release-kit/tooling/models/README.md), holds the rules above and fails for each variant without one of them.

## Left for later, refused now

Each is refused as the configuration loads, so it can get a meaning without breaking one: globs in `file` and `pack`, packing a `.zip`, a person's file beside a Pages target, the approval of files alone (a manual run's sign-off, as for Pages), a Windows runner. There is no checksum file and no build attestation: GitHub shows each asset's SHA-256 and attests an immutable release.

## Considered options

- **A `files` field on every target.** Rejected: a release of files only would still need a kind, so there would be two ways to say one thing.
- **A target per file or per platform.** Rejected: targets of one workspace share a release, and each would repeat tag, lanes and feeding.
- **One `path` key, with packing decided by what is found there.** Rejected: what a configuration ships would depend on the disk, and a single program that must keep its executable bit could not be packed.
- **`builder: 'person'` as a runner label or a flag beside `runsOn`.** Rejected: a label can be anything, and two keys can contradict each other.
- **Dropping macOS metadata from archives.** Rejected on the measurement above; its cost is `._` files where such an archive is unpacked on Linux.
- **`attach` publishing the release itself.** Rejected: the gate would have a second place outside the concurrency group, and the person's machine would decide on npm's approval.
- **`deployments: write` for the release job, or a build job that sees drafts.** Rejected: a wider token for the jobs that run the repository's own code costs more than the rerun or the spare build it saves.
- **Waiting inside the run for the person.** Rejected by [ADR 0024](0024-plan-from-one-snapshot-and-act-through-check-then-act-steps.md).

## Consequences

- A release can wait for days, and `status` shows it. A version whose npm sibling is already approved cannot be rejected any more, so its draft waits until its file is attached.
- An upload that breaks off starts again from zero, since GitHub cannot resume one.
- An archive packed on macOS is unpacked with macOS's own `tar` where a signature must hold. Packing needs bsdtar 3.6 or newer there (macOS 15.4), since an older one writes files with holes in a form other tools unpack wrongly.
- A run cut off before its deploy job made the Deployment is finished only by rerunning that run, since a later one is on another commit and never attaches files built from it. GitHub reruns a run [up to 30 days after it first ran](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/re-run-workflows-and-jobs); after that a new version is released.
- Two residuals stay. A file that a person deletes between the deploy job's last read and its publication is missing from the release, since GitHub publishes a draft whatever it holds. Where two people attach one file at the same moment, the second may delete the first's, and it is gone until the second's own upload ends.
