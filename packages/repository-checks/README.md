# @microeinhundert/repository-checks

This repository's own checks: the Checks that encode its conventions, which ADR 0030 keeps out of the built-ins of `@microeinhundert/workspace-checks`, and two commands. The package is private and never published.

## Usage

### The Checks

`REPOSITORY_CHECKS` is the list to place in the `checks` of a `workspace-checks.config.ts`. The JSDoc of each `src/features/**/<name>-constructor.ts` says what its Check holds the repository to and what it cannot see.

```ts
import { REPOSITORY_CHECKS } from '@microeinhundert/repository-checks';

export default { checks: [...REPOSITORY_CHECKS] };
```

### `commit-subject`

Checks a commit's subject, or with `--title` a pull request's title, against [the form of commits](../../docs/conventions/commits.md). It reads standard input, so no shell takes a title for code.

```sh
printf '%s' "$TITLE" | node packages/repository-checks/src/app/cli.ts --title
```

It exits with 65 where the subject breaks the form. Any other code but 0 means that the subject was not checked, and the [`commit-msg` hook](../../docs/conventions/commits.md#the-commit-hook) then lets the commit through.

### `issues:stale`

`npm run -s issues:stale` at the root lists the open issues that look finished or left behind, each with its reasons. It only reads, and exits with 2 where GitHub cannot be read. It cannot see an issue without boxes that a pull request names in passing alone.

## Development

The root's `workspace:check` task runs the Checks over this repository; no suite does. Contributor notes are in [`AGENTS.md`](AGENTS.md).
