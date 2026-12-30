import { assert, describe, it } from '@effect/vitest';
import { Option } from 'effect';

import { baggageOf, dynamicSamplingContextOfBaggage } from '#src/shared/lib/sentry-dynamic-sampling-context.ts';
import { SentryTraceIdSchema } from '#src/shared/lib/sentry-ids.ts';

/**
 * The trace the sampling contexts of these tests belong to.
 */
const TRACE_ID = SentryTraceIdSchema.make('fedcba9876543210fedcba9876543210');

describe('Dynamic sampling context', () => {
  it('writes the sampling context as sentry- baggage entries', () => {
    assert.strictEqual(
      baggageOf({
        publicKey: 'key',
        sampled: 'true',
        sampleRand: '0.250000',
        traceId: TRACE_ID,
        transaction: 'GET /a b',
      }),
      `sentry-public_key=key,sentry-sample_rand=0.250000,sentry-sampled=true,sentry-trace_id=${TRACE_ID},sentry-transaction=GET%20%2Fa%20b`,
    );
  });

  it('reads the sentry- entries of a baggage header and ignores the others', () => {
    const context = dynamicSamplingContextOfBaggage(`other=1, sentry-trace_id=${TRACE_ID},sentry-public_key=key, sentry-transaction=GET%20%2F, sentry-sample_rand=0.5`);

    assert.deepStrictEqual(
      context,
      Option.some({
        publicKey: 'key',
        sampleRand: '0.5',
        traceId: TRACE_ID,
        transaction: 'GET /',
      }),
    );
  });

  it('reads no sampling context from baggage without a trace id or public key', () => {
    assert.isTrue(Option.isNone(dynamicSamplingContextOfBaggage('sentry-public_key=key')));
  });

  it('reads no sampling context from an entry it cannot decode', () => {
    assert.isTrue(Option.isNone(dynamicSamplingContextOfBaggage(`sentry-trace_id=${TRACE_ID},sentry-public_key=%E0%A4%A`)));
  });
});
