import { assert, describe, it } from '@effect/vitest';
import { Duration, Effect, Exit, Schema } from 'effect';

import { ConfigEntrySchema } from '#src/features/config/model/harness-config.ts';
import { DecisionSchema } from '#src/features/hook/model/decision.ts';

/**
 * Decodes a configuration entry, as the configuration's load does.
 */
const decodeEntry = Schema.decodeUnknownExit(ConfigEntrySchema);

/**
 * A Policy written in code with the given timeout.
 */
const codePolicy = (timeout: Duration.Duration) => {
  return {
    events: ['PreToolUse'],
    failMode: 'closed',
    id: 'code',
    run: () => {
      return Effect.succeed(DecisionSchema.cases.Allow.make({}));
    },
    timeout,
  };
};

describe('Harness configuration', () => {
  it('takes a Policy written in code with a finite timeout and refuses one without an end, which no hook entry can wait for', () => {
    const finite = Duration.minutes(5).pipe(codePolicy, decodeEntry);
    const infinite = Duration.infinity.pipe(codePolicy, decodeEntry);

    assert.isTrue(Exit.isSuccess(finite));
    assert.isTrue(Exit.isFailure(infinite));
    assert.include(String(infinite), 'a finite duration');
  });
});
