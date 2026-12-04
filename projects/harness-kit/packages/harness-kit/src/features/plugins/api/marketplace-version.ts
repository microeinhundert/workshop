import { Array, Effect, Option, Path, Predicate, Schema } from 'effect';

import { readDecoded } from '#src/features/plugins/api/decoded-file.ts';
import type { PluginRef } from '#src/features/plugins/model/plugin-freshness.ts';
import { pluginVersion } from '#src/features/plugins/model/plugin-version.ts';
import { liesWithin } from '#src/shared/model/path-containment.ts';

/**
 * The marketplace's file of its plugins, reduced to what the check reads: each plugin's name, source and version.
 */
const MarketplaceSchema = Schema.Struct({
  plugins: Schema.Array(
    Schema.Struct({
      name: Schema.String,
      source: Schema.optionalKey(Schema.Unknown),
      version: Schema.optionalKey(Schema.String),
    }),
  ),
});

/**
 * The manifest of a plugin, reduced to its version.
 */
const ManifestSchema = Schema.Struct({
  version: Schema.optionalKey(Schema.String),
});

/**
 * Decodes the marketplace's file from its text.
 */
const decodeMarketplace = Schema.decodeUnknownEffect(Schema.fromJsonString(MarketplaceSchema));

/**
 * Decodes a plugin's manifest from its text.
 */
const decodeManifest = Schema.decodeUnknownEffect(Schema.fromJsonString(ManifestSchema));

/**
 * The plain version a text names, none for no text or text that is no plain version.
 */
const plainVersion = (version: string | undefined) => {
  return Option.flatMap(Option.fromUndefinedOr(version), pluginVersion);
};

/**
 * The version in the manifest of a plugin whose source is a folder below the marketplace's checkout; none for another
 * kind of source, a folder outside the checkout, a missing manifest or a version that is not plain.
 */
const manifestVersion = Effect.fnUntraced(function* (checkout: string, source: string) {
  const path = yield* Path.Path;

  if (!liesWithin(path, path.join(checkout, source), checkout)) {
    return Option.none<string>();
  }

  const manifest = yield* readDecoded(path.join(checkout, source, '.claude-plugin', 'plugin.json'), decodeManifest);

  return Option.flatMap(manifest, ({ version }) => {
    return plainVersion(version);
  });
});

/**
 * A plugin the marketplace's file lists.
 */
type ListedPlugin = (typeof MarketplaceSchema.Type)['plugins'][number];

/**
 * The plain version of a listed plugin: the one the marketplace's file names, else the one in the manifest of its folder
 * when its source is a path.
 */
const listedVersion = Effect.fnUntraced(function* (checkout: string, plugin: ListedPlugin) {
  const named = plainVersion(plugin.version);
  const source = Option.liftPredicate(plugin.source, Predicate.isString);

  if (Option.isSome(named) || Option.isNone(source)) {
    return named;
  }

  return yield* manifestVersion(checkout, source.value);
});

/**
 * The plain version the marketplace's checkout (`plugins/marketplaces/<marketplace>`) holds of a plugin: the one its
 * `marketplace.json` names, else the one in the manifest of the plugin's folder when its source is a path below the
 * checkout. None for a missing checkout, a plugin it does not list or a version that is not plain.
 */
export const marketplaceVersion = Effect.fn('marketplaceVersion')(function* (config: string, ref: PluginRef) {
  const path = yield* Path.Path;
  const checkout = path.join(config, 'plugins', 'marketplaces', ref.marketplace);
  const marketplace = yield* readDecoded(path.join(checkout, '.claude-plugin', 'marketplace.json'), decodeMarketplace);

  const listed = Option.flatMap(marketplace, ({ plugins }) => {
    return Array.findFirst(plugins, (plugin) => {
      return plugin.name === ref.name;
    });
  });

  if (Option.isNone(listed)) {
    return Option.none<string>();
  }

  return yield* listedVersion(checkout, listed.value);
});
