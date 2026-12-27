# Permissions and the sandbox

Part of the [`@microeinhundert/harness-kit` documentation](../AGENTS.md); paths are relative to the package, `projects/harness-kit/packages/harness-kit/`.

**In short:** the kit screens no command itself. A configuration's `permissions` and `sandbox` are Claude Code's own settings, and `harness-kit settings sync` writes them into the project's `.claude/settings.json`, beside the deny rules that keep a session from editing the kit's configuration and settings. Claude Code enforces them.

## Claude Code screens commands, and the kit writes what it reads

harness-kit 1.x read every Bash command through its own parser and refused or asked about the risky ones: a rule engine for commands (`command-policy`), file guards that resolved every write a shell line could make (`self-protection`, `protected-paths`, `allowed-paths`, `generated-paths`, `hook-bypass`) and nine git, agent and forge guards (`branch-name`, `push-target`, `stash-safety`, `stage-scope`, `commit-subject`, `merge-method`, `readonly-agents`, `branch-switch`, `forge-guard`). Claude Code now does that natively, with permission rules, the sandbox and auto mode's classifier, so 2.0 removed all of them ([ADR 0032](../../../docs/adr/0032-native-permissions-replace-the-command-screening.md)).

What remains is the configuration of the native features, written in the same file as the Policies:

- **`permissions`** (`PermissionsConfigSchema`): `{ deny?, ask? }`, two lists of Claude Code permission rules (`Bash(git push --force*)`, `Edit(/secrets/**)`, `Read(~/.ssh/**)`, `WebFetch(domain:example.com)`). The kit checks each rule's shape only (`PermissionRuleSchema`: a tool name, alone or with a specifier in parentheses); Claude Code reads the specifier. Claude Code applies deny before ask before allow, whatever file a rule comes from, so a deny rule here cannot be overridden by a person's `allow`.
- **`sandbox`** (`SandboxConfigSchema`): Claude Code's sandbox settings (`enabled`, `failIfUnavailable`, `allowUnsandboxedCommands`, `filesystem`, `network`, …), written as they are. The kit checks only that it is a JSON object.
- **The presets** (`permission-presets.ts`, exported by `@microeinhundert/harness-kit`): lists of deny rules to spread into `permissions.deny`.
  - `GIT_SAFETY` denies the git and GitHub commands a session cannot take back (discarding uncommitted work, also with `checkout -f`, a checkout of paths from a commit and `switch --discard-changes`, dropping stash entries, force pushes, `+` refspecs and `--mirror`, `--no-verify`, merging a pull request or turning on its auto-merge with `gh pr merge`, the REST endpoints `pulls/<n>/merge` and `pulls/<n>/auto_merge` or the GraphQL mutations, while a call that only reads a pull request matches none), each form listed with the rule that matches it in `tests/features/permissions/model/permission-presets.test.ts`.
  - Its stash rules count `stash pop` as a drop: it drops the entry it applies, and takes the top one of the stash every worktree shares, whichever worktree stashed it; `stash apply <entry>` keeps the entry and stays allowed.
  - `KUBECTL_READ_ONLY`, `HELM_READ_ONLY` and `ARGOCD_READ_ONLY` keep those tools to reading; `DATABASE_RESETS` denies the commands that drop or reset a database; `PUBLISHING` denies publishing a package.

A Bash rule matches the command's text only: `sh -c 'git clean -fd'` or `git -C . clean -fd` does not match `Bash(git clean *)`. The presets say so, and leave those forms to auto mode's classifier, which refuses them by default, and to the sandbox, branch protection and CI.

## The sync owns the deny and ask lists

`harness-kit settings sync` writes the permissions of every place it writes hook entries for (`placedPermissions`, `permission-settings.ts`):

