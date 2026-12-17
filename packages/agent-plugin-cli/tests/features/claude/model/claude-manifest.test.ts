import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Option } from 'effect';

import { checkClaudeManifest, COMPONENT_FIELDS } from '#src/features/claude/model/claude-manifest.ts';
import { briefOf, CLAUDE_MANIFEST, manifestSnapshot, VALID_MANIFEST } from '#tests/helpers/claude-check.ts';
import { snapshotOf } from '#tests/helpers/plugin-snapshot.ts';

describe('Claude manifest rules', () => {
  it('lists the component fields', () => {
    assert.deepStrictEqual(COMPONENT_FIELDS, ['agents', 'commands', 'hooks', 'lspServers', 'mcpServers', 'outputStyles', 'skills']);
  });

  describe('a manifest that cannot be read', () => {
    it.effect('reports malformed JSON, a non-object and invalid UTF-8', () => {
      return Effect.gen(function* () {
        const malformed = yield* snapshotOf({
          [CLAUDE_MANIFEST]: '{',
        });

        const array = yield* snapshotOf({
          [CLAUDE_MANIFEST]: '[]',
        });

        const binary = yield* snapshotOf({
          [CLAUDE_MANIFEST]: new Uint8Array([0xff, 0xfe, 0xfd]),
        });

        const checks = Array.map([malformed, array, binary], (snapshot) => {
          return checkClaudeManifest(snapshot, 'package');
        });

        assert.deepStrictEqual(
          Array.map(checks, (check) => {
            return briefOf(check.diagnostics);
          }),
          [[`error manifest_json_malformed ${CLAUDE_MANIFEST}`], [`error manifest_wrong_type ${CLAUDE_MANIFEST}`], [`error manifest_unreadable ${CLAUDE_MANIFEST}`]],
        );
        assert.isTrue(
          Array.every(checks, (check) => {
            return Option.isNone(check.manifest);
          }),
        );
      });
    });

    it.effect('reports a manifest that is a folder', () => {
      return Effect.gen(function* () {
        const snapshot = yield* snapshotOf({
          [`${CLAUDE_MANIFEST}/x`]: '{}',
        });

        const check = checkClaudeManifest(snapshot, 'package');

        assert.deepStrictEqual(briefOf(check.diagnostics), [`error manifest_not_file ${CLAUDE_MANIFEST}`]);
        assert.isTrue(Option.isNone(check.manifest));
      });
    });
  });

  describe('a plugin without a manifest', () => {
    it.effect('warns for a package and refuses for a submission, with an empty manifest', () => {
      return Effect.gen(function* () {
        const snapshot = yield* snapshotOf({
          'README.md': 'x',
        });

        const packaged = checkClaudeManifest(snapshot, 'package');
        const submitted = checkClaudeManifest(snapshot, 'submission');

        assert.deepStrictEqual(briefOf(packaged.diagnostics), [`warning manifest_missing ${CLAUDE_MANIFEST}`]);
        assert.deepStrictEqual(briefOf(submitted.diagnostics), [`error manifest_missing ${CLAUDE_MANIFEST}`]);
        assert.deepStrictEqual(
          packaged.manifest,
          Option.some({
            json: {},
            name: Option.none(),
            version: Option.none(),
          }),
        );
      });
    });
  });

  describe('a valid manifest', () => {
    it.effect('passes without a diagnostic and gives its name and version', () => {
      return Effect.gen(function* () {
        const snapshot = yield* manifestSnapshot({
          homepage: 'https://example.com',
          hooks: {},
          keywords: ['a'],
          skills: [],
        });

        const check = checkClaudeManifest(snapshot, 'submission');

        assert.deepStrictEqual(check.diagnostics, []);
        assert.deepStrictEqual(
          Option.map(check.manifest, (manifest) => {
            return [manifest.name, manifest.version];
          }),
          Option.some([Option.some('example'), Option.some('1.0.0')]),
        );
        assert.deepStrictEqual(VALID_MANIFEST.name, 'example');
      });
    });
  });
});
