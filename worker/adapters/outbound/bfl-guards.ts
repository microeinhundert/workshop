import { Result } from 'effect';
import { BflError } from './errors.ts';
const requireUrl = (
  value: string | undefined,
  message: string,
): Result.Result<URL, BflError> =>
  typeof value === 'string'
    ? Result.try({
        try: () => new URL(value),
        catch: (cause) => new BflError(message, { cause }),
      })
    : Result.fail(new BflError(message, { cause: new TypeError('Expected URL') }));
export function requirePollingUrl(value: string) {
  return Result.gen(function* () {
    const url = yield* requireUrl(value, 'Invalid BFL polling host');
    if (
      url.protocol !== 'https:' ||
      !(url.hostname === 'api.bfl.ai' || url.hostname.endsWith('.bfl.ai')) ||
      url.username ||
      url.password
    )
      return yield* Result.fail(new BflError('Invalid BFL polling host'));
    return url.href;
  });
}
export const requireNoBflRedirect = (response: {
  status: number;
}): Result.Result<void, BflError> =>
  response.status >= 300 && response.status < 400
    ? Result.fail(
        new BflError(
          'BFL returned an unexpected redirect. The request was stopped without forwarding credentials.',
        ),
      )
    : Result.succeed(undefined);
export const requireAcceptedBflKey = (response: {
  status: number;
}): Result.Result<void, BflError> =>
  response.status >= 200 && response.status < 300
    ? Result.succeed(undefined)
    : Result.fail(
        new BflError(`BFL did not accept the key (HTTP ${response.status}).`),
      );
export const requireSuccessfulPoll = (response: {
  status: number;
}): Result.Result<void, BflError> =>
  response.status >= 200 && response.status < 300
    ? Result.succeed(undefined)
    : Result.fail(new BflError('Polling failed; resume the same job later'));
export function requireResultUrl(value: string | undefined) {
  return Result.gen(function* () {
    const url = yield* requireUrl(value, 'Invalid BFL result URL');
    if (url.protocol !== 'https:' || url.username || url.password)
      return yield* Result.fail(new BflError('Invalid BFL result URL'));
    if (
      !['.bfl.ai', '.bfl.ml', '.blob.core.windows.net', '.amazonaws.com'].some(
        (suffix) => url.hostname.endsWith(suffix),
      )
    )
      return yield* Result.fail(
        new BflError('Unrecognized BFL download host; result remains at BFL'),
      );
    return url;
  });
}
export const requireResultResponse = (
  response: { status: number },
  mime: string | undefined,
): Result.Result<string, BflError> =>
  response.status >= 200 &&
  response.status < 300 &&
  mime &&
  ['image/jpeg', 'image/png', 'image/webp'].includes(mime)
    ? Result.succeed(mime)
    : Result.fail(new BflError('Result download failed; resume this job'));
export const requireResultSize = (size: number): Result.Result<void, BflError> =>
  size <= 48 * 1024 * 1024
    ? Result.succeed(undefined)
    : Result.fail(new BflError('Result too large'));
