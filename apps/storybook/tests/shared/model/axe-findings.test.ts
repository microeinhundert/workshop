import { assert, describe, it } from '@effect/vitest';
import { Effect, Option } from 'effect';

import { axeFindings, decodeLookedInto } from '#src/shared/model/axe-findings.ts';

describe('What axe says of a story', () => {
  it('names every place of every rule, through a frame too', () => {
    const findings = axeFindings([
      {
        result: {
          incomplete: [
            {
              help: 'Words have contrast',
              id: 'color-contrast',
              nodes: [
                {
                  target: ['.figure'],
                },
                {
                  target: ['iframe', ['.host', '.name']],
                },
              ],
            },
          ],
          violations: [],
        },
        status: 'passed',
        type: 'a11y',
        version: 1,
      },
    ]);

    assert.deepStrictEqual(
      findings,
      Option.some({
        undecided: [
          {
            help: 'Words have contrast',
            rule: 'color-contrast',
            target: '.figure',
          },
          {
            help: 'Words have contrast',
            rule: 'color-contrast',
            target: 'iframe .host .name',
          },
        ],
        violations: [],
      }),
    );
  });

  it('gives none where axe has not run', () => {
    assert.deepStrictEqual(axeFindings([]), Option.none());
  });

  it.effect('takes no answer without a reason worth the name', () => {
    return Effect.gen(function* () {
      const { message } = yield* Effect.flip(
        decodeLookedInto([
          {
            reason: 'fine',
            rule: 'color-contrast',
            target: '.figure',
          },
        ]),
      );

      assert.include(message, '["reason"]');
    });
  });
});
