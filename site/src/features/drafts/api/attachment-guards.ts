import { Array, Bytes, ByteSize, flow, HashSet, Number, Option, Result, Schema, String } from 'effect';
import { HttpClientResponse, Url } from 'effect/http';

import { hasPngSignature } from '@/features/drafts/model/image-guards';
import {
  AttachmentDownloadFailed,
  AttachmentError,
  AttachmentFileInputMissing,
  AttachmentFormatUnsupported,
  AttachmentHttpFailure,
  AttachmentTooLarge,
  AttachmentUrlInvalid,
  AttachmentUrlRejected,
} from '@/shared/model/errors';

/**
 * Largest attachment Studio downloads from ChatGPT.
 */
const MAX_ATTACHMENT_SIZE = ByteSize.mebibytes(9);

/**
 * Longest download URL accepted from a file binding.
 */
const MAX_DOWNLOAD_URL_LENGTH = 16_384;

/**
 * HTTP status for rate limiting, which calls for waiting rather than a new upload.
 */
const TOO_MANY_REQUESTS = 429;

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
 * Leading bytes of every JPEG file: the start-of-image marker and the next marker prefix.
 */
const JPEG_SIGNATURE = Uint8Array.of(255, 216, 255);

/**
 * Native file input ChatGPT passes to a tool call: a non-blank file id and a download URL
 * within the length limit.
 */
const FileBindingSchema = Schema.Struct({
  download_url: Schema.String.check(Schema.isMaxLength(MAX_DOWNLOAD_URL_LENGTH)),
  file_id: Schema.String.check(Schema.isPattern(/\S/u)),
});

/**
 * A decoded native file input.
 */
type FileBinding = typeof FileBindingSchema.Type;

/**
 * Retryable failure for an attachment download that could not complete.
 */
export const downloadFailed = () => {
  return AttachmentError.make({
    message: 'Could not download the attached photo from ChatGPT. Retry file access for the same attachment; keep the existing draft.',
    reason: AttachmentDownloadFailed.make(),
  });
};

/**
 * Failure for a tool call that did not receive a usable native file input.
 */
const fileInputRequired = () => {
  return AttachmentError.make({
    message: 'ChatGPT did not supply a usable native file input. Refresh the plugin tools and select the existing attachment; a path or file ID alone cannot attach it.',
    reason: AttachmentFileInputMissing.make(),
  });
};

/**
 * Decodes the native file input at the tool boundary, failing with a file-input diagnostic
 * when it is missing, malformed, has a blank file id or an oversized download URL.
 */
export const decodeFileBinding = flow(Schema.decodeUnknownResult(FileBindingSchema), Result.mapError(fileInputRequired));

/**
 * Parses the download URL, failing with an attachment error when it is malformed.
 */
const parseDownloadUrl = (downloadUrl: string) => {
  return Result.mapError(Url.fromString(downloadUrl), () => {
    return AttachmentError.make({ message: 'Invalid chat image download URL', reason: AttachmentUrlInvalid.make() });
  });
};

/**
 * Whether a host belongs to the services ChatGPT serves attachments from.
 */
