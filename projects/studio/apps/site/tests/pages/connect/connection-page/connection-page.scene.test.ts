// @vitest-environment happy-dom

import { HtmlScene } from '@effect/ui/html/testing';
import { Locator } from '@effect/ui/testing';
import { describe, it } from '@effect/vitest';
import { Effect, Redacted } from 'effect';

import { ConnectionKeyFormEvents } from '#src/features/connections/ui/connection-key-form/connection-key-form-messages.ts';
import { ConnectionKeyForm } from '#src/features/connections/ui/connection-key-form/connection-key-form.ts';
import { ConnectionPageMessage } from '#src/pages/connect/connection-page/connection-page-messages.ts';
import { ConnectionPageNoDeps, ConnectKey } from '#src/pages/connect/connection-page/connection-page.ts';
import { TEST_KEY } from '#tests/helpers/studio-network.ts';

/**
 * The heading of the guide under the card.
 */
const GUIDE_TITLE = Locator.attr('id', 'guide-title');

/**
 * The numbered steps of the setup guide.
 */
const STEPS = Locator.tag('ol');

describe('Connection page scene', () => {
  it.effect('shows the setup steps, headed by what they are for, while no key is connected', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(ConnectionPageNoDeps, {});

      scene
        .loaded('status', {
          connected: false,
        })
        .expect(GUIDE_TITLE)
        .toHaveText('Get your key and connect it')
        .expect(STEPS)
        .toExist();
    });
  });

  it.effect('says the key is set and how to return to ChatGPT, without the setup steps, once a key is connected', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(ConnectionPageNoDeps, {});

      scene
        .loaded('status', {
          connected: true,
        })
        .expect(GUIDE_TITLE)
        .toHaveText('Your key is set')
        .expect(Locator.text('Return to your ChatGPT conversation to continue.'))
        .toExist()
        .expect(STEPS)
        .toBeAbsent();
    });
  });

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
        .expectExact(ConnectKey)
        .resolve(
          ConnectKey,
          ConnectionPageMessage.SucceededConnectKey({
            state: {
              connected: true,
            },
          }),
        );
    });
  });
});
