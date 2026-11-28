import { pipe, String } from 'effect';

import { EMBEDDED_CREDENTIALS, NON_HTTPS, NONSTANDARD_PORT, requireUrl, type UrlPolicy } from '#src/features/drafts/api/attachment-url-guard.ts';
import { hasHostSuffix } from '#src/shared/api/url-checks.ts';

/**
 * Host suffixes that name machines on a local or private network rather than the public web.
 */
const LOCAL_HOST_SUFFIXES = ['.localhost', '.local', '.internal', '.home.arpa', '.lan'];

/**
 * Host names written as IPv4 addresses (the URL parser normalizes every IPv4 spelling to dotted decimal) or as
 * bracketed IPv6 addresses.
 */
const IP_LITERAL_HOST_PATTERN = /^(?:\d{1,3}(?:\.\d{1,3}){3}|\[.*\])$/u;

/**
 * A host name without the trailing dot of its fully qualified form, so `localhost.` reads as `localhost`.
 */
const unqualified = (hostname: string) => {
  return pipe(hostname, String.replace(/\.$/u, ''));
};

/**
 * Whether a host is a single-label name or a name that only resolves on a local or private network.
 */
const isNonPublicHost = (hostname: string) => {
  const host = unqualified(hostname);

  return !pipe(host, String.includes('.')) || hasHostSuffix(host, LOCAL_HOST_SUFFIXES);
};

/**
 * Public web image URLs, in the order their rules are checked. Only plain HTTPS URLs on named public hosts are
 * fetched, so a tool call cannot make the worker request an IP address or a machine on a private network.
 */
const WEB_IMAGE_POLICY: UrlPolicy = {
  advice: 'Use a direct public HTTPS link to the image file, or ask the user to attach the photo in the chat.',
  rejections: [
    NON_HTTPS,
    EMBEDDED_CREDENTIALS,
    NONSTANDARD_PORT,
    [
      'ip_address_host',
      (url) => {
        return IP_LITERAL_HOST_PATTERN.test(url.hostname);
      },
    ],
    [
      'non_public_host',
      (url) => {
        return isNonPublicHost(url.hostname);
      },
    ],
  ],
};

/**
 * Checks that Studio may fetch a public web image URL, resolving a redirect target against the URL that answered
 * with it.
 */
export const requireWebImageUrl = (imageUrl: string, base?: string) => {
  return requireUrl(WEB_IMAGE_POLICY, imageUrl, base);
};