const isTrustedHost = (hostname: string) => {
  return (
    HashSet.has(TRUSTED_HOSTS, hostname) ||
    Array.some(TRUSTED_HOST_SUFFIXES, (suffix) => {
      return String.endsWith(suffix)(hostname);
    })
  );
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
      return url.username !== '' || url.password !== '';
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

  return Option.map(rejection, ([reason]) => {
    return reason;
  });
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
 * Diagnostic suffix naming the rejected host, or nothing when it is unknown.
 */
const hostNote = (host: Option.Option<string>) => {
  return Option.match(host, {
    onNone: () => {
      return '';
    },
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
    reason: AttachmentUrlRejected.make({ host: Option.getOrNull(host), rejection }),
  });
};

/**
 * Fails with a diagnostic attachment error when the download URL is not allowed.
 */
const requireSupportedUrl = (url: URL): Result.Result<void, AttachmentError> => {
  return Option.match(urlRejection(url), {
    onNone: () => {
      return Result.void;
    },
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

/**
 * Whether an HTTP status is a redirect, which Studio never follows.
 */
const isRedirect = Number.between({ maximum: 399, minimum: 300 });

/**
 * Whether an HTTP status reports a successful download.
 */
export const isSuccessfulStatus = Number.between({ maximum: 299, minimum: 200 });

/**
 * The headers of an attachment download checked before its body is read: the declared length, when present.
 */
export const AttachmentHeaders = Schema.Struct({
  'content-length': Schema.optional(Schema.FiniteFromString),
});

/**
 * User-facing guidance for a failed download, tailored to redirects and rate limits.
 */
const httpErrorMessage = (status: number) => {
  if (isRedirect(status)) {
    return `ChatGPT file access returned a redirect (HTTP ${status}). Studio did not follow it; report this error instead of requesting another upload.`;
  }

  if (status === TOO_MANY_REQUESTS) {
    return `ChatGPT file access returned HTTP ${status}. Wait before retrying file access.`;
  }

  return `ChatGPT file access returned HTTP ${status}. Refresh file access for the same attachment before requesting another upload.`;
};

/**
 * The attachment error for a download that did not return a 2xx status. Redirects are not retryable because
 * following them is never allowed.
 */
export const attachmentHttpFailure = ({ status }: Pick<HttpClientResponse.HttpClientResponse, 'status'>) => {
  return AttachmentError.make({ message: httpErrorMessage(status), reason: AttachmentHttpFailure.make({ isRetryable: !isRedirect(status), status }) });
};

/**
 * Fails when an attachment exceeds the upload limit.
 */
export const requireAttachmentSize = (size: number): Result.Result<void, AttachmentError> => {
  if (ByteSize.isGreaterThan(ByteSize.bytes(size), MAX_ATTACHMENT_SIZE)) {
    return Result.fail(AttachmentError.make({ message: 'Image exceeds the 9 MiB upload limit. Resize the photo and attach it again.', reason: AttachmentTooLarge.make() }));
  }

  return Result.void;
};

/**
 * Fails when the declared length of an attachment exceeds the upload limit; an absent header defers the check
 * to the streamed size.
 */
export const requireDeclaredAttachmentSize = ({ 'content-length': contentLength }: typeof AttachmentHeaders.Type): Result.Result<void, AttachmentError> => {
  return Option.match(Option.fromUndefinedOr(contentLength), {
    onNone: () => {
      return Result.void;
    },
    onSome: requireAttachmentSize,
  });
};

/**
 * Fails with a download failure when the underlying fetch response has no body.
 */
export const requireAttachmentBody = (response: HttpClientResponse.HttpClientResponse): Result.Result<void, AttachmentError> => {
  const hasNoBody = Option.exists(HttpClientResponse.toWeb(response), (nativeResponse) => {
    return nativeResponse.body === null;
  });

  if (hasNoBody) {
    return Result.fail(downloadFailed());
  }

  return Result.void;
};

/**
 * Detects PNG or JPEG from the leading bytes, ignoring the declared content type.
 */
const detectMime = (data: Uint8Array): Option.Option<string> => {
  if (hasPngSignature(data)) {
    return Option.some('image/png');
  }

  if (Bytes.Equivalence(data.subarray(0, 3), JPEG_SIGNATURE)) {
    return Option.some('image/jpeg');
  }

  return Option.none();
};

/**
 * Fails unless the downloaded bytes are a PNG or JPEG and returns the detected type.
 */
export const requireAttachmentMime = (data: Uint8Array): Result.Result<string, AttachmentError> => {
  const mime = detectMime(data);

  if (Option.isNone(mime)) {
    return Result.fail(AttachmentError.make({ message: 'The attachment must be a JPEG or PNG photo. Convert the image and attach it again.', reason: AttachmentFormatUnsupported.make() }));
  }

  return Result.succeed(mime.value);
};
