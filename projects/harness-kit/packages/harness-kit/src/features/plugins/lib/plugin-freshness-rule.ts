import { Array, Effect, Option } from 'effect';

import type { RuleRun } from '#src/features/config/lib/built-in-constructor.ts';
import type { HookInput } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { marketplaceVersion } from '#src/features/plugins/api/marketplace-version.ts';
import { cachedVersions } from '#src/features/plugins/api/plugin-cache.ts';
import { type InstalledPlugin, installedPlugins } from '#src/features/plugins/api/plugin-installs.ts';
import { type PluginFreshnessOptions, type PluginFreshnessSettings, pluginFreshnessSettings } from '#src/features/plugins/model/plugin-freshness-options.ts';
import { isChecked, staleNote, type StalePlugin } from '#src/features/plugins/model/plugin-freshness.ts';
import { isOlderThan, newestVersion } from '#src/features/plugins/model/plugin-version.ts';
import { sessionStartRule } from '#src/features/session/lib/session-start-check.ts';
import { claudeConfigFolder } from '#src/shared/lib/claude-config-folder.ts';
import { shownName } from '#src/shared/model/printed-text.ts';

/**
 * The plugin when a newer version lies beside it in the cache or in the marketplace's
 * checkout: the newest of them, the cache's when both name the same version.
 */
const staleness = Effect.fnUntraced(function* (config: string, plugin: InstalledPlugin) {
  const folders = yield* cachedVersions(plugin.cacheFolder);
  const cache = newestVersion(folders);
  const marketplace = yield* marketplaceVersion(config, plugin.ref);

  const newest = newestVersion(Array.getSomes([cache, marketplace]));

  return Option.flatMap(newest, (newer): Option.Option<StalePlugin> => {
    if (!isOlderThan(plugin.version, newer)) {
      return Option.none();
    }

    return Option.some({
      installed: plugin.version,
      newer,
      ref: plugin.ref,
      source: Option.contains(cache, newer) ? 'cache' : 'marketplace',
    });
  });
});

/**
 * The notes of a plugin check in the checkout at `root`: one per checked plugin that runs an older version than the one
 * beside it, none when the configuration folder, the registry or the cache cannot be read.
 */
const pluginNotes = Effect.fn('pluginNotes')(function* (root: string, settings: PluginFreshnessSettings) {
  const config = yield* claudeConfigFolder();

  if (Option.isNone(config)) {
    return Array.empty<string>();
  }

  const installed = yield* installedPlugins(config.value, root);

  const stale = yield* Effect.forEach(
    Array.filter(installed, ({ ref }) => {
      return isChecked(settings, ref);
    }),
    (plugin) => {
      return staleness(config.value, plugin);
    },
    {
      concurrency: 1,
    },
  );

  return Array.map(Array.getSomes(stale), staleNote);
});

/**
 * The context when the check could not finish, with the reason.
 */
const uncheckedPlugins = (root: string, reason: string): string => {
  return `The installed plugins were not checked for newer versions (session in ${shownName(root)}): ${reason}.`;
};

/**
 * The plugin-freshness Policy's rule for the given options: at a session
 * start, names each checked plugin older than the newest version beside it.
 */
export const pluginFreshnessRule = (options: PluginFreshnessOptions): RuleRun => {
  const settings = pluginFreshnessSettings(options);

  return (input: HookInput) => {
    return sessionStartRule(
      {
        check: (root) => {
          return pluginNotes(root, settings);
        },
        unchecked: uncheckedPlugins,
      },
      settings.deadline,
    )(input);
  };
};
