import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, Schema } from 'effect';

import { Music } from '#src/shared/model/music.ts';
import { valuesNamed } from '#src/shared/model/named-values.ts';
import { Score } from '#src/shared/model/score.ts';
import { exampleJson, parseJson } from '#tests/helpers/package-files.ts';
import { STRICT } from '#tests/helpers/refusals.ts';

layer(NodeServices.layer)('The examples', (it) => {
  it.effect.each([
    {
      name: 'moments',
    },
    {
      name: 'short',
    },
    {
      name: 'tempo-change',
    },
  ])('hold the music and the Score of $name as the Schemas write them', ({ name }) => {
    return Effect.gen(function* () {
      const musicJson = yield* exampleJson(`${name}.music.json`);
      const scoreJson = yield* exampleJson(`${name}.score.json`);

      const music = yield* Schema.decodeUnknownEffect(Music, STRICT)(musicJson);
      const score = yield* Schema.decodeUnknownEffect(Score, STRICT)(scoreJson);

      const musicText = yield* Schema.encodeEffect(Schema.fromJsonString(Music))(music);
      const scoreText = yield* Schema.encodeEffect(Schema.fromJsonString(Score))(score);

      const writtenMusic = yield* parseJson(musicText);
      const writtenScore = yield* parseJson(scoreText);

      assert.deepStrictEqual(writtenMusic, musicJson);
      assert.deepStrictEqual(writtenScore, scoreJson);
      assert.strictEqual(score.track, music.track);
    });
  });

  it.effect('have a Clip of every kind and every reaction in the short one', () => {
    return Effect.gen(function* () {
      const json = yield* exampleJson('short.score.json');

      const { lanes } = yield* Schema.decodeUnknownEffect(Score)(json);

      const kinds = Array.map(lanes, ({ kind }) => {
        return kind;
      });

      const reactions = Array.flatMap(valuesNamed(lanes, 'reaction'), ({ value: reaction }) => {
        return Array.map(valuesNamed(reaction, 'kind'), ({ value: kind }) => {
          return kind;
        });
      });

      assert.sameMembers(Array.dedupe(kinds), ['fixtures', 'rails', 'flown', 'lasers', 'strobes', 'pixel-lines', 'screens', 'flames', 'sparks', 'jets', 'smoke-bed', 'smoke-columns', 'confetti']);
      assert.sameMembers(Array.dedupe(reactions), ['strike', 'step', 'energy']);
    });
  });

  it.effect('have a change of tempo in the other one', () => {
    return Effect.gen(function* () {
      const json = yield* exampleJson('tempo-change.music.json');

      const { grid } = yield* Schema.decodeUnknownEffect(Music)(json);

      assert.isAbove(grid.anchors.length, 1);
    });
  });
});
