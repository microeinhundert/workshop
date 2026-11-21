import { Array, Function, HashSet, Option, Result, Tuple } from 'effect';
import { Url } from 'effect/http';

import type { FileBinding } from '#src/features/drafts/api/attachment-file-binding.ts';
import { hasCredentials, hasHostSuffix } from '#src/shared/api/url-checks.ts';
import { AttachmentError, AttachmentUrlInvalid, AttachmentUrlRejected } from '#src/shared/model/attachment-errors.ts';

/**
 * Exact hosts ChatGPT serves attachment downloads from.
 */
const TRUSTED_HOSTS = HashSet.make('oaiusercontent.com', 'files.openai.com');

/**
 * Host suffixes of the storage services behind ChatGPT attachment downloads.
 */
const TRUSTED_HOST_SUFFIXES = ['.oaiusercontent.com', '.blob.core.windows.net'];

/**
 * Protocols whose host is safe to echo back in a rejection diagnostic.
 */
const DIAGNOSTIC_PROTOCOLS = HashSet.make('https:', 'http:');

/**
 * Host names plain enough to echo back in a rejection diagnostic.
 */
const DIAGNOSTIC_HOST_PATTERN = /^[a-z0-9.:[\]-]{1,253}$/iu;

/**
 * Parses the download URL, failing with an attachment error when it is malformed.
 */
const parseDownloadUrl = (downloadUrl: string) => {
  return Result.mapError(Url.fromString(downloadUrl), () => {
    return AttachmentError.make({
      message: 'Invalid chat image download URL',
      reason: AttachmentUrlInvalid.make(),
    });
  });
};

/**
 * Whether a host belongs to the services ChatGPT serves attachments from.
 */
const isTrustedHost = (hostname: string) => {
  return HashSet.has(TRUSTED_HOSTS, hostname) || hasHostSuffix(hostname, TRUSTED_HOST_SUFFIXES);
};

/**
 * Rejection reasons for download URLs, each with the test that triggers it, in the order they are checked.
 * Only plain HTTPS URLs on trusted hosts are fetched, so a tool call cannot make the worker request
 * arbitrary URLs.
 */
const URL_REJECTIONS: readonly (readonly [string, (url: URL) => boolean])[] = [
  [
    'non_https_url',
    (url) => {
      return url.protocol !== 'https:';
    },
  ],
  [
    'untrusted_host',
    (url) => {
      return !isTrustedHost(url.hostname);
    },
  ],
  [
    'embedded_credentials',
    (url) => {
      return hasCredentials(url);
    },
  ],
  [
    'nonstandard_port',
    (url) => {
      return url.port !== '';
    },
  ],
  [
    'url_fragment',
    (url) => {
      return url.hash !== '';
    },
  ],
];

/**
 * Reason a download URL is rejected, or none when Studio may fetch it.
 */
const urlRejection = (url: URL): Option.Option<string> => {
  const rejection = Array.findFirst(URL_REJECTIONS, ([, isRejected]) => {
    return isRejected(url);
  });

  return Option.map(rejection, Tuple.get(0));
};

/**
 * Host of a rejected URL when it is safe to include in the diagnostic.
 */
const diagnosticHost = (url: URL) => {
  return Option.liftPredicate(url.hostname, (hostname) => {
    return HashSet.has(DIAGNOSTIC_PROTOCOLS, url.protocol) && DIAGNOSTIC_HOST_PATTERN.test(hostname);
  });
};

/**
 * The rejected host as the rejection reports it: present only when it is safe to report.
 */
const reportedHost = (host: Option.Option<string>) => {
  return Option.match(host, {
    onNone: Function.constant({}),
    onSome: (hostname) => {
      return {
        host: hostname,
      };
    },
  });
};

/**
 * Diagnostic suffix naming the rejected host, or nothing when it is unknown.
 */
const hostNote = (host: Option.Option<string>) => {
  return Option.match(host, {
    onNone: Function.constant(''),
    onSome: (hostname) => {
      return ` (host: ${hostname})`;
    },
  });
};

/**
 * Diagnostic attachment error explaining why Studio refused to fetch a download URL.
 */
const unsupportedUrl = (url: URL, rejection: string) => {
  const host = diagnosticHost(url);

  return AttachmentError.make({
    message: `Studio rejected the attachment URL: ${rejection}${hostNote(host)}. Use the native ChatGPT file input for the existing attachment. Report this diagnostic; uploading the same photo again will not fix the URL binding.`,
    reason: AttachmentUrlRejected.make({
      ...reportedHost(host),
      rejection,
    }),
  });
};

/**
 * Fails with a diagnostic attachment error when the download URL is not allowed.
 */
const requireSupportedUrl = (url: URL): Result.Result<void, AttachmentError> => {
  return Option.match(urlRejection(url), {
    onNone: Function.constant(Result.void),
    onSome: (rejection) => {
      return Result.fail(unsupportedUrl(url, rejection));
    },
  });
};

/**
 * Extracts the download URL from a decoded native file input and checks that Studio may
 * fetch it.
 */
export const requireAttachmentUrl = (binding: FileBinding): Result.Result<string, AttachmentError> => {
  return Result.gen(function* () {
    const url = yield* parseDownloadUrl(binding.download_url);
    yield* requireSupportedUrl(url);

    return url.href;
  });
};
