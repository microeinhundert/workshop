# Self-protection

Part of the [`@microeinhundert/harness-kit` documentation](../AGENTS.md); paths are relative to the package, `projects/harness-kit/packages/harness-kit/`.

**In short:** the agent cannot switch its guardrails off: `settings sync` writes native deny rules for the kit's configuration, the settings and the kit's state, and a broken configuration costs its Policies but never those rules. A person, never the agent, may loosen one Policy for a session with an **override**.

## The harness guards itself with native deny rules

The files the kit runs on are guarded by Claude Code, not by a Policy: `harness-kit settings sync` writes `Edit` deny rules for the configuration file, `.claude/settings.json`, `.claude/settings.local.json` and the kit's state in the git dir (`protectionRules`, [The sync owns the deny and ask lists](permissions.md#the-sync-owns-the-deny-and-ask-lists)). Claude Code applies a deny rule before any ask or allow rule, so neither a person's `allow` nor a permission mode lets the edit tools through; with the sandbox on, a shell write to the files is refused too.

So a person changes the configuration, runs `harness-kit settings sync` and commits both files; CI runs `settings check`, which fails while the settings and the configuration disagree.

## A broken configuration fails open

A hook whose configuration cannot be used (it does not load, does not decode, or names a constructor the kit does not have) runs one Policy in place of the configured ones (`brokenConfigPolicies`): it decides no tool call and no stop, and shows the problem with its fix at a session start and with every prompt. The native deny rules and the sandbox the last sync wrote keep guarding the session, since Claude Code enforces them whether or not the configuration loads, so a broken configuration costs its Policies and never the session. A missing bin or runtime and an unsupported environment fail open the same way ([The bin runs from one bundled build](bin.md#the-bin-runs-from-one-bundled-build)).

## A person may loosen one Policy on purpose

An **override** (`override: { env?, allowFile? }` on an entry or a code Policy, `PolicyOverrideSchema`) loosens only its own Policy (`withOverride`, applied by `PolicySource`): a refusal becomes a note in the hook's output (`Override: … lets through what Policy … refuses (…)`) when the variable is set to anything but nothing or `0` in the hook's own environment, which Claude Code gives it from the session's start, or when the user-level allow file lists the Policy's id on a line of its own. `allowFile` names `~/…` or `$CLAUDE_CONFIG_DIR/…` (`~/.claude` without the variable, `allowFilePath`). An allow file inside the project is never read, since the agent could write it, and an extending configuration may not add an override (`overrideLoosenings`).

## Where it lives

Paths are relative to `projects/harness-kit/packages/harness-kit/`.

| What                            | Where                                                |
| ------------------------------- | ---------------------------------------------------- |
| The deny rules the sync writes  | `src/features/settings/model/permission-settings.ts` |
| A broken configuration's notice | `src/features/config/lib/broken-config-policy.ts`    |
| Overrides and extending         | `src/features/config/`                               |

### Files named on this page

| Symbol                           | File                                                 |
| -------------------------------- | ---------------------------------------------------- |
| `protectionRules`                | `src/features/settings/model/permission-settings.ts` |
| `brokenConfigPolicies`           | `src/features/config/lib/broken-config-policy.ts`    |
| `override: { env?, allowFile? }` | `src/features/hook/model/policy.ts`                  |
| `withOverride`                   | `src/features/config/lib/policy-override.ts`         |
| `allowFilePath`                  | `src/features/config/lib/policy-override.ts`         |
| `overrideLoosenings`             | `src/features/config/model/config-extension.ts`      |
