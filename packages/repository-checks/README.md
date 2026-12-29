# @microeinhundert/repository-checks

This package contains the checks that only this repository needs: the Checks for its conventions, and the command line `repository-checks`. They are not built into `@microeinhundert/workspace-checks`, because other repositories use that package. The package is private.

## Usage

### The Checks

Put `REPOSITORY_CHECKS` in the `checks` of a `workspace-checks.config.ts`:

```ts
import { REPOSITORY_CHECKS } from '@microeinhundert/repository-checks';

export default { checks: [...REPOSITORY_CHECKS] };
```

The JSDoc of each `src/features/**/<name>-constructor.ts` says what its Check requires and what it cannot see.

### `repository-checks commit-subject`

This command checks the subject of a commit against [the form of commits](../../docs/conventions/commits.md). With `--title` it checks the title of a pull request. It reads standard input, so a shell cannot run a title as code.

```sh
printf '%s' "$TITLE" | npx --no-install repository-checks commit-subject --title
```

- Exit code 65: the subject breaks the form.
- Any other code but 0: the subject was not checked. The [`commit-msg` hook](../../docs/conventions/commits.md#the-commit-hook) then accepts the commit.

### `repository-checks merged-branches`

This command lists each branch that a pull request merged into `main`. With `--delete` it deletes them. A branch stays if a pull request is open on it, or if it has commits that were not merged. The command does not see a branch that was merged without a pull request. A [daily workflow](../../.github/workflows/merged-branches.yml) runs it.

### `repository-checks screenshots`

This command shows screenshots in the "Artifacts" tab of a pull request, without a commit. Put them into a folder of their own, and name each pair `before-<what>.png` and `after-<what>.png`. Each pair becomes one artifact. If you run the command again, it replaces the artifacts with the same names.

```sh
npx --no-install repository-checks screenshots <folder> <pull-request>
```

- To see the tab, turn on "Pull Request Artifacts" under "Feature preview" in the menu of your GitHub account.
- If GitHub refuses a pair because it is too large, take the screenshot of a shorter part of the page.

### `repository-checks stale-issues`

`npm run -s issues:stale` at the root lists the open issues that look finished or abandoned, each with its reasons. The command only reads. If it cannot read GitHub, it exits with 2. It does not find an issue without checkboxes that a pull request only mentions.

### `repository-checks web-links`

`npm run -s links:web` at the root asks every web page that a document links to. It exits with 1 if a page is gone (404 or 410), and it lists the places that link to it. It also lists each page that refused the request or did not answer. Look at those by hand, because many sites refuse a program. The [weekly audit](../../.github/workflows/audit.yml) runs it.

## Development

The suites do not run the Checks on this repository. The task `workspace:check` of the root does. Contributors read [`AGENTS.md`](AGENTS.md).
