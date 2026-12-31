import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { ruledAt, scoreRefusal } from '#tests/helpers/refusals.ts';
import { apronEntry, lookJson, looksLane, scoreJson } from '#tests/helpers/score-json.ts';

/**
 * What the Rails do in a Look that sets no light.
 */
const RAILS = {
  Rails: [
    {
      Index: 0,
      Parameters: {
        Height: {
          Height: 9,
        },
      },
    },
  ],
};

/**
 * Where the reaction of the first Clip stands.
 */
const REACTION = ['lanes', 0, 'clips', 0, 'reaction', 'kind'];

/**
 * Scores whose Clips and Looks do not fit together, each with what its refusal says.
 */
const REFUSED = [
  {
    json: scoreJson({
      Lanes: [looksLane('High')],
      Looks: [lookJson('Low', RAILS)],
    }),
    refusal: ruledAt('known-names', {
      issue: 'the Score brings no Look High, but Low',
      path: ['lanes', 0, 'clips', 0, 'look'],
    }),
    what: 'plays a Look that the Score does not bring',
  },
  {
    json: scoreJson({
      Looks: [lookJson('Low', RAILS), lookJson('LOW', RAILS)],
    }),
    refusal: ruledAt('one-name-once', {
      issue: 'the name LOW is given twice: each is named once, capitals aside',
      path: ['looks', 1, 'name'],
    }),
    what: 'could play two Looks of one name',
  },
  {
    json: scoreJson({
      Lanes: [
        looksLane('Low', {
          Reaction: {
            Kind: 'Energy',
            LoudLevel: 1,
            QuietLevel: 0,
          },
        }),
      ],
      Looks: [lookJson('Low', RAILS)],
    }),
    refusal: ruledAt('reaction-has-light', {
      issue: 'the music scales the light of the Clip, and no entry sets any',
      path: REACTION,
    }),
    what: 'scales the light of a Look without any',
  },
  {
    json: scoreJson({
      Lanes: [
        looksLane('Low', {
          Reaction: {
            Kind: 'Step',
            Onset: 'Kick',
          },
        }),
      ],
      Looks: [
        lookJson('Low', {
          Fixtures: [apronEntry()],
        }),
      ],
    }),
    refusal: ruledAt('step-has-phaser', {
      issue: 'an Onset steps a phaser or a swing on, and the Clip has neither',
      path: REACTION,
    }),
    what: 'steps a Look without a phaser on',
  },
];

describe('A Clip of a Look', () => {
  it.effect.each(REFUSED)('is refused where it $what', ({ json, refusal }) => {
    return Effect.gen(function* () {
      const message = yield* scoreRefusal(json);

      assert.strictEqual(message, refusal);
    });
  });
});
