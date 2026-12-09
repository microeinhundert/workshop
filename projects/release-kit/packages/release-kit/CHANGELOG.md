# @microeinhundert/release-kit

## 0.1.0

### Minor Changes

- The first release: `release-kit` releases a Project, the targets and lanes one `release.config.ts` declares, from GitHub Actions through its reusable workflow. It versions the Project's pending changesets in a release pull request of its own, verifies, builds and stages each npm version for a maintainer's two-factor approval (`release-kit approve`, `release-kit reject`), tags it and drafts its GitHub Release, and deploys it into its lanes by moving their dist-tags, correcting drift and promoting along `after` chains. It also releases GitHub Pages sites from their GitHub Release asset, starts follow-on releases, runs prerelease trains, checks every pull request for a missing changeset (`release-kit check`), and makes and reports the GitHub settings a Project's lanes need (`release-kit setup`, `release-kit status`).
