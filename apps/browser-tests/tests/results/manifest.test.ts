import { assert, describe, it } from '@effect/vitest';
import { assertNone, assertSome } from '@effect/vitest/utils';
import { Effect, Schema, Struct } from 'effect';

import { CaseResultSchema, type CasesManifest, ManifestFileSchema } from '#src/results/manifest.ts';

/**
 * A passed case as its manifest entry.
 */
const PASSED_CASE = {
  id: 'completed-generation-in-gallery',
  seededState: 'One completed generation.',
  steps: [
    {
      action: 'Open the gallery.',
      expected: 'It shows one generation.',
    },
  ],
  userStory: 'As a user, I find my generation.',
  usesOneOffBuilder: false,
  verdict: 'passed',
  video: 'completed-generation-in-gallery.mp4',
};

/**
 * Reads a manifest entry.
 */
const decodeCase = Schema.decodeUnknownEffect(CaseResultSchema);

/**
 * Reads a manifest file.
 */
const decodeFile = Schema.decodeEffect(ManifestFileSchema);

/**
 * Writes a manifest file.
 */
const encodeFile = Schema.encodeEffect(ManifestFileSchema);

describe('Manifest', () => {
  it.effect('reads a manifest file back as it was written', () => {
    return Effect.gen(function* () {
      const passed = yield* decodeCase(PASSED_CASE);

      const written: CasesManifest = {
        cases: [passed],
        kind: 'cases',
        notTested: [
          {
            reason: 'Over the limit of cases for one run.',
            userStory: 'As a user, I delete a generation.',
          },
        ],
      };

      const text = yield* encodeFile(written);
      const manifest = yield* decodeFile(text);

      assert.deepStrictEqual(manifest, written);
    });
  });

  it.effect('reads a manifest with nothing to test', () => {
    return Effect.gen(function* () {
      const manifest = yield* decodeFile('{"kind":"nothing-to-test","reason":"A pure refactor."}');

      assert.deepStrictEqual(manifest, {
        kind: 'nothing-to-test',
        reason: 'A pure refactor.',
      });
    });
  });

  it.effect('reads an inconclusive case with its explanation', () => {
    return Effect.gen(function* () {
      const inconclusive = yield* decodeCase({
        ...PASSED_CASE,
        explanation: 'The spec still failed after 2 repairs.',
        verdict: 'inconclusive',
      });

      assert.strictEqual(inconclusive.verdict, 'inconclusive');
      assertSome(inconclusive.explanation, 'The spec still failed after 2 repairs.');
    });
  });

  it.effect('reads a passed case without an explanation or a screenshot', () => {
    return Effect.gen(function* () {
      const passed = yield* decodeCase(PASSED_CASE);

      assertNone(passed.explanation);
      assertNone(passed.screenshot);
      assertSome(passed.video, 'completed-generation-in-gallery.mp4');
    });
  });

  it.effect('reads a failed case with its explanation and screenshot', () => {
    return Effect.gen(function* () {
      const failed = yield* decodeCase({
        ...PASSED_CASE,
        explanation: 'The gallery was empty.',
        screenshot: 'completed-generation-in-gallery.png',
        verdict: 'failed',
      });

      assert.strictEqual(failed.verdict, 'failed');
      assertSome(failed.explanation, 'The gallery was empty.');
      assertSome(failed.screenshot, 'completed-generation-in-gallery.png');
    });
  });

  it.effect.each([
    {
      entry: {
        ...PASSED_CASE,
        verdict: 'skipped',
      },
      name: 'an unknown verdict',
    },
    {
      entry: {
        ...PASSED_CASE,
        steps: [],
      },
      name: 'a case without steps',
    },
    {
      entry: Struct.omit(PASSED_CASE, ['userStory']),
      name: 'a case without a user story',
    },
    {
      entry: {
        ...PASSED_CASE,
        video: '../outside.mp4',
      },
      name: 'a video outside the results folder',
    },
  ])('rejects $name', ({ entry }) => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(decodeCase(entry));

      assert.strictEqual(failure._tag, 'SchemaError');
    });
  });

  it.effect('rejects a manifest file that is not JSON', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(decodeFile('not json'));

      assert.strictEqual(failure._tag, 'SchemaError');
    });
  });
});
