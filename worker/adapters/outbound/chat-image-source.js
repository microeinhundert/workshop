const MAX_BYTES = 9 * 1024 * 1024;
const UPLOAD_AGAIN =
  'The chat image download expired or failed. Attach the photo again and retry on the same draft.';

function downloadUrl(file) {
  if (
    !file ||
    typeof file.file_id !== 'string' ||
    !file.file_id.trim() ||
    typeof file.download_url !== 'string' ||
    file.download_url.length > 16384
  )
    throw Error(
      'Select an uploaded chat image using the file input; a path or file ID alone cannot attach it.',
    );
  let url;
  try {
    url = new URL(file.download_url);
  } catch {
    throw Error('Invalid chat image download URL');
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
    throw Error(
      'Use the temporary download URL supplied for an uploaded ChatGPT file.',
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
        throw Error(UPLOAD_AGAIN);
      }
      const length = Number(response.headers.get('content-length'));
      if (length > MAX_BYTES) {
        await response.body?.cancel();
        throw Error(
          'Image exceeds the 9 MiB upload limit. Resize the photo and attach it again.',
        );
      }
      if (!response.body) throw Error(UPLOAD_AGAIN);
      reader = response.body.getReader();
      const chunks = [];
      let size = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > MAX_BYTES)
          throw Error(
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
        throw Error(
          'The attachment must be a JPEG or PNG photo. Convert the image and attach it again.',
        );
      return { mime, data };
    } catch (error) {
      if (controller.signal.aborted || error instanceof TypeError)
        throw Error(UPLOAD_AGAIN);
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
