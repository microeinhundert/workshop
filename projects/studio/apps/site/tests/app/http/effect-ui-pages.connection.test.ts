import { assert, describe, it } from '@effect/vitest';
import { capturesOf } from '@microeinhundert/test-kit/features/views/lib/html-captures.ts';
import { firstOf } from '@microeinhundert/test-kit/shared/lib/first-of.ts';
import { Effect, Schema } from 'effect';
import { UrlParams } from 'effect/http';

import { RenderedStateSchema } from '#src/app/ui/rendered-state.ts';
import { SHORT_KEY_MESSAGE } from '#src/features/connections/model/connection-request.ts';
import { CONNECTED_NOTICE } from '#src/features/connections/model/connection-view.ts';
import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';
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
  it.effect('renders the connection page with the state the client adopts', () => {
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

  it.effect('confirms the change its notice names after a submission without JavaScript', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();

      yield* fixture.request('/actions/connection', {
        body: UrlParams.fromInput({
          key: 'bfl-test-private-key',
        }),
      });

      const response = yield* fixture.get('/connect?notice=connected');

      const page = yield* responseText(response);

      assert.match(page, new RegExp(`<output [^>]*id="status"[^>]*>${CONNECTED_NOTICE}</output>`, 'u'));
    });
  });

  it.effect('answers a key posted without JavaScript that is too short at the form’s action, with the failure on the key field', () => {
    return Effect.gen(function* () {
      const response = yield* postKey('short');

      const page = yield* responseText(response);
      const state = yield* shippedState(page);
      const route = yield* Schema.encodeEffect(StudioRoute)(StudioRoute.ConnectionAnswer());

      assert.strictEqual(response.status, 400);
      assert.match(page, /<input [^>]*aria-invalid="true"[^>]*id="key"|<input [^>]*id="key"[^>]*aria-invalid="true"/u);
      assert.include(page, SHORT_KEY_MESSAGE);
      assert.deepStrictEqual(state['~props'], {
        rejection: SHORT_KEY_MESSAGE,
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
