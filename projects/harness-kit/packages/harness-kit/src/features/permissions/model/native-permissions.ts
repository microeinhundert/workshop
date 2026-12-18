// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { Array, Function, Option, Schema } from 'effect';

/**
 * One of Claude Code's permission rules, as its settings write it: a tool's name, alone or with a specifier in
 * parentheses (`Bash(git push --force*)`, `Edit(/harness.config.ts)`, `Read(~/.ssh/**)`,
 * `WebFetch(domain:example.com)`). The kit checks the shape only; Claude Code reads the specifier.
 */
export const PermissionRuleSchema = Schema.NonEmptyString.check(Schema.isPattern(/^[A-Za-z][\w-]*(?:\(.+\))?$/u)).annotate({
  description: "A Claude Code permission rule: a tool's name, alone or with a specifier in parentheses, as `.claude/settings.json` writes it.",
  examples: ['Bash(git push --force*)', 'Read(/.env)', 'Edit(/tests/acceptance/**)'],
});

/**
 * A Claude Code permission rule.
 */
export type PermissionRule = typeof PermissionRuleSchema.Type;

/**
 * The `permissions` key of a configuration: the rules `harness-kit settings sync` writes into `permissions.deny` and
 * `permissions.ask` of the project's `.claude/settings.json`, beside the kit's own deny rules.
 */
export const PermissionsConfigSchema = Schema.Struct({
  ask: Schema.Array(PermissionRuleSchema)
    .annotate({
      description: 'Rules whose calls Claude Code always asks the person about, auto mode included.',
      examples: [['Bash(git push *)']],
    })
    .pipe(Schema.optionalKey),
  deny: Schema.Array(PermissionRuleSchema)
    .annotate({
      description: "Rules whose calls Claude Code always refuses, before auto mode's classifier sees them: the things a session cannot take back.",
      examples: [['Read(/.env)', 'Bash(npm publish*)']],
    })
    .pipe(Schema.optionalKey),
});

/**
 * The `permissions` key as a configuration writes it.
 */
export type PermissionsConfig = typeof PermissionsConfigSchema.Type;

/**
 * The `sandbox` key of a configuration: Claude Code's sandbox settings (`enabled`, `failIfUnavailable`,
 * `allowUnsandboxedCommands`, `filesystem`, `network`, `credentials`, …), written as they are into the project's
 * `.claude/settings.json`. Claude Code reads them; the kit checks only that they are a JSON object.
 */
export const SandboxConfigSchema = Schema.JsonObject.annotate({
  description: "Claude Code's sandbox settings, written as they are into `sandbox` of the project's `.claude/settings.json`; Claude Code's sandbox reference lists the keys.",
  examples: [
    {
      allowUnsandboxedCommands: false,
      enabled: true,
      failIfUnavailable: true,
    },
  ],
});

/**
 * The `sandbox` key as a configuration writes it.
 */
export type SandboxConfig = typeof SandboxConfigSchema.Type;

/**
 * The permission rules of a configuration once its `extend` chain is applied, each list in the order it was written,
 * the central configuration's first, each rule once.
 */
export interface NativePermissions {
  readonly ask: readonly string[];
  readonly deny: readonly string[];
}

/**
 * The rules of a configuration that writes none.
 */
export const NO_PERMISSIONS: NativePermissions = {
  ask: [],
  deny: [],
};

/**
 * The rules one configuration file writes.
 */
export const writtenPermissions = (written: Option.Option<PermissionsConfig>): NativePermissions => {
  return Option.match(written, {
    onNone: Function.constant(NO_PERMISSIONS),
    onSome: (permissions) => {
      return {
        ask: Array.dedupe(permissions.ask ?? []),
        deny: Array.dedupe(permissions.deny ?? []),
      };
    },
  });
};

/**
 * The rules of a configuration that extends another: the central ones, then the local ones it adds. A local file adds
 * rules and never drops one, so extending never loosens them.
 */
export const extendedPermissions = (central: NativePermissions, local: NativePermissions): NativePermissions => {
  return {
    ask: Array.union(central.ask, local.ask),
    deny: Array.union(central.deny, local.deny),
  };
};

/**
 * What a local file's `sandbox` loosens: any sandbox where the configuration it extends sets one, since the kit cannot
 * tell a stricter sandbox from a looser one. A local file may set one where the central configuration sets none.
 */
export const sandboxLoosenings = (central: Option.Option<SandboxConfig>, local: Option.Option<SandboxConfig>): readonly string[] => {
  if (Option.isSome(central) && Option.isSome(local)) {
    return ['`sandbox` replaces the sandbox of the configuration it extends; only that configuration may change it'];
  }

  return [];
};
