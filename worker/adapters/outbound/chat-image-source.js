import {
  requireAttachmentUrl,
  requireAttachmentResponse,
  requireAttachmentBody,
  requireAttachmentSize,
  requireAttachmentMime,
  attachmentDownloadError,
} from './attachment-guards.js';

/** Downloads only host-authorized chat files; URLs and credentials are never persisted. */
export class ChatImageSource {
  constructor(fetcher = (...args) => fetch(...args)) {
    this.fetcher = fetcher;
  }
  async download(file) {
    const url = requireAttachmentUrl(file);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20000);
    let reader;
    try {
      const response = await this.fetcher(url, {
        redirect: 'manual',
        signal: controller.signal,
      });
      await requireAttachmentResponse(response);
      reader = requireAttachmentBody(response.body).getReader();
      const chunks = [];
      let size = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        requireAttachmentSize(size);
        chunks.push(value);
      }
      const data = new Uint8Array(size);
      let offset = 0;
      for (const chunk of chunks) {
        data.set(chunk, offset);
        offset += chunk.byteLength;
      }
      const mime = requireAttachmentMime(data);
      return { mime, data };
    } catch (error) {
      throw attachmentDownloadError(error, controller.signal);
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
