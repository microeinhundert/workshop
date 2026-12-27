import { assert, describe, it } from '@effect/vitest';

import { combinedDecision } from '#src/features/hook/model/combined-decision.ts';
import { DecisionSchema } from '#src/features/hook/model/decision.ts';

/**
 * A refusal in one folder.
 */
const DENY = DecisionSchema.cases.Deny.make({
  fix: 'Write the file elsewhere.',
  reason: 'admin refuses it.',
});

/**
 * A question in one folder.
 */
const ASK = DecisionSchema.cases.Ask.make({
  reason: 'web asks.',
});

/**
 * A block-stop reason in one folder.
 */
const BLOCK_STOP = DecisionSchema.cases.BlockStop.make({
  fix: 'Run the gates.',
  reason: 'api is not done.',
});

/**
 * A context in one folder.
 */
const CONTEXT = DecisionSchema.cases.Context.make({
  text: 'works in web',
});

/**
 * No objection in one folder.
 */
const ALLOW = DecisionSchema.cases.Allow.make({});

describe('combinedDecision', () => {
  it('weighs a Policy’s Decisions in several folders as the merge weighs several Policies: a deny, then the first question or block, then the contexts joined', () => {
    const second = DecisionSchema.cases.Context.make({
      text: 'works in admin',
    });

    assert.deepStrictEqual(
      [combinedDecision([CONTEXT, ASK, DENY]), combinedDecision([CONTEXT, ASK, BLOCK_STOP]), combinedDecision([ALLOW, BLOCK_STOP, ASK]), combinedDecision([CONTEXT, ALLOW, second]), combinedDecision([])],
      [
        DENY,
        ASK,
        BLOCK_STOP,
        DecisionSchema.cases.Context.make({
          text: 'works in web\n\nworks in admin',
        }),
        ALLOW,
      ],
    );
  });
});
