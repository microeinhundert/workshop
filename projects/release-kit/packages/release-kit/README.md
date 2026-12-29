# @microeinhundert/release-kit

This package releases the targets of a Project from GitHub Actions: npm packages, a GitHub Pages site, and files on a GitHub Release. You describe each Project in one `release.config.ts`. The package is published to npm.

- It plans every run from what Changesets, git, npm and GitHub contain. It keeps no state of its own.
- Each step checks before it writes, so you can repeat a run safely.

## Usage

You need macOS or Linux, Node.js 26 or later, and a repository that uses npm workspaces. The root `package.json` needs `"type": "module"`. Install the package and Changesets as development dependencies:

```sh
npm install --save-dev --save-exact @microeinhundert/release-kit@0.4.1 @changesets/cli
```

1. Describe the Project in `release.config.ts`:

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

2. Write the reusable workflow into the repository with `npx release-kit workflow`.
3. Call that workflow from a short workflow of your own, on a push and on a manual run.
4. As an administrator of the repository, run `npx release-kit setup --config release.config.ts`. Run it again after every change to the lanes or targets.

Every failure prints its message and a `Fix:` line, and exits with 1.

## Documentation

The [documentation site](https://microeinhundert.com/release-kit/) has the guides and the reference. [Get started](https://microeinhundert.com/release-kit/docs/getting-started) takes you from an empty folder to a passing check, without an account. The reference lists every command and configuration key.

## Reference

Each command has `--help`:

| Command                                                  | What it does                                                                                                                         |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `release-kit plan --config <path>`                       | Prints what a run would release, as JSON. Checks that the changesets of the Project belong to it.                                    |
| `release-kit check --base <ref>`                         | Checks a pull request for the whole repository.                                                                                      |
| `release-kit workflow`                                   | Writes the reusable workflow of the installed version to `.github/workflows/release-kit.yml`. Needs no token.                        |
| `release-kit setup --config <path>`                      | Makes the GitHub settings that the lanes of the Project need. You can repeat it safely.                                              |
| `release-kit status --config <path>`                     | Shows the lanes, the versions that wait for approval or files, and the settings that changed. Writes nothing.                        |
| `release-kit release-pr --config <path>`                 | Opens or updates the release pull request of the Project on `changeset-release/<name>`. The reusable workflow runs it on a push.     |
| `release-kit approve`, `reject`, `deploy`                | Lets a maintainer decide a staged version and move a lane.                                                                           |
| `release-kit attach --config <path> <package>@<version>` | Builds, packs and attaches the release files that only the machine of a person can build. Run it in a checkout of the version's tag. |
| `release-kit job <stage>`                                | Runs one job of the reusable workflow. Do not run it by hand.                                                                        |

`release-kit check` fails on:

- a missing or old copy of the reusable workflow;
- a changeset that no Project can release;
- a target that changed since `<ref>` without a changeset for the change.

A change that only raises versions needs no changeset and ships with the next release. This applies to dependencies that a `package.json` already names and to actions that a workflow already uses. A repository without a `release.config.ts` passes.

The library exports `defineConfig` and the types of the configuration.

## License

[MIT](LICENSE). The license does not cover the rest of this repository.
