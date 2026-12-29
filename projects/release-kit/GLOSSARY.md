# release-kit

The terms of release-kit, which releases a Project's targets into its lanes from GitHub Actions: the package (`projects/release-kit/packages/release-kit`, `@microeinhundert/release-kit`) and its decisions ([`docs/adr/`](docs/adr/)).

## Language

**Approval**:
A person's sign-off that a deployment to a lane waits for. The lane requires it, and the target carries it out: npm holds the version until you approve it with two-factor authentication, or GitHub asks the reviewers of an environment.
_Avoid_: Review, sign-off gate

Where reviewers are unavailable, a manual run carries it out.

**Artifact**:
What a release ships, built once and never changed: a tarball, an image, a site build, a release file.
_Avoid_: Build output, bundle
_In the docs_: left out

**Attach**:
Put a release file on its version's draft GitHub Release, which the workflow does for the files it builds and a person for the others. An attached file is never replaced.
_Avoid_: Upload (the transfer alone), add
_In the docs_: left out

**Awaiting approval**:
A release deployed toward a lane whose approval has been neither given nor refused; neither failed nor current.
_Avoid_: Pending, stuck

**Builder**:
Where a release file is built: the workflow's build job, a job of its own on a named runner, or a person's machine.
_Avoid_: Platform, host
_In the docs_: left out

**Current release**:
The release a lane points to for a target, read from where the target ships: the version npm's dist-tag names, for one.
_Avoid_: Live version, deployed version

**Dependency update**:
A change to one file that only raises versions: of dependencies a workspace's manifest already names, or of actions a workflow already uses. It needs no changeset and ships with the next release; whoever made it does not matter.
_Avoid_: Bump (a changeset's patch, minor or major), Dependabot change

**Deployment**:
Pointing a lane at a published release. A rollback is a deployment of a release that already exists. GitHub keeps a record of each one, which it calls a Deployment too.
_Avoid_: Deploy (as build)
_In the docs_: left out

A promotion is a deployment of an existing release too.

**Drift**:
A lane whose current release differs from its intended release.
_Avoid_: Mismatch, regression

**Feeding workspace**:
A workspace whose changes reach a target's artifact: the target's own workspace, the workspaces it bundles (`bundles`), the runtime dependencies of both, and for an assembler its dependents (`includeDependents`). A change to one needs a changeset covering the target, unless it is a dependency update.
_Avoid_: Affected package
_In the docs_: left out

**Follow-on release**:
A release of a target made because a target it follows (`follows`), in another Project, released; no person writes its changeset.
_Avoid_: Cascade, dependent release

**Intended release**:
The release you last deployed to a lane, for one target. For files, which are never rolled back, it is the highest version released there.
_Avoid_: Pinned release, desired version

It is read from the lane's newest successful Deployment.

**Lane**:
A named stream of releases, such as `prod` or `staging`, that every target ships to in its own way: npm points a dist-tag at the version, GitHub Pages gets a deployment. A lane is not a dist-tag or a GitHub environment; those are how one target carries out a lane.
_Avoid_: Channel, environment, dist-tag

**Lane instance**:
One copy of a pull-request lane, for one pull request (`pr-<number>`), torn down when it closes.
_Avoid_: Preview environment
_In the docs_: left out

**Lane source**:
What starts releases into a lane: versioned releases (`release`), pushes to a branch (`push`), pull requests (`pull_request`) or manual runs (`dispatch`). A lane has exactly one; snapshot lanes are never promoted into a release lane.
_Avoid_: Trigger
_In the docs_: left out

**Prerelease train**:
A Project's run of prereleases under one pre tag (its configuration's `prerelease`), from the change that starts it to the next stable release; every target of the Project is in it.
_Avoid_: Pre mode (Changesets' mechanism), beta channel (a lane)

**Project**:
A set of targets and lanes declared in one `release.config.ts` and released by one workflow. A single-package repository is one Project.
_Avoid_: Repository project, product
_In the docs_: with a capital

A Project is not a project of this repository: the docs deploy, for one, is a Project rooted at the docs shell that spans every project of the repository.

**Promotion**:
Deploying a release already current on one lane to the next lane of its chain (`after`): the same artifact, behind the next lane's approval.
_Avoid_: Rebuild
_In the docs_: left out

**Publishing**:
Making a release's artifact available at a version that cannot be changed afterwards.
_Avoid_: Deploying, pushing
_In the docs_: left out

**Rejected**:
A release whose approval was refused; final for that lane, and its version is never reused.
_Avoid_: Cancelled, failed

**Release**:
One target at one version. The targets of one workspace share the version, with one tag and one GitHub Release that covers all of them.
_Avoid_: Release as a batch (a batch is a release plan)
_In the docs_: left out

Every target's workspace carries a Changesets version.

**Release file**:
A file a `files` target attaches to its version's GitHub Release under a name you declare: one file of the workspace as it is, or an archive packed from its files and folders.
_Avoid_: Asset (GitHub's word for anything attached to a release, a tarball or site build included), download

**Release plan**:
The releases one run will make. Each run works it out anew from your changesets and from what is released already, and stores nothing.
_Avoid_: Release batch, manifest

What is released already is durable state: manifests, tags, registries, GitHub Releases and Deployments.

**Release pull request**:
The pull request that applies the versions and changelogs of a Project's pending changesets, one per Project; merging it starts the releases.
_Avoid_: Version PR

**Rollback**:
A deployment of a release older than a lane's current release.
_Avoid_: Revert, undo

It is a direction, not a separate operation.

**Snapshot release**:
A release at a snapshot version, deployed to a preview or staging lane without passing the release pull request; it gets no tag and no GitHub Release.
_Avoid_: Canary, nightly
_In the docs_: left out

**Target**:
One workspace shipped one way; its `kind` says how (`npm`, `pages` or `files`). A workspace can have several targets.
_Avoid_: Package, deliverable

A target may decline a lane it cannot carry. The kinds `worker` and `container` come later.

**Teardown**:
Ending a lane instance: removing what its deployments created on each platform and marking its Deployments inactive.
_Avoid_: Cleanup, undeploy
_In the docs_: left out

**Waiting for files**:
A release that is tagged but still lacks a release file; its GitHub Release stays a draft until every file is attached.
_Avoid_: Incomplete, pending
