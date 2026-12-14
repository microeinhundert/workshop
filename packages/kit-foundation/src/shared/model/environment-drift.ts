import { Array, Equivalence, Function, Option, Order, pipe, Schema } from 'effect';

import type { SupportedEnvironment } from '#src/app/supported-environment.ts';

/**
 * The fields of a tool's `package.json` that say where it runs, each optional: the platforms npm installs it on and the
 * range of Node.js versions.
 */
const ManifestEnvironmentSchema = Schema.Struct({
  engines: Schema.optionalKey(
    Schema.Struct({
      node: Schema.optionalKey(Schema.String),
    }),
  ),
  os: Schema.optionalKey(Schema.Array(Schema.String)),
});

/**
 * Reads where a manifest says its tool runs; none for a value that is no manifest.
 */
const decodeManifestEnvironment = Schema.decodeUnknownOption(ManifestEnvironmentSchema);

/**
 * A list of platforms as a set: each once, in alphabetical order.
 */
const distinct = (platforms: readonly string[]): readonly string[] => {
  return pipe(platforms, Array.dedupe, Array.sort(Order.String));
};

/**
 * Whether two lists hold the same texts at the same places.
 */
const sameTexts = Array.makeEquivalence(Equivalence.strictEqual<string>());

/**
 * A set of platforms as a message names it.
 */
const listed = (platforms: readonly string[]) => {
  if (Array.isReadonlyArrayEmpty(platforms)) {
    return 'nothing';
  }

  return Array.join(platforms, ', ');
};

/**
 * The difference between the platforms a manifest's `os` lists and those the bin runs on, none where they are the same
 * set.
 */
const platformDrift = (environment: SupportedEnvironment, os: readonly string[]): Option.Option<string> => {
  const declared = distinct(os);

  const checked = distinct(
    Array.map(environment.platforms, ({ platform }) => {
      return platform;
    }),
  );

  if (sameTexts(declared, checked)) {
    return Option.none();
  }

  return Option.some(`The manifest’s \`os\` lists ${listed(declared)}, but the bin of ${environment.tool} runs on ${listed(checked)}.`);
};

/**
 * The difference between a manifest's `engines.node` and the oldest Node.js the bin asks for, none where the range is
 * that major version or newer.
 */
const nodeDrift = (environment: SupportedEnvironment, node: Option.Option<string>): Option.Option<string> => {
  const range = `>=${environment.minimumNodeMajor}.0.0`;

  if (Option.contains(node, range)) {
    return Option.none();
  }

  return Option.some(`The manifest’s \`engines.node\` is ${Option.getOrElse(node, Function.constant('not set'))}, but the bin of ${environment.tool} asks for Node.js ${environment.minimumNodeMajor} or newer (${range}).`);
};

/**
 * Where a tool's `package.json` and the environment its bin checks before it loads anything disagree, one sentence
 * each: the manifest's `os` against the bin's platforms and its `engines.node` against the bin's oldest Node.js
 * (`>=<major>.0.0`). None where both name the same, so a tool's test that asserts none over its own manifest fails when
 * one is raised without the other.
 */
export const manifestEnvironmentDrift = (environment: SupportedEnvironment, manifest: Schema.Json): readonly string[] => {
  const declared = decodeManifestEnvironment(manifest);

  const os = Option.flatMapNullishOr(declared, (held) => {
    return held.os;
  });

  const node = Option.flatMapNullishOr(declared, (held) => {
    return held.engines?.node;
  });

  return Array.getSomes([platformDrift(environment, Option.getOrElse(os, Function.constant([]))), nodeDrift(environment, node)]);
};
