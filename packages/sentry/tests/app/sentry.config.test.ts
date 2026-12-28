import { assert, describe, it } from '@effect/vitest';
import { provideBuilt } from '@microeinhundert/effect-kit';
import { ConfigProvider, Effect, Layer } from 'effect';
import { HttpClient } from 'effect/http';

import { captureMessage, layerConfig } from '#src/app/sentry.ts';
import { holdsText, makeRecordingSentry, TEST_DSN } from '#tests/helpers/recording-sentry.ts';

/**
 * Captures a message under the layer `layerConfig` builds from the given settings, and answers the envelopes sent.
 */
const sentWithSettings = Effect.fnUntraced(function* (settings: { readonly [name: string]: string }) {
  const sentry = yield* makeRecordingSentry();

  yield* captureMessage('checkout started').pipe(provideBuilt(layerConfig().pipe(Layer.provide(Layer.succeed(HttpClient.HttpClient, sentry.client)), Layer.provide(ConfigProvider.layer(ConfigProvider.fromUnknown(settings))))));

  return yield* sentry.sent;
});

describe('the configuration layer', () => {
  it.effect('sends to the DSN of SENTRY_DSN with the environment and release set', () => {
    return Effect.gen(function* () {
      const sent = yield* sentWithSettings({
        SENTRY_DSN: TEST_DSN,
        SENTRY_ENVIRONMENT: 'staging',
        SENTRY_RELEASE: 'shop@2.0.0',
        SENTRY_SAMPLE_RATE: '1',
        SENTRY_TRACES_SAMPLE_RATE: '0',
      });

      assert.strictEqual(sent.length, 1);
      assert.isTrue(holdsText(sent, '"environment":"staging"'));
      assert.isTrue(holdsText(sent, '"release":"shop@2.0.0"'));
    });
  });

  it.effect('installs nothing without SENTRY_DSN', () => {
    return Effect.gen(function* () {
      const sent = yield* sentWithSettings({});

      assert.strictEqual(sent.length, 0);
    });
  });
});
