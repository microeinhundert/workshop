import { assert, describe, it } from '@effect/vitest';
import { Effect, Option } from 'effect';

import { checkClaudeManifest } from '#src/features/claude/model/claude-manifest.ts';
import type { Target } from '#src/features/plugin/model/check-options.ts';
import { briefOf, CLAUDE_MANIFEST, expectEqual, manifestSnapshot } from '#tests/helpers/claude-check.ts';
import { snapshotOf } from '#tests/helpers/plugin-snapshot.ts';

/**
 * The brief diagnostics of the manifest rules for the valid manifest with some fields replaced.
 */
const briefOfFields = (fields: Parameters<typeof manifestSnapshot>[0], target: Target = 'package') => {
  return Effect.map(manifestSnapshot(fields), (snapshot) => {
    return briefOf(checkClaudeManifest(snapshot, target).diagnostics);
  });
};

describe('Claude manifest rules (name and identity)', () => {
  describe('the name', () => {
    it.effect('reports each broken name with its severity', () => {
      return Effect.gen(function* () {
        yield* expectEqual(
          briefOfFields({
            name: 'DemoPlugin',
          }),
          [`warning manifest_name_not_kebab_case ${CLAUDE_MANIFEST}`],
        );
        yield* expectEqual(
          briefOfFields({
            name: 'demo plugin',
          }),
          [`error manifest_name_has_whitespace ${CLAUDE_MANIFEST}`],
        );
        yield* expectEqual(
          briefOfFields({
            name: 'claude-tools',
          }),
          [`error manifest_name_reserved ${CLAUDE_MANIFEST}`],
        );
        yield* expectEqual(
          briefOfFields({
            name: 'my-claude-tools',
          }),
          [`warning manifest_name_mentions_claude ${CLAUDE_MANIFEST}`],
        );
        yield* expectEqual(
          briefOfFields({
            name: 4,
          }),
          [`error manifest_name_wrong_type ${CLAUDE_MANIFEST}`],
        );
      });
    });

    it.effect('reports a missing name and gives no name', () => {
      return Effect.gen(function* () {
        const snapshot = yield* snapshotOf({
          [CLAUDE_MANIFEST]: {
            author: {
              name: 'a',
            },
            description: 'd',
            version: '1.0.0',
          },
        });

        const check = checkClaudeManifest(snapshot, 'package');

        assert.deepStrictEqual(briefOf(check.diagnostics), [`error manifest_name_missing ${CLAUDE_MANIFEST}`]);
        assert.deepStrictEqual(
          Option.map(check.manifest, (manifest) => {
            return manifest.name;
          }),
          Option.some(Option.none()),
        );
      });
    });
  });

  describe('the identity fields', () => {
    it.effect('warns of a missing version, description and author', () => {
      return Effect.gen(function* () {
        const snapshot = yield* snapshotOf({
          [CLAUDE_MANIFEST]: {
            name: 'example',
          },
        });

        assert.deepStrictEqual(briefOf(checkClaudeManifest(snapshot, 'package').diagnostics), [
          `warning manifest_version_missing ${CLAUDE_MANIFEST}`,
          `warning manifest_description_missing ${CLAUDE_MANIFEST}`,
          `warning manifest_author_missing ${CLAUDE_MANIFEST}`,
        ]);
      });
    });

    it.effect('warns of a version that is no semantic version', () => {
      return Effect.gen(function* () {
        yield* expectEqual(
          briefOfFields({
            version: 'one',
          }),
          [`warning manifest_version_not_semver ${CLAUDE_MANIFEST}`],
        );
        yield* expectEqual(
          briefOfFields({
            version: '2.0.0-rc.1',
          }),
          [],
        );
        yield* expectEqual(
          briefOfFields({
            version: 2,
          }),
          [`error manifest_version_wrong_type ${CLAUDE_MANIFEST}`],
        );
      });
    });

    it.effect('refuses an author that is no object or has no string name', () => {
      return Effect.gen(function* () {
        yield* expectEqual(
          briefOfFields({
            author: 'someone',
          }),
          [`error manifest_author_wrong_type ${CLAUDE_MANIFEST}`],
        );
        yield* expectEqual(
          briefOfFields({
            author: {},
          }),
          [`error manifest_author_name_missing ${CLAUDE_MANIFEST}`],
        );
        yield* expectEqual(
          briefOfFields({
            author: {
              name: 1,
            },
          }),
          [`error manifest_author_name_missing ${CLAUDE_MANIFEST}`],
        );
        yield* expectEqual(
          briefOfFields({
            author: {
              email: 1,
              name: 'a',
              url: 2,
            },
          }),
          [`error manifest_author.email_wrong_type ${CLAUDE_MANIFEST}`, `error manifest_author.url_wrong_type ${CLAUDE_MANIFEST}`],
        );
        yield* expectEqual(
          briefOfFields({
            author: {
              email: 'a@b.c',
              name: 'a',
              url: 'https://a.b',
            },
          }),
          [],
        );
      });
    });

    it.effect('refuses a homepage that is no absolute URL', () => {
      return Effect.gen(function* () {
        yield* expectEqual(
          briefOfFields({
            homepage: 'not a url',
          }),
          [`error manifest_homepage_not_url ${CLAUDE_MANIFEST}`],
        );
        yield* expectEqual(
          briefOfFields({
            homepage: 1,
          }),
          [`error manifest_homepage_wrong_type ${CLAUDE_MANIFEST}`],
        );
        yield* expectEqual(
          briefOfFields({
            homepage: 'http://example.com',
          }),
          [],
        );
      });
    });
  });
});