- **The kit's protection rules first** (`protectionRules`): `Edit` deny rules for the configuration file, `.claude/settings.json`, `.claude/settings.local.json` and the kit's state in the git dir (`.git/harness-kit/**`).
  - A path inside the project is written from its root (`Edit(/harness.config.ts)`), one outside it as an absolute path (`Edit(//home/me/central/harness.config.ts)`).
  - A module the configuration imports gets none: the configuration denies its folder in its own `deny` rules ([A configuration of several modules](configuration.md#a-configuration-of-several-modules)).
  - Every other file of the configuration's `extend` chain and every override's `allowFile` gets one too (`chainProtection`, called by `chainedPlace`), since writing either would loosen the project's configuration: an allow file as written, with no path of the machine that syncs (`~/x` and a relative `x` as `Edit(~/x)`, `$CLAUDE_CONFIG_DIR/x` as `Edit(~/.claude/x)`, `/x` as `Edit(//x)`), so a person who sets `CLAUDE_CONFIG_DIR` elsewhere protects that file in their own settings.
  - An `Edit` rule refuses Claude Code's edit tools and the Bash writes Claude Code can read (a redirect such as `> file`, `tee`), not one it cannot (`python3 -c …`, `sh -c …`).
  - Those only the sandbox stops: with it on, Claude Code adds each `Edit` deny rule to `sandbox.filesystem.denyWrite`, so a sandboxed command cannot write the file at all, and `allowUnsandboxedCommands: false` keeps a command from retrying outside the sandbox.
  - 1.x's `self-protection` read every write itself; 2.0 leaves the rest to the sandbox, and to the root instructions' rule that a denial is final.
- **Then the configuration's own** `deny` and `ask` rules, each list in the order written, the central configuration's first when one `extend`s another, each rule once (`extendedPermissions`). An extending file adds rules and never drops one; it may set a `sandbox` only where the central configuration sets none (`sandboxLoosenings`).
- **Then the `sandbox`**, when the configuration writes one; a sandbox the configuration does not write is left as the file has it.

The sync owns both lists: a deny or ask rule the configuration does not write (one it no longer writes, or one a person wrote into the file) is dropped, and the sync names it (`foreignRules`). `allow`, `defaultMode` and every other key stay as the file has them. A plugin's `hooks/hooks.json` holds no permissions and gets none: where a plugin's configuration sets `permissions`, `sandbox` or an entry that runs at `settings sync` (`rules`), `settings sync` and `config check` print a note for each that it applies to a project's configuration only (`projectOnlyNotes`).

`settings check` and `config check` report missing or extra rules and a changed sandbox as drift (`permissionDrift`), so CI catches a settings file a person edited without the configuration.

## Where it lives

Paths are relative to `projects/harness-kit/packages/harness-kit/`.

| What                                      | Where                                                |
| ----------------------------------------- | ---------------------------------------------------- |
| The configuration keys and their presets  | `src/features/permissions/model/`                    |
| What the sync writes, and the drift check | `src/features/settings/model/permission-settings.ts` |
| Their tests                               | `tests/app/cli/settings-command.permissions.test.ts` |

### Files named on this page

| Symbol                    | File                                                   |
| ------------------------- | ------------------------------------------------------ |
| `PermissionsConfigSchema` | `src/features/permissions/model/native-permissions.ts` |
| `PermissionRuleSchema`    | `src/features/permissions/model/native-permissions.ts` |
| `SandboxConfigSchema`     | `src/features/permissions/model/native-permissions.ts` |
| `extendedPermissions`     | `src/features/permissions/model/native-permissions.ts` |
| `sandboxLoosenings`       | `src/features/permissions/model/native-permissions.ts` |
| `GIT_SAFETY`              | `src/features/permissions/model/permission-presets.ts` |
| `placedPermissions`       | `src/features/settings/model/permission-settings.ts`   |
| `protectionRules`         | `src/features/settings/model/permission-settings.ts`   |
| `foreignRules`            | `src/features/settings/model/permission-settings.ts`   |
| `permissionDrift`         | `src/features/settings/model/permission-settings.ts`   |
