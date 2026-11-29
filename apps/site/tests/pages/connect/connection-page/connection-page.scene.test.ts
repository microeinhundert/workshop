// @vitest-environment happy-dom

import { HtmlScene } from '@effect/ui/html/testing';
import { describe, it } from '@effect/vitest';
import { Effect, Redacted } from 'effect';

import { CONNECTED_NOTICE } from '#src/features/connections/model/connection-view.ts';
import { ConnectionKeyFormEvents } from '#src/features/connections/ui/connection-key-form/connection-key-form-messages.ts';
import { ConnectionKeyForm } from '#src/features/connections/ui/connection-key-form/connection-key-form.ts';
import { ConnectionPageMessage } from '#src/pages/connect/connection-page/connection-page-messages.ts';
import { ConnectionPageNoDeps, SetConnection } from '#src/pages/connect/connection-page/connection-page.ts';
import { TEST_KEY } from '#tests/helpers/studio-network.ts';

describe('Connection page scene', () => {
  it.effect('saves the key its key form submits, and nothing before', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(ConnectionPageNoDeps, {});

      scene
        .loaded('status', {
          connected: false,
        })
        .expectNone()
        .childEmit(
          ConnectionKeyForm,
          ConnectionKeyFormEvents.Submitted({
            key: Redacted.make(TEST_KEY),
          }),
        )
        .expectExact(SetConnection)
        .resolve(
          SetConnection,
          ConnectionPageMessage.SucceededSetConnection({
            confirmation: CONNECTED_NOTICE,
            state: {
              connected: true,
            },
          }),
        );
    });
  });
});
