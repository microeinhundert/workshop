import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { ruledAt, scoreRefusal } from '#tests/helpers/refusals.ts';
import { actJson, scoreJson } from '#tests/helpers/score-json.ts';

/**
 * A Score of one Act with a drop.
 */
const dropping = (beat: number, lift: number) => {
  return scoreJson({
    Acts: [
      actJson({
        Drop: {
          Beat: beat,
          Lift: lift,
        },
      }),
    ],
  });
};

/**
 * Scores whose Acts do not fit together, each with what its refusal says.
 */
const REFUSED = [
  {
    json: scoreJson({
      Acts: [
        actJson({
          Beats: 4000,
        }),
        actJson({
          Beats: 501,
          Id: 'last',
        }),
      ],
    }),
    refusal: ruledAt('acts-length', {
      issue: 'the Acts are 4501 beats long together, and a Show has 4500 at most',
      path: ['acts'],
    }),
    what: 'Acts longer than a Show together',
  },
  {
    json: scoreJson({
      Acts: [actJson(), actJson()],
    }),
    refusal: ruledAt('one-act-id', {
      issue: 'the ID act is given twice: each of a Score has one of its own',
      path: ['acts', 1, 'id'],
    }),
    what: 'two Acts with one ID',
  },
  {
    json: dropping(16, 0.2),
    refusal: ruledAt('drop-in-phrase', {
      issue: 'the drop lands within the phrase, which is 16 beats long',
      path: ['acts', 0, 'drop', 'beat'],
    }),
    what: 'a drop after its phrase',
  },
  {
    json: dropping(8, 0.75),
    refusal: ruledAt('drop-lift', {
      issue: 'a drop lifts the energy to 1 at most, and the Act has 0.5 without it',
      path: ['acts', 0, 'drop', 'lift'],
    }),
    what: 'a drop past the full energy',
  },
];

describe('The Acts of a Score', () => {
  it.effect.each(REFUSED)('refuse $what', ({ json, refusal }) => {
    return Effect.gen(function* () {
      const message = yield* scoreRefusal(json);

      assert.strictEqual(message, refusal);
    });
  });
});
