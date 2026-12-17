import { assert } from '@effect/vitest';
import { Array, Effect, Option, pipe, type Schema, String, Struct } from 'effect';

import { PLATFORMS } from '#src/app/platforms.ts';
import type { Target } from '#src/features/plugin/model/check-options.ts';
import { checkPlugin } from '#src/features/plugin/model/plugin-check.ts';
import type { PluginSnapshot } from '#src/features/plugin/model/plugin-snapshot.ts';
import { MCP_PLUGIN_FILES } from '#tests/helpers/plugin-fixture.ts';
import { mcpPluginSnapshot, type SnapshotContent } from '#tests/helpers/plugin-snapshot.ts';

/**
 * A JSON object, as a manifest or listing holds it.
 */
export type JsonFields = {
  readonly [Key in string]: Schema.Json;
};

/**
 * Extra files of an in-memory plugin, by path.
 */
export type ExtraFiles = {
  readonly [Key in string]: SnapshotContent;
};

/**
 * What a check expects of the codes a plugin is reported with.
 */
export interface Expectation {
  /**
   * Whether the codes are exactly the expected ones.
   */
  readonly exact?: boolean;
  /**
   * The codes that must be among the reported ones.
   */
  readonly expected?: readonly string[];
  /**
   * The target the plugin is checked as; a package by default.
   */
  readonly target?: Target;
  /**
   * The codes that must not be among the reported ones.
   */
  readonly unexpected?: readonly string[];
}

/**
 * An expectation of the portable MCP plugin with `plugin.json` fields or listing fields replaced; a `null` field is
 * absent.
 */
export interface FieldsExpectation extends Expectation {
  /**
   * The fields that replace those of the fixture.
   */
  readonly fields: JsonFields;
  /**
   * Further files of the plugin.
   */
  readonly files?: ExtraFiles;
}

/**
 * An expectation of a given plugin snapshot.
 */
export interface SnapshotExpectation extends Expectation {
  /**
   * The plugin to check.
   */
  readonly snapshot: Effect.Effect<PluginSnapshot, Schema.SchemaError>;
}

/**
 * The listing of the portable MCP fixture, which a scenario patches.
 */
const BASE_INTERFACE = MCP_PLUGIN_FILES['plugin.json'].extensions['com.openai'].interface;

/**
 * A text of a character repeated, for texts over a limit.
 */
export const repeated = (character: string, count: number) => {
  return pipe(character, String.repeat(count));
};

/**
 * The codes of the diagnostics of a plugin checked as the given target, in order.
 */
export const codesOfSnapshot = (snapshot: PluginSnapshot, target: Target) => {
  const report = checkPlugin(snapshot, PLATFORMS, {
    catalog: Option.none(),
    platform: Option.none(),
    target,
  });

  return Array.map(report.diagnostics, (diagnostic) => {
    return diagnostic.code;
  });
};

/**
 * The portable MCP plugin with its `plugin.json` fields replaced; a `null` field is absent.
 */
export const manifestWith = (fields: JsonFields, files: ExtraFiles = {}) => {
  return mcpPluginSnapshot({
    ...files,
    'plugin.json': Struct.assign(MCP_PLUGIN_FILES['plugin.json'], fields),
  });
};

/**
 * The portable MCP plugin whose listing has the given fields replaced; a `null` field is absent.
 */
export const interfaceWith = (fields: JsonFields, files: ExtraFiles = {}) => {
  return manifestWith(
    {
      extensions: {
        'com.openai': {
          interface: Struct.assign(BASE_INTERFACE, fields),
        },
      },
    },
    files,
  );
};

/**
 * Asserts that the codes hold every expected code and none of the unexpected ones, or exactly the expected ones.
 */
export const assertCodes = (codes: readonly string[], expectation: Expectation) => {
  const expected = expectation.expected ?? [];

  if (expectation.exact === true) {
    assert.deepStrictEqual(codes, expected);
  }

  Array.forEach(expected, (code) => {
    assert.include(codes, code);
  });
  Array.forEach(expectation.unexpected ?? [], (code) => {
    assert.notInclude(codes, code);
  });
};

/**
 * Checks the codes a given snapshot is reported with.
 */
export const expectSnapshot = (spec: SnapshotExpectation) => {
  return Effect.map(spec.snapshot, (snapshot) => {
    assertCodes(codesOfSnapshot(snapshot, spec.target ?? 'package'), spec);
  });
};

/**
 * Checks the codes the portable MCP plugin with replaced `plugin.json` fields is reported with.
 */
export const expectManifest = (spec: FieldsExpectation) => {
  return expectSnapshot({
    ...spec,
    snapshot: manifestWith(spec.fields, spec.files),
  });
};

/**
 * Checks the codes the portable MCP plugin with replaced listing fields is reported with.
 */
export const expectInterface = (spec: FieldsExpectation) => {
  return expectSnapshot({
    ...spec,
    snapshot: interfaceWith(spec.fields, spec.files),
  });
};
