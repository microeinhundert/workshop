import { assert } from '@effect/vitest';
import { Array, Effect, Function, Option } from 'effect';

import { CHATGPT_SKILLS } from '#src/features/chatgpt/model/chatgpt-platform.ts';
import type { Catalog } from '#src/features/plugin/model/check-options.ts';
import type { PluginSnapshot } from '#src/features/plugin/model/plugin-snapshot.ts';
import type { SkillDialect } from '#src/features/skill/model/skill-dialect.ts';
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
 * How a host that advises the conventions reads skills, as Claude Code does: a skill that breaks them loads anyway.
 */
export const ADVISED_SKILLS: SkillDialect = {
  conventions: 'advised',
  folderDiagnostics: Function.constant([]),
  maxIdentity: Option.none(),
};

/**
 * Checks the `skills` folder of a snapshot, with no plugin name and no catalog unless given.
 */
export const checkSkillsOf = (snapshot: PluginSnapshot, catalog: Option.Option<Catalog> = Option.none(), pluginName: Option.Option<string> = Option.none()) => {
  return checkSkills({
    catalog,
    dialect: CHATGPT_SKILLS,
    folder: 'skills',
    pluginName,
    snapshot,
  });
};

/**
 * Checks the skills of the valid bound plugin with the given files replaced or added.
 */
export const checkOf = (files: { readonly [path: string]: SnapshotContent }, dialect: SkillDialect = CHATGPT_SKILLS) => {
  return Effect.map(pluginSnapshot(files), (snapshot) => {
    return checkSkills({
      catalog: Option.none(),
      dialect,
      folder: 'skills',
      pluginName: Option.none(),
      snapshot,
    });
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
