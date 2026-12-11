# Self-protection

Part of the [`@microeinhundert/harness-kit` documentation](../AGENTS.md); paths are relative to the package, `projects/harness-kit/packages/harness-kit/`.

**In short:** `self-protection` is on in every configuration and keeps the agent from editing its own guardrails with the editing tools. A person, never the agent, may loosen it for a session with an **override**.

## The harness guards itself, and a person may loosen it on purpose

`self-protection` is on by default: a constructor with a `defaultId` (`policyConstructor`) adds its entry, with its default options, to the root of every `extend` chain that has no entry of that constructor (`withDefaultEntries`). An entry of the root configuration that uses the constructor replaces the default; an extending configuration that turns one of its switches off fails with `ConfigLoosened`.

- **`self-protection`** (its rule `self-protection-rule.ts`) refuses writes into four areas, each switched off with `<area>: false` in its options: `config` (every file of the loaded `extend` chain, which `PolicySource` provides as the `ConfigChain` reference (empty where none is provided), and the allow files of the configuration's overrides), `settings` (`.claude/settings.json` and `settings.local.json`, in any `.claude` folder), `pluginHooks` (any `hooks/hooks.json`, and the one under `CLAUDE_PLUGIN_ROOT`) and `state` (the session state folders).
  - It runs on `PreToolUse` of the editing tools only (`Edit`, `MultiEdit`, `NotebookEdit`, `Write`; `EDITING_TOOLS`) and finds the file by the tool's `file_path` or `notebook_path`, relative to the call's folder (`editedFile` in `tool-call-writes.ts`).
  - It does not read Bash commands (#1911): a command that writes a protected file is Claude Code's own permissions' to allow or not, so the guard stops the agent's ordinary edits, not a deliberate way around them.
  - The refusal's fix names what a person does (edit the configuration, run `settings sync`) and no option that switches the guard off, which the agent it stops would read as an instruction.
- **An override** (`override: { env?, allowFile? }` on an entry or a code Policy, `PolicyOverrideSchema`; `allowFile` names `~/…` or `$CLAUDE_CONFIG_DIR/…`, `~/.claude` without the variable, `allowFilePath`) loosens only its own Policy (`withOverride`, applied by `PolicySource`): a refusal becomes a note in the hook's output (`Override: … lets through what Policy … refuses (…)`) when the variable is set to anything but nothing or `0` in the hook's own environment, which Claude Code gives it from the session's start (a `NAME=value` in a command is never read), or when the user-level allow file (`~/` is the home folder) lists the Policy's id on a line of its own. An allow file inside the project is never read. An extending configuration may not add an override.

## Where it lives

Paths are relative to `projects/harness-kit/packages/harness-kit/`.

| What                    | Where                      |
| ----------------------- | -------------------------- |
| `self-protection`       | `src/features/protection/` |
| Overrides and extending | `src/features/config/`     |

### Files named on this page

| Symbol                           | File                                                         |
| -------------------------------- | ------------------------------------------------------------ |
| —                                | `src/features/protection/`                                   |
| `withDefaultEntries`             | `src/features/config/model/config-extension.ts`              |
| `self-protection`                | `src/features/protection/lib/self-protection-constructor.ts` |
| `EDITING_TOOLS`                  | `src/features/protection/model/editing-tools.ts`             |
| `editedFile`                     | `src/features/protection/lib/tool-call-writes.ts`            |
| `override: { env?, allowFile? }` | `src/features/hook/model/policy.ts`                          |
| `withOverride`                   | `src/features/config/lib/policy-override.ts`                 |
