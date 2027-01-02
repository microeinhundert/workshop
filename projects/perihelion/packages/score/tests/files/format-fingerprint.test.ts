import { assert, layer } from '@effect/vitest';
import { isJsonArray, isJsonObject } from '@microeinhundert/effect-kit';
import { requireStageFields, type StageStruct } from '@microeinhundert/perihelion-remote-control/stage-reference';
import { Array, Effect, Record, Schema } from 'effect';
import { Digest } from 'effect/crypto';

import { MUSIC_STRUCT, SCORE_STRUCT } from '#src/shared/model/document-structs.ts';
import { MUSIC_VERSION } from '#src/shared/model/music.ts';
import { SCORE_VERSION } from '#src/shared/model/score.ts';
import { parseJson } from '#tests/helpers/package-files.ts';

/**
 * What the reference says of the fields without the words that describe them, which may be put better.
 */
const undescribed = (value: Schema.Json): Schema.Json => {
  if (isJsonArray(value)) {
    return Array.map(value, undescribed);
  }

  if (!isJsonObject(value)) {
    return value;
  }

  const told = Record.filter(value, (_, field) => {
    return field !== 'description';
  });

  return Record.map(told, undescribed);
};

/**
 * Writes a value as JSON.
 */
const writeJson = Schema.encodeEffect(Schema.fromJsonString(Schema.Unknown));

/**
 * The fingerprint of the fields of a document: their names,
 * their types, their limits and what they are without a value.
 */
const fingerprintOf = Effect.fnUntraced(function* (struct: StageStruct) {
  const digest = yield* Digest.Digest;
  const fields = yield* Effect.fromResult(requireStageFields(struct));
  const told = yield* writeJson(fields);
  const reference = yield* parseJson(told);
  const text = yield* writeJson(undescribed(reference));

  return yield* digest.digestHex(Digest.sha256, new TextEncoder().encode(text));
});

layer(Digest.layerWebCrypto)('The version of a format', (it) => {
  // Where this fails, the fields have changed. Once a version has been released, raise it
  // and write the step that turns an older document into a new one. Then take the new fingerprint.
  it.effect.each([
    {
      document: 'the music of a Track',
      fingerprint: 'b5f9ae8dc541c1cd43669a52ef9665797ebe78c8b17eadc75e37d0a587288bac',
      now: MUSIC_VERSION,
      struct: MUSIC_STRUCT,
      version: 1,
    },
    {
      document: 'a Score',
      fingerprint: '8a852c3f2fe2acd54c47c8a1e427457f3ac8c37dd8c7cb820fe4586b4b7adbae',
      now: SCORE_VERSION,
      struct: SCORE_STRUCT,
      version: 1,
    },
  ])('belongs to the fields of $document', ({ fingerprint, now, struct, version }) => {
    return Effect.gen(function* () {
      const found = yield* fingerprintOf(struct);

      assert.deepStrictEqual(
        {
          fingerprint: found,
          version: now,
        },
        {
          fingerprint,
          version,
        },
      );
    });
  });
});
