import { assert, describe, it } from '@effect/vitest';
import { Option } from 'effect';

import { DecisionSchema } from '#src/features/hook/model/decision.ts';
import { mergeDecisions } from '#src/features/hook/model/verdict.ts';

/**
 * A Policy's consent.
 */
const ALLOW = DecisionSchema.cases.Allow.make({});

describe('Verdict', () => {
  it('objects to nothing when every Policy allows', () => {
    assert.deepStrictEqual(mergeDecisions([ALLOW, ALLOW]), {
      context: Option.none(),
      denial: Option.none(),
      question: Option.none(),
      stopBlock: Option.none(),
    });
  });

  it('keeps the first deny, with its fix, and drops the later ones', () => {
    const verdict = mergeDecisions([
      ALLOW,
      DecisionSchema.cases.Deny.make({
        fix: 'Push to a feature branch.',
        reason: 'Pushing to main is not allowed.',
      }),
      DecisionSchema.cases.Deny.make({
        fix: 'Run the tests.',
        reason: 'The tests have not run.',
      }),
    ]);

    assert.deepStrictEqual(verdict.denial, Option.some('Pushing to main is not allowed.\nFix: Push to a feature branch.'));
  });

  it('joins every block-stop reason, each with its fix', () => {
    const verdict = mergeDecisions([
      DecisionSchema.cases.BlockStop.make({
        fix: 'Commit or stash it.',
        reason: 'The work is not saved.',
      }),
      ALLOW,
      DecisionSchema.cases.BlockStop.make({
        fix: 'Open one with `gh pr create`.',
        reason: 'The branch has no pull request.',
      }),
    ]);

    assert.deepStrictEqual(verdict.stopBlock, Option.some('The work is not saved.\nFix: Commit or stash it.\n\nThe branch has no pull request.\nFix: Open one with `gh pr create`.'));
  });

  it('concatenates the context of every Policy in their order', () => {
    const verdict = mergeDecisions([
      DecisionSchema.cases.Context.make({
        text: 'The rules are current.',
      }),
      DecisionSchema.cases.Context.make({
        text: 'Node 26 is installed.',
      }),
    ]);

    assert.deepStrictEqual(verdict.context, Option.some('The rules are current.\n\nNode 26 is installed.'));
  });

  it('joins the questions of every Policy that asks', () => {
    const verdict = mergeDecisions([
      DecisionSchema.cases.Ask.make({
        reason: 'This deletes a database.',
      }),
      DecisionSchema.cases.Ask.make({
        reason: 'This runs in production.',
      }),
    ]);

    assert.deepStrictEqual(verdict.question, Option.some('This deletes a database.\n\nThis runs in production.'));
  });
});
