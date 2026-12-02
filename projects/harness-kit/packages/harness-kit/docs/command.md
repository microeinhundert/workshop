# Command tables

Part of the [`@microeinhundert/harness-kit` documentation](../README.md); paths are relative to the package, `projects/harness-kit/packages/harness-kit/`.

**In short:** `command-policy` checks every Bash command line against a **command table**: lists of allowed, denied and local commands, production contexts, and refused arguments. It reads the line the way the shell would, so a command hidden behind `sudo`, `sh -c` or a pipe is still checked, and it refuses when it cannot decide.

## A command table guards any command line

The constructor `command-policy` (P4) screens every Bash command line before it runs against a command table (`CommandTableSchema`), and allows every other call: `{ "use": "command-policy", "id": "kubectl", "options": { "preset": "kubectl" }, "override": { "allowFile": "~/.config/harness/allow.txt" } }`. It fails closed unless the entry says otherwise.

- **What a table screens**: the commands of its `tool` (by the last segment of the program, or an `aliases` name, after a `launchers` word sequence such as `bundle exec`), read through `@microeinhundert/harness-kit-shell-syntax`'s `invocations` (a command's words, its program's name and a pipe's commands through `src/shared/model/command-words.ts`, which every Policy that reads commands shares), so a command behind `sudo`, `sh -c`, a pipe into a shell or a heredoc a shell reads is screened and a quoted mention is not. A command's words are its arguments without options: `globalValueFlags` (and the context flag) take the next word, every other `-` word stands alone. `subcommandAliases` expand a first word (`kl` for `k8s logs`) and `subcommandPrefix` (`k8s`) must open the words, or the command is not the table's. A table without a `tool` screens every command, its program first: `{ "agentTypes": ["verifier"], "allow": ["npm test", "git status"], "default": "deny" }` is an allow-list for one agent type.
- **Lists**: `local`, `deny` and `allow` items match as a prefix of the words (`rollout status`; `*` matches every command); each list, `production` included, is written inline or as `{ "file": … }`, one item per line with `#` comments (`listLines`), relative to the Policy's root or in the home folder (`~/`). A list file that cannot be read fails the Policy, which its fail mode answers. `production` holds regular expressions: written ones are checked when the configuration loads (`ProductionListSchema`), and a list file's lines when it is read, a bad one failing the Policy with `ProductionListInvalid`, which names the file.
- **Precedence**: with `denyWrites`, a line that would write a file refuses before anything else: the files it writes are read as self-protection reads them (`shellWrites`: redirections, `tee`, in-place edits, copies, moves and removals), `/dev/null` aside, and a line the parser cannot read completely is refused when its raw text holds a `>` (`writeRefusal`), so an allow-list for an agent that may only read lets none of its commands write. With `denyAssignments`, a line that may set a variable for what it runs refuses next: an assignment anywhere in its syntax tree (`PATH=… npm …`, `PATH=…;` on its own), `env NAME=…` or `env -i`, `export`, `unset` and the other assigning builtins, and a command run from a script a wrapper runs (`sh -c`, `eval`, a shell reading a pipe or heredoc), whose assignments the line does not show (`assignsVariables`); so an allow-listed command never runs another program or loads other code through `PATH` or `NODE_OPTIONS`. Then an `alwaysDenyTokens` word (among the tool's arguments, or with `anywhere` in any word of any command, except as part of a path or a longer name such as `argocd/apps`) and a `denyArgs` pattern matching an argument whole refuse first; then the deny list; then the local list allows without looking the context up; then a production context refuses; then the allow list and the override's allow items allow; then `default` (`allow`, `ask` or `deny`; `allow` when absent). `denyBare` refuses the tool run without words, with the deny list (a bare `yarn` installs). `message` replaces the fix of every refusal.
- **Context**: `context.flag` (`--context x`, `--context=x`, anywhere), else `context.command` (`kubectl config current-context`, given the `passFlags` the command carries, run once per line and context command in the session's folder); an answer that fails, is empty or does not come counts as `context.unknown`, or as production without it. `production` holds patterns (regular expressions, unanchored).
- **The override's allow file adds allow items only**: the lines of the entry's `override.allowFile` (read as `withOverride` reads it, `userAllowFile`, never inside the project) that start with the tool or an alias (`kubectl frobnicate`) are allow items of the table; they never unblock the deny list, a production context or a token, and a refusal of a listed deny item says so. A line with the Policy's id still loosens the whole Policy, as for any override. A constructor gets the entry's override in the second argument of `make`, beside its id.
- **`exemptWhen.outsideRepository`**: a refused command that surely runs in another repository (its common git dir, read from files, differs from the session's; a worktree of the same repository is the same one) is let through: it stands on the line's top level behind no wrapper, after nothing but plain `cd`s and commands the table refuses itself, each joined by `;` or `&&`, or it names its folder with one of `folderFlags` (`--prefix`). Any doubt keeps it refused.
- **A line the parser cannot read completely** (`Partial`) is screened on what it recovered and on its raw text, the text it runs as code (`liveText`: a heredoc's body only when the heredoc feeds an interpreter), split at `;`, `&`, `|`, parentheses, backticks and newlines, and a refusal says the raw text was matched.
- **Presets**, named by `preset`, with any field written beside it in its place: `kubectl` (read-only verbs, writes and `exec` refused, unknown verbs refused, production contexts matching `prod`, `apply` refused anywhere), `helm` and `argocd` (refused wherever it runs or is named), `rails-db`, `prisma-db` and `django-db` (tasks that drop or reload a database), and the package managers `npm`, `pnpm`, `yarn` and `bun` (the commands that change what is installed, a bare `yarn` included, exempt in another repository). `{ "preset": "package-manager" }` gives the tables of every other manager, telling the agent which one the repository uses: the project's package manager ([The kit names the project's package manager](package-manager.md#the-kit-names-the-projects-package-manager)), detected on each Bash call in the folder the Policy works in, a manager it cannot name failing the call, which the Policy's fail mode answers; `"packageManager": "yarn"` (or any of the four) beside it names the manager instead (`packageManagerTables`).

Tests screen lines through the constructor on a scripted machine that answers `kubectl` and records its runs, and name the reference harness's cases with stand-in names (`opsctl` for its second cluster CLI).

## Where it lives

Paths are relative to `projects/harness-kit/packages/harness-kit/`.

| What                                  | Where                   |
| ------------------------------------- | ----------------------- |
| Command tables and their presets      | `src/features/command/` |
| The shell parser they read lines with | `src/shared/model/`     |

### Files named on this page

| Symbol                           | File                                                |
| -------------------------------- | --------------------------------------------------- |
| `command-policy`                 | `src/features/command/`                             |
| `CommandTableSchema`             | `src/features/command/model/command-table.ts`       |
| `listLines`                      | `src/shared/model/list-lines.ts`                    |
| `writeRefusal`                   | `src/features/command/model/command-judgement.ts`   |
| `assignsVariables`               | `src/features/command/model/command-assignments.ts` |
| `kubectl config current-context` | `src/features/command/api/context-lookup.ts`        |
| `--prefix`                       | `src/features/command/model/command-chain.ts`       |
| `--prefix`                       | `src/features/command/lib/command-exemption.ts`     |
| —                                | `src/features/command/model/command-presets.ts`     |
| its tests                        | `tests/helpers/command-screening.ts`                |
