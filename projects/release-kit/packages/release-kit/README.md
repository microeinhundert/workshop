# @microeinhundert/release-kit

Releases a Project's targets (npm packages, a GitHub Pages site, files on a GitHub Release) into its lanes from GitHub Actions, driven by one `release.config.ts` per Project. It plans every run from what Changesets, git, npm and GitHub hold, acts through steps that check before they write and keeps no state of its own. It is a published package: the `release-kit` command line, which a reusable workflow runs, and a library entry that exports `defineConfig` and the configuration's types.

## Usage

It installs on macOS and Linux only. Install it as a development dependency of a repository that uses npm workspaces and Changesets, and check that it runs:

```sh
npm install --save-dev @microeinhundert/release-kit@0.4.1
npx release-kit --version
```

Describe the Project in `release.config.ts`:

```ts
import { defineConfig } from '@microeinhundert/release-kit';

export default defineConfig({
  lanes: {
    prod: { approval: true, source: 'release' },
  },
  name: 'widgets',
  targets: [{ kind: 'npm', workspace: '@acme/widgets' }],
  verify: { workflow: 'ci.yml' },
});
```

Then write the reusable workflow into the repository with `npx release-kit workflow`, call it from a thin workflow of your own on a push and on a manual run, and run `release-kit setup --config release.config.ts` as a repository admin, again after every change to the lanes or targets. Every failure prints its message and a `Fix:` line and exits with 1.

## Documentation

The guides (installation, a first release, targets, approval, prerelease trains, operating and troubleshooting) and the generated reference of every command and configuration key are at <https://microeinhundert.com/release-kit/>.

## Reference

The commands, each with `--help`:

- `release-kit plan --config <path>` prints what a run would release as JSON and checks that the Project's changesets belong to it.
- `release-kit check --base <ref>` is the repository-wide pull request check: it fails on a missing or outdated copy of the reusable workflow, on changesets no Project can release, and on a target whose changes since `<ref>` have no changeset covering them. A change that only raises versions of dependencies a `package.json` already names, or of actions a workflow already uses, needs no changeset: it ships with the next release. A repository without a `release.config.ts` passes.
- `release-kit workflow` writes the reusable workflow the installed version ships to `.github/workflows/release-kit.yml`, needing no token.
- `release-kit setup --config <path>` makes the GitHub settings the Project's lanes need and repeats safely.
- `release-kit status --config <path>` reads the lanes, the versions awaiting approval or waiting for files and the settings that drifted, and writes nothing.
- `release-kit release-pr --config <path>` opens or updates the Project's release pull request on `changeset-release/<name>`; the reusable workflow runs it on a push.
- `release-kit approve`, `reject` and `deploy` are a maintainer's commands for a staged version and for moving a lane.
- `release-kit attach --config <path> <package>@<version>` builds, packs and attaches the release files that only a person's machine can build, in a checkout of the version's tag.
- `release-kit job <stage>` are the jobs of the reusable workflow; run them through it, not by hand.

The library exports `defineConfig` and the configuration's types.

## License

[MIT](LICENSE). The package on npm carries the same license; the rest of this repository is not covered by it.
