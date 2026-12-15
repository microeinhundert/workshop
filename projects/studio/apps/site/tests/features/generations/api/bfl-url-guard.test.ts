import { assert, describe, it } from '@effect/vitest';
import { assertFailure, assertSuccess } from '@effect/vitest/utils';
import { Function, Result } from 'effect';

import { requirePollingUrl, requireResultUrl } from '#src/features/generations/api/bfl-url-guard.ts';

/**
 * The message of a guard's refusal, or none for a URL it accepted.
 */
const refusal = <Value>(
  checked: Result.Result<
    Value,
    {
      readonly message: string;
    }
  >,
) => {
  return Result.match(checked, {
    onFailure: (failure) => {
      return failure.message;
    },
    onSuccess: Function.constant('accepted'),
  });
};

describe('BFL URL guard', () => {
  it.each([{ url: 'https://api.bfl.ai/v1/get_result?id=1' }, { url: 'https://api.eu.bfl.ai/v1/get_result?id=1' }])('accepts the polling URL $url and answers it as written', ({ url }) => {
    assertSuccess(requirePollingUrl(url), url);
  });

  it.each([
    { url: 'http://api.bfl.ai/v1/get_result?id=1' },
    { url: 'https://user:secret@api.bfl.ai/v1/get_result?id=1' },
    { url: 'https://api.bfl.ai:8443/v1/get_result?id=1' },
    { url: 'https://api.bfl.ai.example.com/v1/get_result?id=1' },
    { url: 'https://example.com/v1/get_result?id=1' },
    { url: 'not a url' },
  ])('refuses the polling URL $url, which must not receive the key', ({ url }) => {
    assert.strictEqual(refusal(requirePollingUrl(url)), 'Invalid BFL polling host');
  });

  it.each([
    { url: 'https://delivery.bfl.ai/results/a.png' },
    { url: 'https://delivery-eu.bfl.ml/results/a.png' },
    { url: 'https://account.blob.core.windows.net/results/a.png?sig=1' },
    { url: 'https://bucket.s3.eu-west-1.amazonaws.com/a.png' },
    { url: 'https://bucket.s3.amazonaws.com/a.png' },
    { url: 'https://bucket.s3-eu-west-1.amazonaws.com/a.png' },
    { url: 'https://bucket.s3.dualstack.us-gov-west-1.amazonaws.com/a.png' },
    { url: 'https://my.bucket.s3.ap-southeast-2.amazonaws.com/a.png' },
  ])('accepts the result URL $url and answers it as written', ({ url }) => {
    assertSuccess(requireResultUrl(url), url);
  });

  it.each([
    { url: 'http://delivery.bfl.ai/results/a.png' },
    { url: 'https://user:secret@delivery.bfl.ai/results/a.png' },
    { url: 'https://delivery.bfl.ai:8443/results/a.png' },
    { url: 'not a url' },
    {
      url: undefined,
    },
  ])('refuses the result URL $url as invalid', ({ url }) => {
    assert.strictEqual(refusal(requireResultUrl(url)), 'Invalid BFL result URL');
  });

  it.each([
    { url: 'https://ec2-203-0-113-9.compute-1.amazonaws.com/a.png' },
    { url: 'https://example.execute-api.eu-west-1.amazonaws.com/a.png' },
    { url: 'https://s3.amazonaws.com.example.com/a.png' },
    { url: 'https://s3-x.us-east-1.elb.amazonaws.com/a.png' },
    { url: 'https://s3-control.us-east-1.amazonaws.com/a.png' },
    { url: 'https://ap-123.s3-object-lambda.us-east-1.amazonaws.com/a.png' },
    { url: 'https://x.s3.ec2-1-2-3-4.compute-1.amazonaws.com/a.png' },
  ])('refuses the result URL $url on an Amazon host that is no S3 bucket', ({ url }) => {
    assert.strictEqual(refusal(requireResultUrl(url)), 'Unrecognized BFL download host; result remains at BFL');
  });

  it('refuses a result URL on a host BFL does not deliver from, and says the result stays at BFL', () => {
    assert.strictEqual(refusal(requireResultUrl('https://example.com/a.png')), 'Unrecognized BFL download host; result remains at BFL');
  });

  it('fails a refused URL as an invalid BFL response', () => {
    const checked = requirePollingUrl('https://example.com/');

    assertFailure(
      Result.mapError(checked, (failure) => {
        return failure.reason._tag;
      }),
      'BflResponseInvalid',
    );
  });
});
