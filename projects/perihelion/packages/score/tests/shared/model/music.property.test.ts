import { assert, describe, it } from '@effect/vitest';
import { Effect, Schema } from 'effect';

import { Music } from '#src/shared/model/music.ts';
import { anyMusic } from '#tests/helpers/any-music.ts';
import { STRICT } from '#tests/helpers/refusals.ts';

/**
 * The file of a Track's music.
 */
const MusicFile = Schema.fromJsonString(Music);

/**
 * Whether the music of two Tracks is the same.
 */
const isSameMusic = Schema.toEquivalence(Schema.toType(Music));

describe('The music of a Track', () => {
  it.effect.prop('is read back from its file as it was written', [anyMusic], ([music]) => {
    return Effect.gen(function* () {
      const text = yield* Schema.encodeEffect(MusicFile)(music);
      const read = yield* Schema.decodeEffect(MusicFile, STRICT)(text);

      assert.isTrue(isSameMusic(read, music));
    });
  });
});
