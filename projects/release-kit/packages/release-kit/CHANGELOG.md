# @microeinhundert/release-kit

## 0.1.0

### Minor Changes

- The first release: `release-kit` releases a Project, the targets and lanes one `release.config.ts` declares, from GitHub Actions through its reusable workflow. It versions the Project's pending changesets in a release pull request of its own, verifies, builds and stages each npm version for a maintainer's two-factor approval (`release-kit approve`, `release-kit reject`), tags it and drafts its GitHub Release, and deploys it into its lanes by moving their dist-tags, correcting drift and promoting along `after` chains. It also releases GitHub Pages sites from their GitHub Release asset, starts follow-on releases, runs prerelease trains, checks every pull request for a missing changeset (`release-kit check`), and makes and reports the GitHub settings a Project's lanes need (`release-kit setup`, `release-kit status`).

### Patch Changes

- 98eeb6e: A release of a scoped npm package that was never published gets past planning: npmjs.org answers an anonymous read of its dist-tags with 401, which release-kit now reads as no dist-tags when the package itself is not on the registry.
- a8b6399: `setup`, `plan` and `status` read the secrets of a repository a person owns, where GitHub used to refuse them with a 422 because release-kit also listed an organization's secrets the repository has none of.
- a8b6399: `setup` creates the environments of lanes without reviewers in a private repository off GitHub Enterprise, where GitHub used to refuse them with a 422 about the required reviewers rule.
- 2c0f408: A release whose version npm already holds as staged gets past `Publish` and `release`: npm records a staged version's tarball, not its commit, so release-kit now counts it as this release's when its `shasum` is the tarball the run built, or, in a job without the build, when the release's tag is on the released commit. The reusable workflow's release job now reads `NPM_TOKEN` too, to list the staged versions.
