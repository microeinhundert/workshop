import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, Schema } from 'effect';

import { Score } from '#src/shared/model/score.ts';
import { packageText, parseJson } from '#tests/helpers/package-files.ts';
import { STRICT } from '#tests/helpers/refusals.ts';

layer(NodeServices.layer)("The Score of the Stage's opening", (it) => {
  it.effect('holds to the Schema and is written as it writes', () => {
    return Effect.gen(function* () {
      const text = yield* packageText('..', '..', 'apps', 'stage', 'Scores', 'opening.score.json');
      const json = yield* parseJson(text);

      const score = yield* Schema.decodeUnknownEffect(Score, STRICT)(json);

      const written = yield* Schema.encodeEffect(Schema.fromJsonString(Score))(score);
      const writtenJson = yield* parseJson(written);

      assert.deepStrictEqual(writtenJson, json);
    });
  });
});
