import { assert } from '@effect/vitest';
import { Array, Effect, Option, type Schema, Struct } from 'effect';

import { claudePlatform } from '#src/features/claude/model/claude-platform.ts';
import type { Target } from '#src/features/plugin/model/check-options.ts';
import type { Diagnostic } from '#src/shared/model/diagnostic.ts';
import { type SnapshotContent, snapshotOf } from '#tests/helpers/plugin-snapshot.ts';

/**
 * The path of the Claude Code manifest.
 */
export const CLAUDE_MANIFEST = '.claude-plugin/plugin.json';

/**
 * A manifest every rule accepts without a diagnostic.
 */
export const VALID_MANIFEST = {
  author: {
    name: 'Example',
  },
  description: 'Keeps the work of a conversation.',
  name: 'example',
  version: '1.0.0',
};

/**
 * A snapshot of the valid manifest with some of its fields replaced and some files beside it.
 */
export const manifestSnapshot = (
  fields: {
    readonly [field: string]: Schema.Json;
  } = {},
  files: {
    readonly [path: string]: SnapshotContent;
  } = {},
) => {
  return snapshotOf({
    [CLAUDE_MANIFEST]: Struct.assign(VALID_MANIFEST, fields),
    ...files,
  });
};

/**
 * Asserts that an effect gives the expected value, so a test can yield the whole assertion.
 */
export const expectEqual = <Value, Failure, Requirements>(actual: Effect.Effect<Value, Failure, Requirements>, expected: Value) => {
  return Effect.map(actual, (value) => {
    assert.deepStrictEqual(value, expected);
  });
};

/**
 * A diagnostic as one line of its severity, code and file, to compare lists of them at a glance.
 */
export const briefOf = (diagnostics: readonly Diagnostic[]) => {
  return Array.map(diagnostics, (diagnostic) => {
    return `${diagnostic.severity} ${diagnostic.code} ${diagnostic.file}`;
  });
};

/**
 * Checks a Claude Code plugin of the given files, with no catalog.
 */
export const claudeCheck = (
  files: {
    readonly [path: string]: SnapshotContent;
  },
  target: Target = 'package',
) => {
  return Effect.map(snapshotOf(files), (snapshot) => {
    return claudePlatform.check(snapshot, {
      catalog: Option.none(),
      platform: Option.none(),
      target,
    });
  });
};
