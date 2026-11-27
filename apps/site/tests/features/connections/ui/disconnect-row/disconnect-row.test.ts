// @vitest-environment happy-dom
import { HtmlPlay, ssr } from '@effect/ui/html/testing';
import { Locator, TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@studio/test-kit/accessibility.ts';
import { Effect } from 'effect';

import { DisconnectRow } from '#src/features/connections/ui/disconnect-row/disconnect-row.ts';
import { submissionHost } from '#tests/helpers/submission-host.ts';

/**
 * The disconnect row, busy or not.
 */
const rowFor = (isBusy: boolean) => {
  return submissionHost((h, sent) => {
    return DisconnectRow(h, {
      isBusy,
      onSubmit: sent('disconnect'),
    });
  });
};

layer(TestHost.layer())('Disconnect row', (it) => {
  it.effect('confirms the saved key and posts its removal to the disconnect action', () => {
    return Effect.gen(function* () {
      const { container } = yield* ssr(rowFor(false), {});

      const form = container.querySelector('#disconnect-row form');

      assert.strictEqual(container.querySelector('#disconnect-row > span')?.textContent, 'A key is securely saved.');
      assert.strictEqual(form?.getAttribute('action'), '/actions/disconnect');
      assert.strictEqual(form?.getAttribute('method'), 'post');
      assert.strictEqual(container.querySelector('#disconnect')?.textContent, 'Remove saved key');
    });
  });

  it.effect('sends its submit with JavaScript', () => {
    return Effect.gen(function* () {
      const play = yield* HtmlPlay.make(rowFor(false), {});

      yield* play.submit(Locator.tag('form'));

      yield* play.expect(Locator.testId('sent')).toHaveText('disconnect');
    });
  });

  it.effect('locks its button while a change is in flight', () => {
    return Effect.gen(function* () {
      const { container } = yield* ssr(rowFor(true), {});

      assert.isTrue(container.querySelector<HTMLButtonElement>('#disconnect')?.disabled);
    });
  });

  it.effect('passes every accessibility check', () => {
    return Effect.gen(function* () {
      const { container } = yield* ssr(rowFor(false), {});

      const violations = yield* accessibilityViolations(container);

      assert.deepStrictEqual(violations, []);
    });
  });
});
