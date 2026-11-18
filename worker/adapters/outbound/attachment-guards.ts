import { Result, Schema } from 'effect';
import { AttachmentError } from './errors.ts';
const MAX_BYTES = 9 * 1024 * 1024;
const FileBinding = Schema.Struct({
  file_id: Schema.String,
  download_url: Schema.String,
});
export const downloadFailed = () =>
  new AttachmentError(
    'ATTACHMENT_DOWNLOAD_FAILED',
    'Could not download the attached photo from ChatGPT. Retry file access for the same attachment; keep the existing draft.',
    { retryable: true },
  );
export function requireAttachmentUrl(input: unknown) {
  return Result.gen(function* () {
    const binding = Schema.decodeUnknownResult(FileBinding)(input);
    if (
      Result.isFailure(binding) ||
      !binding.success.file_id.trim() ||
      binding.success.download_url.length > 16384
    )
      return yield* Result.fail(
        new AttachmentError(
          'ATTACHMENT_FILE_INPUT_REQUIRED',
          'ChatGPT did not supply a usable native file input. Refresh the plugin tools and select the existing attachment; a path or file ID alone cannot attach it.',
          { stage: 'file_binding' },
        ),
      );
    const url = yield* Result.try({
      try: () => new URL(binding.success.download_url),
      catch: () =>
        new AttachmentError(
          'ATTACHMENT_URL_INVALID',
          'Invalid chat image download URL',
          { stage: 'file_binding' },
        ),
    });
    const trusted =
      url.hostname === 'oaiusercontent.com' ||
      url.hostname.endsWith('.oaiusercontent.com') ||
      url.hostname === 'files.openai.com' ||
      url.hostname.endsWith('.blob.core.windows.net');
    const rejection =
      url.protocol !== 'https:'
        ? 'non_https_url'
        : !trusted
          ? 'untrusted_host'
          : url.username || url.password
            ? 'embedded_credentials'
            : url.port
              ? 'nonstandard_port'
              : url.hash
                ? 'url_fragment'
                : null;
    if (rejection) {
      const host =
        ['https:', 'http:'].includes(url.protocol) &&
        /^[a-z0-9.:[\]-]{1,253}$/i.test(url.hostname)
          ? url.hostname
          : null;
      return yield* Result.fail(
        new AttachmentError(
          'ATTACHMENT_URL_UNSUPPORTED',
          `Studio rejected the attachment URL: ${rejection}${host ? ` (host: ${host})` : ''}. Use the native ChatGPT file input for the existing attachment. Report this diagnostic; uploading the same photo again will not fix the URL binding.`,
          { stage: 'file_binding', urlHost: host, urlRejection: rejection },
        ),
      );
    }
    return url.href;
  });
}
export function requireAttachmentResponse(response: {
  status: number;
  headers: Readonly<Record<string, string | undefined>>;
}) {
  return Result.gen(function* () {
    if (response.status < 200 || response.status >= 300) {
      const redirect = response.status >= 300 && response.status < 400;
      return yield* Result.fail(
        new AttachmentError(
          'ATTACHMENT_HTTP_ERROR',
          redirect
            ? `ChatGPT file access returned a redirect (HTTP ${response.status}). Studio did not follow it; report this error instead of requesting another upload.`
            : `ChatGPT file access returned HTTP ${response.status}. ${response.status === 429 ? 'Wait before retrying file access.' : 'Refresh file access for the same attachment before requesting another upload.'}`,
          { httpStatus: response.status, retryable: !redirect },
        ),
      );
    }
    const length = Number(response.headers['content-length']);
    if (length > MAX_BYTES) yield* requireAttachmentSize(length);
  });
}
export const requireAttachmentBody = (
  body: ReadableStream<Uint8Array> | null,
): Result.Result<ReadableStream<Uint8Array>, AttachmentError> =>
  body ? Result.succeed(body) : Result.fail(downloadFailed());
export const requireAttachmentSize = (
  size: number,
): Result.Result<void, AttachmentError> =>
  size <= MAX_BYTES
    ? Result.succeed(undefined)
    : Result.fail(
        new AttachmentError(
          'ATTACHMENT_TOO_LARGE',
          'Image exceeds the 9 MiB upload limit. Resize the photo and attach it again.',
        ),
      );
export function requireAttachmentMime(
  data: Uint8Array,
): Result.Result<string, AttachmentError> {
  const png = [137, 80, 78, 71, 13, 10, 26, 10];
  const mime = png.every((byte, index) => data[index] === byte)
    ? 'image/png'
    : data[0] === 255 && data[1] === 216 && data[2] === 255
      ? 'image/jpeg'
      : null;
  return mime
    ? Result.succeed(mime)
    : Result.fail(
        new AttachmentError(
          'ATTACHMENT_FORMAT_UNSUPPORTED',
          'The attachment must be a JPEG or PNG photo. Convert the image and attach it again.',
          { stage: 'image_validation' },
        ),
      );
}
