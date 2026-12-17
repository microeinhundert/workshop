import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Function, type Schema } from 'effect';

import { submissionDiagnostics } from '#src/features/claude/model/submission-rules.ts';
import { messagesOf } from '#tests/helpers/check-snapshot.ts';
import { briefOf, CLAUDE_MANIFEST, expectEqual } from '#tests/helpers/claude-check.ts';
import { pngBytes } from '#tests/helpers/image-bytes.ts';
import { type SnapshotContent, snapshotOf } from '#tests/helpers/plugin-snapshot.ts';

/**
 * A README of 40 words, the least a submission needs.
 */
const README = Array.join(
  Array.makeBy(40, (index) => {
    return `word${index}`;
  }),
  ' ',
);

/**
 * The icon file the submission rules look for.
 */
const ICON = '.claude-plugin/icon.png';

/**
 * The brief diagnostics of the submission rules for a plugin of the given files whose manifest holds the given fields,
 * with a README and a license unless the files replace them.
 */
const submit = (
  files: {
    readonly [path: string]: SnapshotContent;
  },
  manifest: Schema.JsonObject = {},
  remote = false,
) => {
  return Effect.map(
    snapshotOf({
      [ICON]: pngBytes(512, 512),
      LICENSE: 'MIT',
      'README.md': README,
      ...files,
    }),
    (snapshot) => {
      return briefOf(
        submissionDiagnostics({
          json: manifest,
          remote,
          snapshot,
        }),
      );
    },
  );
};

describe('Submission rules', () => {
  it.effect('accepts a plugin with a README, a license, an icon and no remote server', () => {
    return expectEqual(submit({}), []);
  });

  describe('the README', () => {
    it.effect('refuses a missing README and one of fewer than 40 words', () => {
      return Effect.gen(function* () {
        const missing = yield* snapshotOf({
          [ICON]: pngBytes(512, 512),
          LICENSE: 'MIT',
        });

        assert.deepStrictEqual(
          briefOf(
            submissionDiagnostics({
              json: {},
              remote: false,
              snapshot: missing,
            }),
          ),
          ['error readme_missing README.md'],
        );
        yield* expectEqual(
          submit({
            'README.md': Array.join(Array.makeBy(39, Function.constant('w')), ' '),
          }),
          ['error readme_too_short README.md'],
        );
        yield* expectEqual(
          submit({
            'README.md': '  ',
          }),
          ['error readme_too_short README.md'],
        );
        yield* expectEqual(
          submit({
            'README.md': Array.join(Array.makeBy(40, Function.constant('w')), '\n'),
          }),
          [],
        );
      });
    });

    it.effect('counts the words in the message', () => {
      return Effect.gen(function* () {
        const snapshot = yield* snapshotOf({
          [ICON]: pngBytes(512, 512),
          LICENSE: 'MIT',
          'README.md': 'a b c',
        });

        const messages = messagesOf(
          submissionDiagnostics({
            json: {},
            remote: false,
            snapshot,
          }),
        );

        assert.deepStrictEqual(messages, ['must hold at least 40 words, not 3']);
      });
    });
  });

  describe('the license', () => {
    it.effect('refuses a plugin with no license file and no license field', () => {
      return Effect.gen(function* () {
        const snapshot = yield* snapshotOf({
          [ICON]: pngBytes(512, 512),
          'README.md': README,
        });

        assert.deepStrictEqual(
          briefOf(
            submissionDiagnostics({
              json: {},
              remote: false,
              snapshot,
            }),
          ),
          ['error license_missing LICENSE'],
        );
        assert.deepStrictEqual(
          briefOf(
            submissionDiagnostics({
              json: {
                license: '',
              },
              remote: false,
              snapshot,
            }),
          ),
          ['error license_missing LICENSE'],
        );
        assert.deepStrictEqual(
          briefOf(
            submissionDiagnostics({
              json: {
                license: 1,
              },
              remote: false,
              snapshot,
            }),
          ),
          ['error license_missing LICENSE'],
        );
      });
    });

    it.effect('accepts a license field or any of the license file names', () => {
      return Effect.gen(function* () {
        const snapshot = yield* snapshotOf({
          [ICON]: pngBytes(512, 512),
          'README.md': README,
        });

        const filed = yield* snapshotOf({
          [ICON]: pngBytes(512, 512),
          'LICENCE.txt': 'x',
          'README.md': README,
        });

        assert.deepStrictEqual(
          submissionDiagnostics({
            json: {
              license: 'MIT',
            },
            remote: false,
            snapshot,
          }),
          [],
        );
        assert.deepStrictEqual(
          submissionDiagnostics({
            json: {},
            remote: false,
            snapshot: filed,
          }),
          [],
        );
      });
    });
  });

  describe('the privacy policy', () => {
    it.effect('warns of a remote plugin without a privacyPolicyUrl', () => {
      return Effect.gen(function* () {
        yield* expectEqual(submit({}, {}, true), [`warning privacy_url_missing ${CLAUDE_MANIFEST}`]);
        yield* expectEqual(
          submit(
            {},
            {
              privacyPolicyUrl: 1,
            },
            true,
          ),
          [`warning privacy_url_missing ${CLAUDE_MANIFEST}`],
        );
        yield* expectEqual(
          submit(
            {},
            {
              privacyPolicyUrl: 'https://example.com/privacy',
            },
            true,
          ),
          [],
        );
        yield* expectEqual(submit({}, {}, false), []);
      });
    });
  });
});
