// @vitest-environment happy-dom

import { ssr } from '@effect/ui/html/testing';
import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@microeinhundert/test-kit/views';
import { Array, Effect, Layer, Option, Predicate, Redacted, Schema } from 'effect';

import { ConnectionStatus } from '#src/features/connections/client/connection-queries.ts';
import { CONNECTING, NO_CHANGE } from '#src/features/connections/model/connection-view.ts';
import { ConnectionPageModel } from '#src/pages/connect/connection-page/connection-page-messages.ts';
import { ConnectionPage, ConnectionPageNoDeps, ConnectKey, Disconnect } from '#src/pages/connect/connection-page/connection-page.ts';
import { pageWithStatus } from '#tests/helpers/connection-fixtures.ts';
import { fixtureClientLayer } from '#tests/helpers/studio-client-layer.ts';
import { TEST_KEY } from '#tests/helpers/studio-network.ts';

layer(fixtureClientLayer.pipe(Layer.provideMerge(TestHost.layer())), {
  buildPerTest: true,
})('Connection page', (it) => {
  it.effect('posts its forms to the server, which answers them without JavaScript', () => {
    return Effect.gen(function* () {
      const page = yield* ssr(ConnectionPage, {});

      const forms = page.container.querySelectorAll('form');

      assert.deepStrictEqual(
        Array.map(Array.fromIterable(forms), (form) => {
          return [form.getAttribute('action'), form.getAttribute('method')];
        }),
        [['/actions/connection', 'post']],
      );
    });
  });

  it.effect('passes every accessibility check, loading and loaded', () => {
    return Effect.gen(function* () {
      const loading = yield* ssr(pageWithStatus(Effect.never), {});
      const loaded = yield* ssr(ConnectionPage, {});

      const violations = [...(yield* accessibilityViolations(loading.container)), ...(yield* accessibilityViolations(loaded.container))];

      assert.deepStrictEqual(violations, []);
    });
  });

  it('keeps the key out of the arguments it logs and queues both changes', () => {
    const connecting = ConnectKey.make({
      key: Redacted.make(TEST_KEY),
    });

    const disconnecting = Disconnect.make();

    assert.isTrue(Predicate.hasProperty(connecting.args, 'key') && Redacted.isRedacted(connecting.args.key));
    assert.deepStrictEqual([connecting.invalidates, disconnecting.invalidates], [[ConnectionStatus], [ConnectionStatus]]);
    assert.deepStrictEqual([connecting.mode, disconnecting.mode], ['queue', 'queue']);
  });

  it.effect('saves the rejection for history without a pending change', () => {
    return Effect.gen(function* () {
      const { restore } = ConnectionPageNoDeps.definition;
      const save = yield* Effect.fromNullishOr(restore === false ? undefined : restore);

      const pending = {
        change: CONNECTING,
        notice: Option.none(),
        rejection: Option.some('Enter a valid BFL key'),
      };

      const saved = yield* Schema.decodeUnknownEffect(ConnectionPageModel)(save(pending, {}));

      assert.deepStrictEqual([saved.change, saved.rejection], [NO_CHANGE, Option.some('Enter a valid BFL key')]);
    });
  });
});
