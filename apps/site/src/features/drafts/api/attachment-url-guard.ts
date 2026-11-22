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
 * A rejection reason and the test that triggers it.
 */
export type UrlRejection = readonly [string, (url: URL) => boolean];

/**
 * The rules Studio checks a download URL against, and what the model should do when one rejects it.
 */
export interface UrlPolicy {
  readonly advice: string;
  readonly rejections: readonly UrlRejection[];
}

/**
 * Parses the download URL, resolved against a base when one is given, failing with an attachment error when it is
 * malformed.
 */
const parseDownloadUrl = (downloadUrl: string, base?: string) => {
  return Result.mapError(Url.fromString(downloadUrl, base), () => {
    return AttachmentError.make({
      message: 'Invalid image download URL',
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
 * Rejects every URL that is not plain HTTPS.
 */
export const NON_HTTPS: UrlRejection = [
  'non_https_url',
  (url) => {
    return url.protocol !== 'https:';
  },
];

/**
 * Rejects every URL that embeds a username or password.
 */
export const EMBEDDED_CREDENTIALS: UrlRejection = [
  'embedded_credentials',
  (url) => {
    return hasCredentials(url);
  },
];

/**
 * Rejects every URL that names a port other than the HTTPS default.
 */
export const NONSTANDARD_PORT: UrlRejection = [
  'nonstandard_port',
  (url) => {
    return url.port !== '';
  },
];

/**
 * Download URLs of ChatGPT chat attachments, in the order their rules are checked. Only plain HTTPS URLs on trusted
 * hosts are fetched, so a tool call cannot make the worker request arbitrary URLs.
 */
const CHAT_FILE_POLICY: UrlPolicy = {
  advice: 'Use the native ChatGPT file input for the existing attachment. Report this diagnostic; uploading the same photo again will not fix the URL binding.',
  rejections: [
    NON_HTTPS,
    [
      'untrusted_host',
      (url) => {
        return !isTrustedHost(url.hostname);
      },
    ],
    EMBEDDED_CREDENTIALS,
    NONSTANDARD_PORT,
    [
      'url_fragment',
      (url) => {
        return url.hash !== '';
      },
    ],
  ],
};

/**
 * Reason a download URL is rejected under the policy, or none when Studio may fetch it.
 */
const urlRejection = (policy: UrlPolicy, url: URL): Option.Option<string> => {
  const rejection = Array.findFirst(policy.rejections, ([, isRejected]) => {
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
const unsupportedUrl = (policy: UrlPolicy, url: URL, rejection: string) => {
  const host = diagnosticHost(url);

  return AttachmentError.make({
    message: `Studio rejected the attachment URL: ${rejection}${hostNote(host)}. ${policy.advice}`,
    reason: AttachmentUrlRejected.make({
      ...reportedHost(host),
      rejection,
    }),
  });
};

/**
 * Fails with a diagnostic attachment error when the policy does not allow the download URL.
 */
const requireSupportedUrl = (policy: UrlPolicy, url: URL): Result.Result<void, AttachmentError> => {
  return Option.match(urlRejection(policy, url), {
    onNone: Function.constant(Result.void),
    onSome: (rejection) => {
      return Result.fail(unsupportedUrl(policy, url, rejection));
    },
  });
};

/**
 * Parses a download URL, resolved against a base when one is given, and checks that the policy lets Studio fetch it.
 */
export const requireUrl = (policy: UrlPolicy, downloadUrl: string, base?: string): Result.Result<string, AttachmentError> => {
  return Result.gen(function* () {
    const url = yield* parseDownloadUrl(downloadUrl, base);
    yield* requireSupportedUrl(policy, url);

    return url.href;
  });
};

/**
 * Extracts the download URL from a decoded native file input and checks that Studio may
 * fetch it.
 */
export const requireAttachmentUrl = (binding: FileBinding) => {
  return requireUrl(CHAT_FILE_POLICY, binding.download_url);
};
