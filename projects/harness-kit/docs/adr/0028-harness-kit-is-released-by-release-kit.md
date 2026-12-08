# harness-kit is released by release-kit

- Status: accepted
- Date: 2026-12-08
- Issues: #1295, #1590; supersedes the workflow, the tags, the release and the rejection of [0017](0017-harness-kit-is-published-to-npm-by-trusted-publishing.md) and [0018](0018-harness-kit-releases-are-staged-and-approved.md)

## Context

ADRs 0017 and 0018 gave harness-kit a release workflow of its own: `harness-kit-release.yml` ran Changesets' repository-wide `changeset version` into one pull request on `changeset-release/main`, and once a version no `harness-kit@x.y.z` tag named reached `main`, it verified, packed and staged it on npm, tagged it and created the GitHub release, with its own scripts under `tooling/release/` and the `release:check-tag` check. A maintainer who rejected a staged version deleted its tag and release by hand.

The repository now has release-kit, a release tool driven by one configuration per Project and run by a reusable workflow (release-kit's ADRs 0020 to 0027). Its `check` refuses a pending changeset that no Project's targets ship, so while harness-kit kept its own workflow, every harness-kit changeset failed the repository's release check (#1590). Two release mechanisms for one repository also meant two answers to every question about versioning, approval and rejection.

## Decision

harness-kit is a release-kit Project. What 0017 and 0018 decided about the registry, the package name, Changesets, staging and a maintainer's two-factor approval holds; how it is carried out is release-kit's.

- **The Project.** [`release.config.ts`](../../packages/harness-kit/release.config.ts) in the kit's folder: one npm target, `@microeinhundert/harness-kit`, packed with [`tooling/pack/npm-readme.md`](../../packages/harness-kit/tooling/pack/npm-readme.md) as its README, a `prod` lane (under `latest`) and a `next` lane (under `next`, for a prerelease train), both with approval, and CI's `ci.yml` as the verification. Its target ignores the kit's `tests/`, `docs/` and `README.md`, which never reach the tarball, so a change to them needs no changeset.
- **The workflow.** `.github/workflows/harness-kit-release.yml` keeps its name, so the trusted publisher on npm still names it, and becomes a thin caller of `release-kit.yml` with the kit's configuration and a `setup` that builds release-kit and the kit. The kit's own release scripts, `tooling/release/` and `release:check-tag`, are deleted.
- **The tags.** Every version is still tagged `harness-kit@<version>` (the target's `tag` template), so the tags of 1.0.0 to 1.1.1 are the target's history and the next release follows them.
- **The release pull request.** release-kit versions the kit's changesets alone, on `changeset-release/harness-kit`; the pull request on `changeset-release/main` is closed by a maintainer.
- **The release.** The version is staged on npm, tagged and given a draft GitHub release; the first run that sees it published after a maintainer's approval publishes the release.
- **A rejected version.** `release-kit reject`, or a manual run's `reject` input after a rejection on npmjs.com, records it and deletes the draft release; the tag stays, and the version is never staged again. Nothing is deleted by hand.

## Considered options

- **Keep the kit's own workflow and teach release-kit's `check` to ignore its changesets.** Rejected: the repository would keep two release mechanisms, and `check` would stop catching a changeset no release consumes.
- **A new workflow file named after release-kit.** Rejected: npm's trusted publisher names the workflow file, so a new name would need a new trusted publisher for no gain.

## Consequences

- A harness-kit changeset no longer fails the repository's release check, and every Project is released and rejected the same way.
- The first run releases the manifest's version, 1.1.2, if no tag names it and npm lacks it; a version already staged by the old workflow is approved or rejected on npmjs.com first.
- Rejecting a version leaves its tag, unlike 0018's rule: release-kit reads the tag and the recorded rejection as reasons never to stage that version again.
- The release workflow stages with the repository secret `NPM_TOKEN` until npm's trusted publisher for the kit names `harness-kit-release.yml` with no environment and "Allow npm dist-tag" on; the `npm` environment and its token are then deleted.
