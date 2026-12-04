import { temporaryDirectory, writeFiles } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Array, Effect, Function, Match, Option, Path, Predicate, Record, type Schema, String, Tuple } from 'effect';

import { PLUGIN_FRESHNESS_CONSTRUCTOR } from '#src/features/plugins/lib/plugin-freshness-constructor.ts';
import { sessionStartIn } from '#src/features/testing/lib/hook-payloads.ts';
import { placedAt } from '#tests/helpers/project-repositories.ts';
import { withEnvironment } from '#tests/helpers/session-state.ts';

/**
 * An install of the registry (`installed_plugins.json`) of a plugin: its version, and for an install of a project the
 * folder it was made for.
 */
export interface PluginInstall {
  readonly projectPath?: string;
  readonly scope?: string;
  readonly version: string;
}

/**
 * A Claude Code configuration folder to lay out: the installs the registry names by `<plugin>@<marketplace>`, and the
 * other files below `plugins/`, by path relative to the configuration folder (a version folder of the cache holds
 * `.claude-plugin/plugin.json`, or `.orphaned_at` when it is an orphan).
 */
export interface PluginConfigFolder {
  readonly files?: { readonly [Path in string]: Schema.Json };
  readonly installed?: { readonly [Ref in string]: readonly PluginInstall[] };
}

/**
 * Where a plugin check runs: the session's folder, and the configuration folder the check reads.
 */
export interface PluginSession {
  readonly config: string;
  readonly cwd: string;
}

/**
 * The environment of a session: its variables by name.
 */
export type SessionEnvironment = { readonly [Name in string]: string };

/**
 * The registry of the installs, with the install path Claude Code gives each in the cache of the folder.
 */
const registryOf = (config: string, installed: NonNullable<PluginConfigFolder['installed']>, join: (...segments: readonly string[]) => string) => {
  return {
    plugins: Record.map(installed, (installs, ref) => {
      const parts = String.split(ref, '@');
      const marketplace = Option.getOrElse(Array.get(parts, 1), Function.constant(''));

      return Array.map(installs, (install) => {
        return {
          installPath: join(config, 'plugins', 'cache', marketplace, Array.headNonEmpty(parts), install.version),
          scope: 'user',
          ...install,
        };
      });
    }),
    version: 2,
  };
};

/**
 * The version folders of a plugin of the cache: `.claude-plugin/plugin.json` in each, so the folder is not empty.
 */
export const cached = (marketplace: string, plugin: string, versions: readonly string[]) => {
  return Record.fromEntries(
    Array.map(versions, (version) => {
      return Tuple.make(`plugins/cache/${marketplace}/${plugin}/${version}/.claude-plugin/plugin.json`, {
        name: plugin,
        version,
      });
    }),
  );
};

/**
 * A configuration folder with the given registry and files, and a folder for the session, both removed with the test's
 * scope.
 */
export const pluginSession = Effect.fnUntraced(function* (folder: PluginConfigFolder) {
  const path = yield* Path.Path;
  const config = yield* temporaryDirectory(folder.files);
  const cwd = yield* temporaryDirectory();

  if (Predicate.isNotUndefined(folder.installed)) {
    yield* writeFiles(config, {
      'plugins/installed_plugins.json': registryOf(config, folder.installed, path.join),
    });
  }

  const session: PluginSession = {
    config,
    cwd,
  };

  return session;
});

/**
 * The context the plugin-freshness Policy with the given options adds at a session start in the session, with the
 * given environment, empty when it adds none.
 */
export const pluginStartWith = Effect.fnUntraced(function* (options: Schema.Json, session: PluginSession, env: SessionEnvironment) {
  const rule = yield* Effect.fromResult(PLUGIN_FRESHNESS_CONSTRUCTOR.requireRule(options));
  const decision = yield* rule.run(sessionStartIn(session.cwd)).pipe(placedAt(session.cwd), withEnvironment(env));

  return Match.value(decision).pipe(
    Match.tag('Context', (context) => {
      return context.text;
    }),
    Match.tag('Allow', 'Ask', 'BlockStop', 'Deny', Function.constant('')),
    Match.exhaustive,
  );
});

/**
 * The context the plugin-freshness Policy adds at a session start in the session, whose environment names its
 * configuration folder (`CLAUDE_CONFIG_DIR`).
 */
export const pluginStart = (options: Schema.Json, session: PluginSession) => {
  return pluginStartWith(options, session, {
    CLAUDE_CONFIG_DIR: session.config,
  });
};
