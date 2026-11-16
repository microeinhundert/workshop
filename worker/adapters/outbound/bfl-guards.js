import { BflError } from './errors.js';

export function requirePollingUrl(value) {
  const url = requireUrl(value, 'Invalid BFL polling host');
  if (
    url.protocol !== 'https:' ||
    !(url.hostname === 'api.bfl.ai' || url.hostname.endsWith('.bfl.ai')) ||
    url.username ||
    url.password
  )
    throw new BflError('Invalid BFL polling host');
  return url.href;
}

function requireUrl(value, message) {
  try {
    return new URL(value);
  } catch (cause) {
    throw new BflError(message, { cause });
  }
}
export function requireNoBflRedirect(response) {
  if (response.status >= 300 && response.status < 400)
    throw new BflError(
      'BFL returned an unexpected redirect. The request was stopped without forwarding credentials.',
    );
}
export function requireAcceptedBflKey(response) {
  if (!response.ok)
    throw new BflError(`BFL did not accept the key (HTTP ${response.status}).`);
}
export function requireSuccessfulPoll(response) {
  if (!response.ok) throw new BflError('Polling failed; resume the same job later');
}
export function requireResultUrl(value) {
  const url = requireUrl(value, 'Invalid BFL result URL');
  if (url.protocol !== 'https:' || url.username || url.password)
    throw new BflError('Invalid BFL result URL');
  if (
    !['.bfl.ai', '.bfl.ml', '.blob.core.windows.net', '.amazonaws.com'].some((suffix) =>
      url.hostname.endsWith(suffix),
    )
  )
    throw new BflError('Unrecognized BFL download host; result remains at BFL');
  return url;
}
export function requireResultResponse(response, mime) {
  if (
    !response.ok ||
    !response.body ||
    !['image/jpeg', 'image/png', 'image/webp'].includes(mime)
  )
    throw new BflError('Result download failed; resume this job');
}
export function requireResultSize(size) {
  if (size > 48 * 1024 * 1024) throw new BflError('Result too large');
}
