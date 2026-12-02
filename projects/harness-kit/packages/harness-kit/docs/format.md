# Formatting

Part of the [`@microeinhundert/harness-kit` documentation](../README.md); paths are relative to the package, `projects/harness-kit/packages/harness-kit/`.

**In short:** `format-on-edit` runs the project's formatter on the one file an edit changed, right after the edit. It never blocks: a missing or slow formatter only leaves a note.

## An edited file is formatted, and a formatter never blocks

The constructor `format-on-edit` (P10, its rule `format-on-edit-rule.ts`, listed in `BUILT_IN_CONSTRUCTORS`) formats the one file an `Edit`, `MultiEdit` or `Write` changed: `{ "use": "format-on-edit", "id": "format", "options": { "formatters": [{ "preset": "standardrb" }, { "preset": "rubocop" }, { "glob": "**/*.ts", "run": ["node_modules/.bin/prettier", "--write", "{file}"] }], "deadlineMillis": 10000 } }`.

- **The first formatter that takes the file runs**: its `glob` (one or a list, relative to the folder the Policy works in, `PolicyRoot`) matches the file, and that folder holds its `whenFile`, if it names one. A written-out formatter's `run` is a program and its arguments, one of which holds `{file}`, the file's absolute path (a command without it is refused, so no formatter runs on the whole repository); `wrapIf: { file, prefix }` puts the prefix before the command where the folder holds that file; `missingHint` is what the note says to do when the program is missing.
- **Presets** (`{ "preset": … }`, whose `glob` and `whenFile` an entry may replace): `prettier` (`node_modules/.bin/prettier --write --ignore-unknown --log-level warn`, every file), `biome` (`node_modules/.bin/biome format --write`, where `biome.json` is), `oxfmt` (`node_modules/.bin/oxfmt --write`, which reads only oxfmt's own configuration file, `.oxfmtrc.json` or `.oxfmtrc.jsonc`, and not the `fmt` block of a Vite+ `vite.config.ts`: a project formatted with `vp fmt`, as this repository is, writes out a formatter that runs `vp fmt` instead, or its edits are formatted with oxfmt's defaults), `standardrb` (`standardrb --fix`, where `.standard.yml` is) and `rubocop` (`rubocop --autocorrect`, where `.rubocop.yml` is) on Ruby files, both behind `bundle exec` only where a `Gemfile.lock` is, `gofmt` (`gofmt -w`) on Go files and `ruff` (`ruff format`) on Python files.
- **Only inside the folder**: a file that is no regular file, is missing, or lies outside the folder the Policy works in, a link out of it included (both are compared where the file system puts them), is left alone without a word. The formatter runs in that folder, with the hook's `PATH`.
- **It never blocks**: it allows every call and formats once the call is answered (`afterVerdict`), so `harness-kit explain` formats nothing. What the formatter prints and its exit code are ignored; a program that is missing (a path such as `node_modules/.bin/prettier` relative to the folder, any other name looked up on `PATH`), a formatter that cannot be started and one that outlasts `deadlineMillis` (10 seconds; the Policy's timeout is 3 seconds longer) leave a skip note on standard error (`format-on-edit: bundle is not on PATH, so the edited file was not formatted; …`). It fails open, and no change of its options loosens a guardrail.
- **Finding the program** is `findProgram`: a program path below `node_modules/` is looked up in each module folder of the project's package manager (pnpm's `node_modules/.pnpm/node_modules` too), and `{install}` in a `missingHint` (the Node presets' "run {install}; a fresh worktree has no node_modules") is its install command, or, where the manager cannot be named, "the project's install command" with the reason.

## Where it lives

Paths are relative to `projects/harness-kit/packages/harness-kit/`.

| What             | Where                  |
| ---------------- | ---------------------- |
| `format-on-edit` | `src/features/format/` |

### Files named on this page

| Symbol                  | File                                                    |
| ----------------------- | ------------------------------------------------------- |
| `BUILT_IN_CONSTRUCTORS` | `src/features/format/lib/format-on-edit-constructor.ts` |
| —                       | `src/features/format/model/formatter.ts`                |
| `findProgram`           | `src/features/format/api/formatter-program.ts`          |
