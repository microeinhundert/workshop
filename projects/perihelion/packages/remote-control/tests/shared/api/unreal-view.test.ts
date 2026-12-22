import { assert, describe, it } from '@effect/vitest';
import { Effect, Schema } from 'effect';

import { UnrealView } from '#src/shared/api/unreal-view.ts';
import { StageView } from '#src/shared/model/stage-view.ts';

describe('The Views’ names on the wire', () => {
  it.effect('reads each of the stage’s seven names as its View, and there is no eighth View', () => {
    return Effect.gen(function* () {
      const views = yield* Schema.decodeEffect(Schema.Array(UnrealView))(['Floor', 'InCrowd', 'Crane', 'Booth', 'Stage', 'Hall', 'FrontRow']);

      assert.deepStrictEqual(views, StageView.literals);
      assert.deepStrictEqual(StageView.literals, ['floor', 'in-crowd', 'crane', 'booth', 'stage', 'hall', 'front-row']);
    });
  });
});
