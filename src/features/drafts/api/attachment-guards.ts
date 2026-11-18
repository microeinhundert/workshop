import { HashSet, Option, Result, Schema } from 'effect';

import { PNG_SIGNATURE } from '@/features/drafts/model/image-guards';
import { AttachmentError } from '@/shared/model/errors';

const MAX_BYTES = 9 * 1024 * 1024;

const MAX_DOWNLOAD_URL_LENGTH = 16_384;

const TOO_MANY_REQUESTS = 429;

const TRUSTED_HOSTS = HashSet.make('oaiusercontent.com', 'files.openai.com');

const TRUSTED_HOST_SUFFIXES = ['.oaiusercontent.com', '.blob.core.windows.net'];

const DIAGNOSTIC_PROTOCOLS = HashSet.make('https:', 'http:');

const DIAGNOSTIC_HOST_PATTERN = /^[a-z0-9.:[\]-]{1,253}$/iu;

const FileBinding = Schema.Struct({
  download_url: Schema.String,
  file_id: Schema.String,
});

export const downloadFailed = () => {
  return new AttachmentError('ATTACHMENT_DOWNLOAD_FAILED', 'Could not download the attached photo from ChatGPT. Retry file access for the same attachment; keep the existing draft.', { retryable: true });
};

const fileInputRequired = () => {
  return new AttachmentError(
    'ATTACHMENT_FILE_INPUT_REQUIRED',
    'ChatGPT did not supply a usable native file input. Refresh the plugin tools and select the existing attachment; a path or file ID alone cannot attach it.',
    {
      stage: 'file_binding',
    },
  );
};

const requireFileBinding = (input: unknown) => {
  const binding = Schema.decodeUnknownResult(FileBinding)(input);
  if (Result.isFailure(binding) || binding.success.file_id.trim() === '' || binding.success.download_url.length > MAX_DOWNLOAD_URL_LENGTH) {
    return Result.fail(fileInputRequired());
  }
  return Result.succeed(binding.success);
};

const parseDownloadUrl = (downloadUrl: string) => {
  return Result.try({
    catch: () => {
      return new AttachmentError('ATTACHMENT_URL_INVALID', 'Invalid chat image download URL', { stage: 'file_binding' });
    },
    try: () => {
      return new URL(downloadUrl);
    },
  });
};

const isTrustedHost = (hostname: string) => {
  return (
    HashSet.has(TRUSTED_HOSTS, hostname) ||
    TRUSTED_HOST_SUFFIXES.some((suffix) => {
      return hostname.endsWith(suffix);
    })
  );
};

const urlRejection = (url: URL): Option.Option<string> => {
  if (url.protocol !== 'https:') {
    return Option.some('non_https_url');
  }
  if (!isTrustedHost(url.hostname)) {
    return Option.some('untrusted_host');
  }
  if (url.username !== '' || url.password !== '') {
    return Option.some('embedded_credentials');
  }
  if (url.port !== '') {
    return Option.some('nonstandard_port');
  }
  if (url.hash !== '') {
    return Option.some('url_fragment');
  }
  return Option.none();
};

const diagnosticHost = (url: URL) => {
  if (!HashSet.has(DIAGNOSTIC_PROTOCOLS, url.protocol) || !DIAGNOSTIC_HOST_PATTERN.test(url.hostname)) {
    return null;
  }
  return url.hostname;
};

const hostNote = (host: null | string) => {
  if (host === null || host === '') {
    return '';
  }
  return ` (host: ${host})`;
};

const requireSupportedUrl = (url: URL): Result.Result<void, AttachmentError> => {
  const rejection = urlRejection(url);
  if (Option.isSome(rejection)) {
    const host = diagnosticHost(url);
    return Result.fail(
      new AttachmentError(
        'ATTACHMENT_URL_UNSUPPORTED',
        `Studio rejected the attachment URL: ${rejection.value}${hostNote(host)}. Use the native ChatGPT file input for the existing attachment. Report this diagnostic; uploading the same photo again will not fix the URL binding.`,
        { stage: 'file_binding', urlHost: host, urlRejection: rejection.value },
      ),
    );
  }
  return Result.void;
};

export const requireAttachmentUrl = (input: unknown): Result.Result<string, AttachmentError> => {
  return Result.gen(function* () {
    const binding = yield* requireFileBinding(input);
    const url = yield* parseDownloadUrl(binding.download_url);
    yield* requireSupportedUrl(url);
    return url.href;
  });
};

const isRedirect = (status: number) => {
  return status >= 300 && status < 400;
};

const httpErrorMessage = (status: number) => {
  if (isRedirect(status)) {
    return `ChatGPT file access returned a redirect (HTTP ${status}). Studio did not follow it; report this error instead of requesting another upload.`;
  }
  if (status === TOO_MANY_REQUESTS) {
    return `ChatGPT file access returned HTTP ${status}. Wait before retrying file access.`;
  }
  return `ChatGPT file access returned HTTP ${status}. Refresh file access for the same attachment before requesting another upload.`;
};

const requireSuccessStatus = (status: number): Result.Result<void, AttachmentError> => {
  if (status < 200 || status >= 300) {
    return Result.fail(new AttachmentError('ATTACHMENT_HTTP_ERROR', httpErrorMessage(status), { httpStatus: status, retryable: !isRedirect(status) }));
  }
  return Result.void;
};

export const requireAttachmentSize = (size: number): Result.Result<void, AttachmentError> => {
  if (size > MAX_BYTES) {
    return Result.fail(new AttachmentError('ATTACHMENT_TOO_LARGE', 'Image exceeds the 9 MiB upload limit. Resize the photo and attach it again.'));
  }
  return Result.void;
};

export const requireAttachmentResponse = (response: { headers: Readonly<Record<string, string | undefined>>; status: number }) => {
  return Result.gen(function* () {
    yield* requireSuccessStatus(response.status);
    const contentLength = Number(response.headers['content-length']);
    if (contentLength > MAX_BYTES) {
      yield* requireAttachmentSize(contentLength);
    }
  });
};

export const requireAttachmentBody = (body: null | ReadableStream<Uint8Array>): Result.Result<ReadableStream<Uint8Array>, AttachmentError> => {
  if (body === null) {
    return Result.fail(downloadFailed());
  }
  return Result.succeed(body);
};

const detectMime = (data: Uint8Array): Option.Option<string> => {
  const isPng = PNG_SIGNATURE.every((byte, index) => {
    return data[index] === byte;
  });
  if (isPng) {
    return Option.some('image/png');
  }
  if (data[0] === 255 && data[1] === 216 && data[2] === 255) {
    return Option.some('image/jpeg');
  }
  return Option.none();
};

export const requireAttachmentMime = (data: Uint8Array): Result.Result<string, AttachmentError> => {
  const mime = detectMime(data);
  if (Option.isNone(mime)) {
    return Result.fail(new AttachmentError('ATTACHMENT_FORMAT_UNSUPPORTED', 'The attachment must be a JPEG or PNG photo. Convert the image and attach it again.', { stage: 'image_validation' }));
  }
  return Result.succeed(mime.value);
};
