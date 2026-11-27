import { assert, describe, it } from '@effect/vitest';
import { firstOf } from '@studio/test-kit/first-of.ts';
import { capturesOf } from '@studio/test-kit/html-captures.ts';
import { Effect, Layer, Schema } from 'effect';
import { UrlParams } from 'effect/http';

import { EffectUiPages } from '#src/app/http/effect-ui-pages.ts';
import { RenderedStateSchema } from '#src/app/ui/rendered-state.ts';
import { StudioRoute } from '#src/app/ui/studio-route.ts';
import { CONNECTED_NOTICE } from '#src/features/connections/model/connection-view.ts';
import { responseText } from '#tests/helpers/response-bodies.ts';
import { studio } from '#tests/helpers/studio-fixture.ts';

/**
 * The state a page ships in its state script, as the client entry decodes it.
 */
const shippedState = Effect.fnUntraced(function* (page: string) {
  const script = yield* firstOf(capturesOf(page, /<script type="application\/json" id="state">([^<]*)<\/script>/gu));

  return yield* Schema.decodeUnknownEffect(Schema.fromJsonString(RenderedStateSchema))(script);
});

/**
 * Posts the given key to the key form's action, as a browser without JavaScript does.
 */
const postKey = Effect.fnUntraced(function* (key: string) {
  const fixture = yield* studio();

  return yield* fixture.request('/actions/connection', {
    body: UrlParams.fromInput({
      key,
    }),
  });
});

describe('Effect UI connection page', () => {
  it.effect('renders the connection page with Effect UI by default, with the state the client adopts', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();

      const response = yield* fixture.get('/connect');

      const page = yield* responseText(response);
      assert.strictEqual(response.status, 200);
      assert.include(page, 'id="state"');
      assert.match(page, /<h2 id="connection-title">Black Forest Labs<\/h2>/u);
      assert.match(page, /<form [^>]*action="\/actions\/connection"[^>]*method="post"/u);
    });
  });

  it.effect('renders the Remix connection page while the switch is off', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio({
        replacements: Layer.succeed(EffectUiPages, []),
      });

      const response = yield* fixture.get('/connect');

      const page = yield* responseText(response);

      assert.notInclude(page, 'id="state"');
      assert.include(page, '<h2 id="connection-title">Black Forest Labs</h2>');
    });
  });

  it.effect('confirms the change its notice names after a submission without JavaScript', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();

      const response = yield* fixture.get('/connect?notice=connected');

      const page = yield* responseText(response);

      assert.match(page, new RegExp(`<output [^>]*id="status"[^>]*>${CONNECTED_NOTICE}</output>`, 'u'));
    });
  });

  it.effect('answers a key posted without JavaScript that the Worker rejects at the form’s action, with the failure', () => {
    return Effect.gen(function* () {
      const response = yield* postKey('short');

      const page = yield* responseText(response);
      const state = yield* shippedState(page);
      const route = yield* Schema.encodeEffect(StudioRoute)(StudioRoute.ConnectionAnswer());

      assert.strictEqual(response.status, 400);
      assert.match(page, /<output [^>]*data-state="error"[^>]*id="status"[^>]*>Enter a valid BFL key<\/output>/u);
      assert.deepStrictEqual(state['~props'], {
        rejection: 'Enter a valid BFL key',
        route,
      });
    });
  });

  it.effect('redirects a key posted without JavaScript that the Worker saves to the confirmation', () => {
    return Effect.gen(function* () {
      const response = yield* postKey('bfl-test-private-key');

      assert.strictEqual(response.status, 303);
      assert.strictEqual(response.headers.get('location'), '/connect?notice=connected');
    });
  });
});
