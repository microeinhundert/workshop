import { Array, Function, Option, pipe, Predicate, Record, Result, Schema, String, Struct, Tuple } from 'effect';

import type { NativePermissions, SandboxConfig } from '#src/features/permissions/model/native-permissions.ts';
import type { SettingsFile } from '#src/features/settings/model/hook-settings.ts';

/**
 * The permission rules and the sandbox a project's `.claude/settings.json` holds once synced with its configuration.
 */
export interface WantedPermissions {
  readonly ask: readonly string[];
  readonly deny: readonly string[];
  readonly sandbox: Option.Option<SandboxConfig>;
}

/**
 * The lists of rules `settings sync` owns, in the order the settings file writes them.
 */
const RULE_LISTS = Schema.Literals(['deny', 'ask']).literals;

/**
 * Tells a sandbox, or its absence, from another.
 */
const sameSandbox = Schema.toEquivalence(Schema.UndefinedOr(Schema.JsonObject));

/**
 * A file the deny rule names, as Claude Code reads a path in a project's settings: `/<path>` from the project's root,
 * or `//<absolute path>` for a file outside it.
 */
const editRule = (relative: string, absolute: string) => {
  const outside = pipe(relative, String.startsWith('..')) || pipe(relative, String.startsWith('/'));

  return `Edit(/${outside ? absolute : relative})`;
};

/**
 * The deny rules that keep a session from changing what the kit runs on: the configuration, the project's settings
 * and the kit's state in the git dir. An `Edit` rule refuses Claude Code's edit tools and the shell's redirects to the
 * file, and with the sandbox on, any write to it.
 */
export const protectionRules = (configFile: { readonly absolute: string; readonly relative: string }): readonly string[] => {
  return [editRule(configFile.relative, configFile.absolute), 'Edit(/.claude/settings.json)', 'Edit(/.claude/settings.local.json)', 'Edit(/.git/harness-kit/**)'];
};

/**
 * What the settings of a project hold once synced: the kit's protection rules first, then the configuration's own deny
 * rules, its ask rules, and its sandbox when it writes one.
 */
export const wantedPermissions = (protection: readonly string[], permissions: NativePermissions, sandbox: Option.Option<SandboxConfig>): WantedPermissions => {
  return {
    ask: Array.dedupe(permissions.ask),
    deny: Array.dedupe(Array.appendAll(protection, permissions.deny)),
    sandbox,
  };
};

/**
 * The rules of one list in the settings; none when it has none.
 */
const rulesIn = (settings: SettingsFile, list: keyof NativePermissions): readonly string[] => {
  return settings.permissions?.[list] ?? [];
};

/**
 * The rules the settings hold that the configuration does not write, each as `<list>: <rule>`: rules the configuration
 * no longer writes, or ones a person wrote into the file, which `settings sync` drops, since it owns both lists.
 */
export const foreignRules = (settings: SettingsFile, wanted: WantedPermissions): readonly string[] => {
  return Array.flatMap(RULE_LISTS, (list) => {
    return Array.map(Array.difference(rulesIn(settings, list), wanted[list]), (rule) => {
      return `${list}: ${rule}`;
    });
  });
};

/**
 * The settings with the wanted rule lists in `permissions` (a list that is empty and was not there stays out) and the
 * configuration's sandbox under `sandbox`; every other key of `permissions` (`allow`, `defaultMode`, …) and of the file
 * is kept, and a sandbox the configuration does not write is left as the file has it.
 */
export const syncPermissions = (settings: SettingsFile, wanted: WantedPermissions): SettingsFile => {
  const current = settings.permissions ?? {};

  const lists = Record.fromEntries(
    Array.filterMap(RULE_LISTS, (list) => {
      if (Array.isReadonlyArrayEmpty(wanted[list]) && Predicate.isUndefined(current[list])) {
        return Result.failVoid;
      }

      return Result.succeed(Tuple.make(list, wanted[list]));
    }),
  );

  const permissions = Struct.assign(current, lists);

  const withPermissions: SettingsFile =
    Record.isEmptyRecord(permissions) && Predicate.isUndefined(settings.permissions)
      ? settings
      : {
          ...settings,
          permissions,
        };

  return Option.match(wanted.sandbox, {
    onNone: Function.constant(withPermissions),
    onSome: (sandbox) => {
      return {
        ...withPermissions,
        sandbox,
      };
    },
  });
};

/**
 * What the settings of a place are synced from: the file as read, the file with its hook entries synced, and the
 * configuration's permission rules and sandbox.
 */
export interface PermissionSources {
  readonly hooked: SettingsFile;
  readonly permissions: NativePermissions;
  readonly read: SettingsFile;
  readonly sandbox: Option.Option<SandboxConfig>;
}

/**
 * The settings of a place once synced and the deny and ask rules they held that the configuration does not write: a
 * place with protection rules (a project's settings) gets them, the configuration's `permissions` and its `sandbox`; a
 * place without (a plugin's hook file, which holds no permissions) keeps its synced hook entries alone.
 */
export const placedPermissions = (protection: Option.Option<readonly string[]>, sources: PermissionSources) => {
  return Option.match(protection, {
    onNone: () => {
      return {
        foreign: Array.empty<string>(),
        synced: sources.hooked,
      };
    },
    onSome: (rules) => {
      const wanted = wantedPermissions(rules, sources.permissions, sources.sandbox);

      return {
        foreign: foreignRules(sources.read, wanted),
        synced: syncPermissions(sources.hooked, wanted),
      };
    },
  });
};

/**
 * Each way the permission rules and the sandbox of the given settings differ from the synced ones; none when they
 * match.
 */
export const permissionDrift = (current: SettingsFile, synced: SettingsFile): readonly string[] => {
  const ruleLines = Array.flatMap(RULE_LISTS, (list) => {
    const have = rulesIn(current, list);
    const want = rulesIn(synced, list);

    const missing = Array.map(Array.difference(want, have), (rule) => {
      return `permissions.${list} lacks ${rule}, which the configuration writes`;
    });

    const extra = Array.map(Array.difference(have, want), (rule) => {
      return `permissions.${list} has ${rule}, which the configuration does not write`;
    });

    return Array.appendAll(missing, extra);
  });

  const sandboxLine = sameSandbox(current.sandbox, synced.sandbox) ? [] : ['sandbox differs from the one the configuration writes'];

  return Array.appendAll(ruleLines, sandboxLine);
};
