import { Array, Effect, Option, Path, pipe, Predicate, Record, Schema, String } from 'effect';

import { readDecoded } from '#src/features/plugins/api/decoded-file.ts';
import type { PluginRef } from '#src/features/plugins/model/plugin-freshness.ts';
import { oldestVersion } from '#src/features/plugins/model/plugin-version.ts';
import { sessionVariable } from '#src/shared/lib/session-variable.ts';
import { liesWithin } from '#src/shared/model/path-containment.ts';

/**
 * One install of a plugin in Claude Code's registry (`plugins/installed_plugins.json`), reduced to what the check
 * reads.
 */
const InstallSchema = Schema.Struct({
  installPath: Schema.optionalKey(Schema.String),
  projectPath: Schema.optionalKey(Schema.String),
  version: Schema.optionalKey(Schema.String),
});

/**
 * One install of a plugin in the registry.
 */
type Install = typeof InstallSchema.Type;

/**
 * The registry: the installs of each `<plugin>@<marketplace>`.
 */
const RegistrySchema = Schema.Struct({
  plugins: Schema.Record(Schema.String, Schema.Array(InstallSchema)),
});

/**
 * Decodes the registry from its text.
 */
const decodeRegistry = Schema.decodeUnknownEffect(Schema.fromJsonString(RegistrySchema));

/**
 * An installed plugin and the version the session runs: the oldest plain version among the installs that apply to the
 * session's checkout, with the folder of the plugin in the cache.
 */
export interface InstalledPlugin {
  readonly cacheFolder: string;
  readonly ref: PluginRef;
  readonly version: string;
}

/**
 * The Claude Code configuration folder (`CLAUDE_CONFIG_DIR`, else `~/.claude`), none when neither is known.
 */
export const claudeConfigFolder = Effect.fnUntraced(function* () {
  const path = yield* Path.Path;
  const configured = yield* sessionVariable('CLAUDE_CONFIG_DIR');
  const home = yield* sessionVariable('HOME');

  return Option.orElse(configured, () => {
    return Option.map(home, (found) => {
      return path.join(found, '.claude');
    });
  });
});

/**
 * The plugin a registry key names, `<plugin>@<marketplace>`; none for a key of another form.
 */
const refOf = (key: string): Option.Option<PluginRef> => {
  return pipe(
    key,
    String.lastIndexOf('@'),
    Option.flatMap((index) => {
      const marketplace = pipe(key, String.slice(index + 1));
      const name = pipe(key, String.slice(0, index));

      if (String.isEmpty(name) || String.isEmpty(marketplace)) {
        return Option.none<PluginRef>();
      }

      return Option.some<PluginRef>({
        marketplace,
        name,
      });
    }),
  );
};

/**
 * Whether an install was made for every project or for the checkout the session works in.
 */
const appliesTo = (path: Path.Path, root: string) => {
  return (install: Install): boolean => {
    return Predicate.isUndefined(install.projectPath) || liesWithin(path, root, install.projectPath);
  };
};

/**
 * Whether an install lies directly in the plugin's folder of the cache, not in a folder a plugin is loaded from.
 */
const isCached = (path: Path.Path, cacheFolder: string) => {
  return (install: Install): boolean => {
    return Predicate.isNotUndefined(install.installPath) && path.dirname(install.installPath) === cacheFolder;
  };
};

/**
 * The versions of the installs that apply to the checkout and lie in the cache.
 */
const cachedInstallVersions = (applies: Predicate.Predicate<Install>, cached: Predicate.Predicate<Install>, installs: readonly Install[]) => {
  return Array.flatMap(installs, (install) => {
    if (!applies(install) || !cached(install)) {
      return Array.empty<string>();
    }

    return Option.toArray(Option.fromUndefinedOr(install.version));
  });
};

/**
 * The installed plugin a registry entry names, on the oldest plain version of its installs that the session runs; none
 * for a key that is no `<plugin>@<marketplace>` or when no install applies.
 */
const installedPlugin = (path: Path.Path, config: string, root: string) => {
  return ([key, installs]: readonly [string, readonly Install[]]): Option.Option<InstalledPlugin> => {
    return Option.flatMap(refOf(key), (ref) => {
      const cacheFolder = path.join(config, 'plugins', 'cache', ref.marketplace, ref.name);

      const versions = cachedInstallVersions(appliesTo(path, root), isCached(path, cacheFolder), installs);

      return Option.map(oldestVersion(versions), (version) => {
        return {
          cacheFolder,
          ref,
          version,
        };
      });
    });
  };
};

/**
 * The installed plugins the session's checkout runs, read from the registry of the configuration folder: those whose
 * install lies in the plugin cache (`plugins/cache/<marketplace>/<plugin>/<version>`, not a folder a plugin is loaded
 * from), on a plain version, and made for every project or for the checkout. Nothing for a registry that is missing,
 * unreadable or of another shape.
 */
export const installedPlugins = Effect.fn('installedPlugins')(function* (config: string, root: string) {
  const path = yield* Path.Path;
  const registry = yield* readDecoded(path.join(config, 'plugins', 'installed_plugins.json'), decodeRegistry);

  const registered = Option.match(registry, {
    onNone: () => {
      return Record.empty<string, readonly Install[]>();
    },
    onSome: ({ plugins }) => {
      return plugins;
    },
  });

  return pipe(Record.toEntries(registered), Array.map(installedPlugin(path, config, root)), Array.getSomes);
});
