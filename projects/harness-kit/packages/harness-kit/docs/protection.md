# Self-protection

Part of the [`@microeinhundert/harness-kit` documentation](../README.md); paths are relative to the package, `projects/harness-kit/packages/harness-kit/`.

**In short:** `self-protection` and `hook-bypass` are on in every configuration and keep the agent from switching its guardrails off. A person, never the agent, may loosen one Policy for a session with an **override**.

## The harness guards itself, and a person may loosen one Policy on purpose

Two Policies are on by default: a constructor with a `defaultId` (`policyConstructor`) adds its entry, with its default options, to the root of every `extend` chain that has no entry of that constructor (`withDefaultEntries`). An entry of the root configuration that uses the constructor replaces the default; an extending configuration that turns one of their switches off fails with `ConfigLoosened`.

- **`self-protection`** (its rule `self-protection-rule.ts`) refuses writes into four areas, each switched off with `<area>: false` in its options: `config` (every file of the loaded `extend` chain, which `PolicySource` provides as the `ConfigChain` reference (empty where none is provided), and the allow files of the configuration's overrides; these are the files a broken configuration lets the agent edit, so the two agree), `settings` (`.claude/settings.json` and `settings.local.json`, in any `.claude` folder), `pluginHooks` (any `hooks/hooks.json`, and the one under `CLAUDE_PLUGIN_ROOT`) and `state` (the session state folders). Writes are found by the edit tools' paths and, for Bash, by `shellWrites`: the parser's `fileRedirections` and `invocations` give the redirections, `tee`, in-place edits (`sed -i`, `perl -pi`, `ruby -i`), copies and moves (`cp`, `mv`, `install`, `rsync`, `ln`, `dd of=`), removals (`rm`, `shred`), changes of a file's mode or owner (`chmod`, `chown`, `chgrp`), which reach a folder holding a protected file too, changes of its size or times (`truncate`, `touch`) and the list `find -fprint`, `-fprint0`, `-fprintf` or `-fls` writes, each resolved from the folder its command runs in, behind wrappers, behind a package launcher (`npx`, `pnpm exec`, `bunx`, …, `launchedCommand`) and in `sh -c`. Reading stays free. The refusal's fix names what a person does (edit the configuration, run `settings sync`) and no option that switches the guard off, which the agent it stops would read as an instruction. Whether a redirection writes at all is one judgment the read-only check of a broken configuration shares (`writesFile`): any operator but `<` and `<&`, unless a `>&` duplicates or closes a descriptor (`2>&1`, `>&-`) or the target is `/dev/null`. A redirection whose target a command or process substitution builds, directly (`> "$(echo .claude)/settings.json"`) or through a variable the line assigns from one (`d=$(echo .claude); … > "$d/settings.json"`, `export d=$(…)`), is refused when the substitution's text, read into the target, names an area (`substitutedWrites`); a variable assigned a plain value is resolved as the shell would. A command the parser cannot read completely is refused when its raw text mentions an area next to a word that may write, and the refusal says so. Whatever write or evaluated code it cannot resolve, it asks the user about ([The file guards let a Bash call through only when they can resolve it](guards.md#the-file-guards-let-a-bash-call-through-only-when-they-can-resolve-it)).
- **`hook-bypass`** (its rule `hook-bypass-rule.ts`) refuses a hook-running git subcommand (`commit`, `push`, `merge`, `rebase`, `am`) run around its hooks: `--no-verify` (`-n` on a commit, also in a short cluster before its first option that takes a value: `-nm`, `-an`, while `-mfinal` is a message), `-c core.hooksPath=…`, `--config-env`, or `GIT_CONFIG_KEY_<n>=core.hooksPath` or `GIT_CONFIG_PARAMETERS` naming it in its environment, and, in a line that commits, `git config core.hooksPath <path>` (with any options before it, such as `-f <file>`, `--blob`, `--type` or `--comment`) or an `export` of those variables; and the `disableEnvs` (default `HUSKY=0` where `.husky` exists) before the subcommand, exported in the line or set in the session's environment. Git's global options are read by `gitInvocation`, which the read-only judgment of a broken configuration uses too.
- **An override** (`override: { env?, allowFile? }` on an entry or a code Policy, `PolicyOverrideSchema`; `allowFile` names `~/…` or `$CLAUDE_CONFIG_DIR/…`, `~/.claude` without the variable, `allowFilePath`) loosens only its own Policy (`withOverride`, applied by `PolicySource`): a refusal becomes a note in the hook's output (`Override: … lets through what Policy … refuses (…)`) when the variable is set to anything but nothing or `0` in the hook's own environment, which Claude Code gives it from the session's start (a `NAME=value` in the screened command is never read), or when the user-level allow file (`~/` is the home folder) lists the Policy's id on a line of its own. An allow file inside the project is never read. An extending configuration may not add an override.

## Where it lives

Paths are relative to `projects/harness-kit/packages/harness-kit/`.

| What                                | Where                      |
| ----------------------------------- | -------------------------- |
| `self-protection` and `hook-bypass` | `src/features/protection/` |
| Overrides and extending             | `src/features/config/`     |

### Files named on this page

| Symbol                           | File                                                         |
| -------------------------------- | ------------------------------------------------------------ |
| —                                | `src/features/protection/`                                   |
| `withDefaultEntries`             | `src/features/config/model/config-extension.ts`              |
| `self-protection`                | `src/features/protection/lib/self-protection-constructor.ts` |
| `shellWrites`                    | `src/features/protection/model/shell-writes.ts`              |
| `npx`                            | `src/shared/model/package-launchers.ts`                      |
| `writesFile`                     | `src/shared/model/redirection-writes.ts`                     |
| `substitutedWrites`              | `src/features/protection/model/redirection-targets.ts`       |
| `hook-bypass`                    | `src/features/protection/lib/hook-bypass-constructor.ts`     |
| `hook-bypass`                    | `src/features/protection/model/hook-bypass.ts`               |
| `-f <file>`                      | `src/features/protection/model/hooks-path.ts`                |
| `gitInvocation`                  | `src/shared/model/git-invocation.ts`                         |
| `override: { env?, allowFile? }` | `src/features/hook/model/policy.ts`                          |
| `withOverride`                   | `src/features/config/lib/policy-override.ts`                 |
