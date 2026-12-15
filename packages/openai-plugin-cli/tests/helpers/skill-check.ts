import { assert } from '@effect/vitest';
import { Array, Effect, Option } from 'effect';

import type { Catalog } from '#src/features/plugin/model/check-options.ts';
import type { PluginSnapshot } from '#src/features/plugin/model/plugin-snapshot.ts';
import { checkSkills } from '#src/features/skill/model/skill-rules.ts';
import type { Diagnostic } from '#src/shared/model/diagnostic.ts';
import { pluginSnapshot, type SnapshotContent } from '#tests/helpers/plugin-snapshot.ts';

/**
 * The catalog the catalog tests name: the skill `example`, which must defer to `stage_catalog`.
 */
export const CATALOG: Catalog = {
  skill: 'example',
  tool: 'stage_catalog',
};

/**
 * Checks the `skills` folder of a snapshot, with no plugin name and no catalog unless given.
 */
export const checkSkillsOf = (snapshot: PluginSnapshot, catalog: Option.Option<Catalog> = Option.none(), pluginName: Option.Option<string> = Option.none()) => {
  return checkSkills({
    catalog,
    folder: 'skills',
    pluginName,
    snapshot,
  });
};

/**
 * Checks the skills of the valid bound plugin with the given files replaced or added.
 */
export const checkOf = (files: { readonly [path: string]: SnapshotContent }) => {
  return Effect.map(pluginSnapshot(files), (snapshot) => {
    return checkSkillsOf(snapshot);
  });
};

/**
 * The codes of diagnostics, in order.
 */
export const codesOf = (diagnostics: readonly Diagnostic[]) => {
  return Array.map(diagnostics, (diagnostic) => {
    return diagnostic.code;
  });
};

/**
 * Asserts that an effect gives the expected value, so a test need not yield the effect inside a call argument.
 */
export const expectEqual = <Value, Failure>(actual: Effect.Effect<Value, Failure>, expected: Value) => {
  return Effect.map(actual, (value) => {
    assert.deepStrictEqual(value, expected);
  });
};

/**
 * The messages of diagnostics, one per line.
 */
export const messagesOf = (diagnostics: readonly Diagnostic[]) => {
  return Array.join(
    Array.map(diagnostics, (diagnostic) => {
      return diagnostic.message;
    }),
    '\n',
  );
};
