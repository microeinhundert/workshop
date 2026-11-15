const MAX_BYTES = 9 * 1024 * 1024;
class AttachmentError extends Error {
  constructor(
    code,
    message,
    { retryable = false, httpStatus, stage = 'download' } = {},
  ) {
    super(message);
    Object.assign(this, { code, retryable, httpStatus, stage });
  }
}

const downloadFailed = () =>
  new AttachmentError(
    'ATTACHMENT_DOWNLOAD_FAILED',
    'Could not download the attached photo from ChatGPT. Retry file access for the same attachment; keep the existing draft.',
    { retryable: true },
  );

function downloadUrl(file) {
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
    url.hostname === 'files.openai.com';
  if (
    url.protocol !== 'https:' ||
    !trustedHost ||
    url.username ||
    url.password ||
    url.port ||
    url.hash
  )
    throw new AttachmentError(
      'ATTACHMENT_URL_UNSUPPORTED',
      'The download URL for this ChatGPT file is not supported by Studio. Report this error instead of asking for the same upload again.',
      { stage: 'file_binding' },
    );
  return url.href;
}

/** Downloads only host-authorized chat files; URLs and credentials are never persisted. */
export class ChatImageSource {
  constructor(fetcher = (...args) => fetch(...args)) {
    this.fetcher = fetcher;
  }
  async download(file) {
    const url = downloadUrl(file);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20000);
    let reader;
    try {
      const response = await this.fetcher(url, {
        redirect: 'manual',
        signal: controller.signal,
      });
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
        throw new AttachmentError(
          'ATTACHMENT_TOO_LARGE',
          'Image exceeds the 9 MiB upload limit. Resize the photo and attach it again.',
        );
      }
      if (!response.body) throw downloadFailed();
      reader = response.body.getReader();
      const chunks = [];
      let size = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > MAX_BYTES)
          throw new AttachmentError(
            'ATTACHMENT_TOO_LARGE',
            'Image exceeds the 9 MiB upload limit. Resize the photo and attach it again.',
          );
        chunks.push(value);
      }
      const data = new Uint8Array(size);
      let offset = 0;
      for (const chunk of chunks) {
        data.set(chunk, offset);
        offset += chunk.byteLength;
      }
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
      return { mime, data };
    } catch (error) {
      if (controller.signal.aborted || error instanceof TypeError)
        throw downloadFailed();
      throw error;
    } finally {
      clearTimeout(timer);
      if (reader) {
        try {
          await reader.cancel();
        } catch {
          /* Download may already be closed. */
        }
      }
    }
  }
}
