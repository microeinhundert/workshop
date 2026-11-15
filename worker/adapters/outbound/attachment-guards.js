import { AttachmentError } from './errors.js';

const MAX_BYTES = 9 * 1024 * 1024;

export const downloadFailed = () =>
  new AttachmentError(
    'ATTACHMENT_DOWNLOAD_FAILED',
    'Could not download the attached photo from ChatGPT. Retry file access for the same attachment; keep the existing draft.',
    { retryable: true },
  );

export function requireAttachmentUrl(file) {
  if (
    !file ||
    typeof file.file_id !== 'string' ||
    !file.file_id.trim() ||
    typeof file.download_url !== 'string' ||
    file.download_url.length > 16384
  )
    throw new AttachmentError(
      'ATTACHMENT_FILE_INPUT_REQUIRED',
      'ChatGPT did not supply a usable native file input. Refresh the plugin tools and select the existing attachment; a path or file ID alone cannot attach it.',
      { stage: 'file_binding' },
    );
  let url;
  try {
    url = new URL(file.download_url);
  } catch {
    throw new AttachmentError(
      'ATTACHMENT_URL_INVALID',
      'Invalid chat image download URL',
      { stage: 'file_binding' },
    );
  }
  const trustedHost =
    url.hostname === 'oaiusercontent.com' ||
    url.hostname.endsWith('.oaiusercontent.com') ||
    url.hostname === 'files.openai.com' ||
    // Exact regional file host observed in native ChatGPT attachment calls.
    url.hostname === 'oaisdmntprdenmarkeast.blob.core.windows.net';
  const rejection =
    url.protocol !== 'https:'
      ? 'non_https_url'
      : !trustedHost
        ? 'untrusted_host'
        : url.username || url.password
          ? 'embedded_credentials'
          : url.port
            ? 'nonstandard_port'
            : url.hash
              ? 'url_fragment'
              : null;
  requireSupportedAttachmentUrl(url, rejection);
  return url.href;
}

function requireSupportedAttachmentUrl(url, rejection) {
  if (!rejection) return;
  // Never include the path, query, fragment, user info or file ID in diagnostics.
  // Non-HTTP URL authorities can contain file pointers rather than hostnames.
  const host =
    ['https:', 'http:'].includes(url.protocol) &&
    /^[a-z0-9.:[\]-]{1,253}$/i.test(url.hostname)
      ? url.hostname
      : null;
  throw new AttachmentError(
    'ATTACHMENT_URL_UNSUPPORTED',
    `Studio rejected the attachment URL: ${rejection}${host ? ` (host: ${host})` : ''}. ` +
      'Use the native ChatGPT file input for the existing attachment. Report this diagnostic; uploading the same photo again will not fix the URL binding.',
    { stage: 'file_binding', urlHost: host, urlRejection: rejection },
  );
}

export async function requireAttachmentResponse(response) {
  if (!response.ok) {
    await response.body?.cancel();
    const redirect = response.status >= 300 && response.status < 400;
    throw new AttachmentError(
      'ATTACHMENT_HTTP_ERROR',
      redirect
        ? `ChatGPT file access returned a redirect (HTTP ${response.status}). Studio did not follow it; report this error instead of requesting another upload.`
        : `ChatGPT file access returned HTTP ${response.status}. ${response.status === 429 ? 'Wait before retrying file access.' : 'Refresh file access for the same attachment before requesting another upload.'}`,
      { httpStatus: response.status, retryable: !redirect },
    );
  }
  const length = Number(response.headers.get('content-length'));
  if (length > MAX_BYTES) {
    await response.body?.cancel();
    requireAttachmentSize(length);
  }
}
export function requireAttachmentBody(body) {
  if (!body) throw downloadFailed();
  return body;
}
export function requireAttachmentSize(size) {
  if (size > MAX_BYTES)
    throw new AttachmentError(
      'ATTACHMENT_TOO_LARGE',
      'Image exceeds the 9 MiB upload limit. Resize the photo and attach it again.',
    );
}
export function requireAttachmentMime(data) {
  // File metadata and HTTP MIME may be absent or generic. Detect the actual bytes.
  const png = [137, 80, 78, 71, 13, 10, 26, 10];
  const mime = png.every((byte, i) => data[i] === byte)
    ? 'image/png'
    : data[0] === 255 && data[1] === 216 && data[2] === 255
      ? 'image/jpeg'
      : null;
  if (!mime)
    throw new AttachmentError(
      'ATTACHMENT_FORMAT_UNSUPPORTED',
      'The attachment must be a JPEG or PNG photo. Convert the image and attach it again.',
      { stage: 'image_validation' },
    );
  return mime;
}
export function attachmentDownloadError(error, signal) {
  return signal.aborted || error instanceof TypeError ? downloadFailed() : error;
}
