import { Function, HashSet, Option, String } from 'effect';

import type { FileBinding } from '#src/features/drafts/api/attachment-file-binding.ts';
import { hasHostSuffix } from '#src/shared/api/url-checks.ts';
import { diagnosticHost, EMBEDDED_CREDENTIALS, NON_HTTPS, NONSTANDARD_PORT, requireUrlWith, type UrlFailures, type UrlPolicy } from '#src/shared/api/url-policy.ts';
import { AttachmentError, AttachmentUrlInvalid, AttachmentUrlRejected } from '#src/shared/model/attachment-failures.ts';

/**
 * Exact hosts ChatGPT serves attachment downloads from.
 */
const TRUSTED_HOSTS = HashSet.make('oaiusercontent.com', 'files.openai.com');

/**
 * Host suffixes of the storage services behind ChatGPT attachment downloads. `.blob.core.windows.net` covers every
 * Azure storage account, not only ChatGPT's: the list narrows hosts by service, not by owner.
 */
const TRUSTED_HOST_SUFFIXES = ['.oaiusercontent.com', '.blob.core.windows.net'];

/**
 * Whether a host belongs to the services ChatGPT serves attachments from.
 */
const isTrustedHost = (hostname: string) => {
  return HashSet.has(TRUSTED_HOSTS, hostname) || hasHostSuffix(hostname, TRUSTED_HOST_SUFFIXES);
};

/**
 * Download URLs of photos the draft card uploaded to ChatGPT, in the order their rules are checked. Only plain HTTPS
 * URLs on the trusted hosts above are fetched through this policy, which keeps a tool call's download link on those
 * storage services. It is not the Worker's whole SSRF boundary: the web-image path fetches any public HTTPS host
 * through its own vetted redirects.
 */
const CHAT_FILE_POLICY: UrlPolicy = {
  advice: 'Report this diagnostic; uploading the same photo again from the draft card will not fix the URL binding.',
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
        return String.isNonEmpty(url.hash);
      },
    ],
  ],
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
 * The attachment errors of a download URL that is malformed or that a policy rejects.
 */
const ATTACHMENT_URL_FAILURES: UrlFailures<AttachmentError> = {
  invalid: () => {
    return AttachmentError.make({
      message: 'Invalid image download URL',
      reason: AttachmentUrlInvalid.make(),
    });
  },
  rejected: unsupportedUrl,
};

/**
 * Parses a download URL, resolved against a base when one is given, and checks that the policy lets Studio fetch it.
 */
export const requireUrl = (policy: UrlPolicy, downloadUrl: string, base?: string) => {
  return requireUrlWith(ATTACHMENT_URL_FAILURES, policy)(downloadUrl, base);
};

/**
 * Extracts the download URL from a decoded uploaded file and checks that Studio may
 * fetch it.
 */
export const requireAttachmentUrl = (binding: FileBinding) => {
  return requireUrl(CHAT_FILE_POLICY, binding.downloadUrl);
};
