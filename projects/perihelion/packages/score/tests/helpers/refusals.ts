import { refusalAt } from '@microeinhundert/test-kit';
import { Effect, Schema, type SchemaAST } from 'effect';

import { Music } from '#src/shared/model/music.ts';
import type { Refusal, Rule } from '#src/shared/model/refusal.ts';
import { Score } from '#src/shared/model/score.ts';

/**
 * How a document is read here: every refusal of it is told, and a field it does not have is one.
 */
export const STRICT: SchemaAST.ParseOptions = {
  errors: 'all',
  onExcessProperty: 'error',
};

/**
 * The refusal by a rule of the specification, of the field at a path.
 */
export const ruledAt = (rule: Rule, { issue, path }: Refusal) => {
  return refusalAt(path, `${issue} (${rule})`);
};

/**
 * Reads the JSON of a Score.
 */
const readScore = Schema.decodeUnknownEffect(Score, STRICT);

/**
 * Reads the JSON of a Track's music.
 */
const readMusic = Schema.decodeUnknownEffect(Music, STRICT);

/**
 * Why a Score is refused.
 */
export const scoreRefusal = Effect.fnUntraced(function* (json: Schema.JsonObject) {
  const { message } = yield* Effect.flip(readScore(json));

  return message;
});

/**
 * Why the music of a Track is refused.
 */
export const musicRefusal = Effect.fnUntraced(function* (json: Schema.JsonObject) {
  const { message } = yield* Effect.flip(readMusic(json));

  return message;
});
