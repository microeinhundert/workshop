# @microeinhundert/repository-checks

This package contains the checks that only this repository needs: the Checks for its conventions, and two commands. They are not built into `@microeinhundert/workspace-checks` ([ADR 0030](../../docs/adr/0030-workspace-checks-is-a-configurable-kit.md)). The package is private.

## Usage

### The Checks

Put `REPOSITORY_CHECKS` in the `checks` of a `workspace-checks.config.ts`:

```ts
import { REPOSITORY_CHECKS } from '@microeinhundert/repository-checks';

export default { checks: [...REPOSITORY_CHECKS] };
```

The JSDoc of each `src/features/**/<name>-constructor.ts` says what its Check requires and what it cannot see.

### `commit-subject`

This command checks the subject of a commit against [the form of commits](../../docs/conventions/commits.md). With `--title` it checks the title of a pull request. It reads standard input, so a shell cannot run a title as code.

```sh
printf '%s' "$TITLE" | node packages/repository-checks/src/app/cli.ts --title
```

- Exit code 65: the subject breaks the form.
- Any other code but 0: the subject was not checked. The [`commit-msg` hook](../../docs/conventions/commits.md#the-commit-hook) then accepts the commit.

### `issues:stale`

`npm run -s issues:stale` at the root lists the open issues that look finished or abandoned, each with its reasons. The command only reads. If it cannot read GitHub, it exits with 2. It does not find an issue without checkboxes that a pull request only mentions.

## Development

The suites do not run the Checks on this repository. The task `workspace:check` of the root does. Contributors read [`AGENTS.md`](AGENTS.md).
