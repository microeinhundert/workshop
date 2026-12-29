import { assert, describe, it } from '@effect/vitest';
import { Array } from 'effect';

import { noForeverOverDelay } from '#src/app/lint/no-forever-over-delay.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';
import { messageOf } from '#tests/helpers/message-of.ts';

/**
 * The loops the rule rejects, one report each.
 */
const DELAYED_LOOPS = [
  'const loop = Effect.forever(Effect.delay(work, pause));',
  'const loop = Effect.forever(Effect.delay(work, pause), { disableYield: true });',
  'const loop = Effect.forever(work.pipe(Effect.delay(pause)));',
  'const loop = Effect.forever(work.pipe(Effect.tap(note), Effect.delay(pause)));',
  "import { pipe } from 'effect'; const loop = Effect.forever(pipe(work, Effect.delay(pause)));",
  'const loop = Effect.delay(work, pause).pipe(Effect.forever);',
  'const loop = work.pipe(Effect.delay(pause), Effect.forever);',
  'const loop = work.pipe(Effect.delay(pause), Effect.forever({ disableYield: true }));',
  "import { pipe } from 'effect'; const loop = pipe(work, Effect.delay(pause), Effect.forever);",
  "import { pipe } from 'effect'; const loop = pipe(Effect.delay(work, pause), Effect.forever, Effect.asVoid);",
  'const again = Effect.delay(work, pause); const loop = Effect.forever(again);',
  'const again = work.pipe(Effect.delay(pause)); const loop = again.pipe(Effect.forever);',
  "import { Effect as Fx } from 'effect'; const loop = Fx.forever(Fx.delay(work, pause));",
];

ruleTester.run('house/no-forever-over-delay', noForeverOverDelay, {
  invalid: Array.map(DELAYED_LOOPS, (code) => {
    return {
      code,
      errors: [
        {
          messageId: 'schedule',
        },
      ],
    };
  }),
  valid: [
    'const loop = Effect.forever(work);',
    'const loop = work.pipe(Effect.forever);',
    'const loop = Effect.schedule(work, Schedule.spaced(pause)).pipe(Effect.andThen(Effect.never));',
    'const loop = Effect.repeat(work, Schedule.spaced(pause));',
    'const late = Effect.delay(Effect.forever(work), pause);',
    'const late = work.pipe(Effect.forever, Effect.delay(pause));',
    "import { Effect } from './local'; const loop = Effect.forever(Effect.delay(work, pause));",
    {
      code: 'const loop = Effect.forever(work.pipe(Effect.delay(pause), Effect.andThen(next)));',
      name: 'a gap on purpose: a delay that is not the last step of what repeats',
    },
    {
      code: 'const loop = Effect.forever(Effect.gen(function* () { yield* Effect.sleep(pause); yield* work; }));',
      name: 'a gap on purpose: a sleep among the statements of a generator',
    },
    {
      code: "import { again } from './again.ts'; const loop = Effect.forever(again);",
      name: 'a gap on purpose: a delayed effect another module gives',
    },
  ],
});

describe('house/no-forever-over-delay', () => {
  it('names the schedule that waits before each run', () => {
    assert.include(messageOf(noForeverOverDelay, 'schedule'), 'Effect.schedule(effect, Schedule.spaced(duration))');
  });
});
