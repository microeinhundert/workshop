import {
  requirePollingUrl,
  requireNoBflRedirect,
  requireAcceptedBflKey,
  requireSuccessfulPoll,
  requireResultUrl,
  requireResultResponse,
  requireResultSize,
} from './bfl-guards.js';
import {
  DEFAULT_RESOLUTION,
  requireResolution,
} from '../../domain/generation-settings.js';
import { encodeBase64 } from '../../shared/encoding.js';

export class BflImageGenerator {
  constructor(fetcher = (...args) => fetch(...args)) {
    this.fetcher = fetcher;
  }
  async request(url, options = {}) {
    const response = await this.fetcher(url, { ...options, redirect: 'manual' });
    requireNoBflRedirect(response);
    return response;
  }
  async verify(key) {
    const response = await this.request('https://api.bfl.ai/v1/credits', {
      headers: { 'x-key': key },
    });
    requireAcceptedBflKey(response);
  }
  async submit({ prompt, images, resolution = DEFAULT_RESOLUTION }, key) {
    requireResolution(resolution);
    const encodedImages = [];
    for (const image of Object.values(images))
      encodedImages.push(encodeBase64(await image.asset.readBytes()));
    const response = await this.request('https://api.bfl.ai/v1/flux-3-image', {
      method: 'POST',
      headers: { 'x-key': key, 'content-type': 'application/json' },
      body: JSON.stringify({
        prompt,
        images: encodedImages,
        resolution,
        aspect_ratio: 'auto',
        grounding: false,
      }),
    });
    if (!response.ok)
      return {
        status: 'Rejected',
        message: `BFL returned HTTP ${response.status}. Check the connection, credits or request.`,
      };
    const result = await response.json();
    return {
      bfl_id: result.id,
      polling_url: requirePollingUrl(result.polling_url),
      status: 'Pending',
      cost: result.cost ?? null,
    };
  }
  async poll(url, key, timeout = 15000) {
    const response = await this.request(requirePollingUrl(url), {
      headers: { 'x-key': key },
      signal: AbortSignal.timeout(timeout),
    });
    requireSuccessfulPoll(response);
    return response.json();
  }
  async recoverUrl(url, key) {
    const result = await this.poll(url, key, 10000);
    if (result.status !== 'Ready' || !result.result?.sample) return null;
    const sample = new URL(result.result.sample);
    return sample.protocol === 'https:' && !sample.username && !sample.password
      ? sample.href
      : null;
  }
  async download(value) {
    const url = requireResultUrl(value);
    const response = await this.request(url.href, {
      signal: AbortSignal.timeout(20000),
    });
    const mime = response.headers.get('content-type')?.split(';')[0];
    requireResultResponse(response, mime);
    const declaredSize = response.headers.get('content-length');
    if (declaredSize !== null) requireResultSize(Number(declaredSize));
    const reader = response.body.getReader();
    const chunks = [];
    let size = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        requireResultSize(size);
        chunks.push(value);
      }
    } catch (error) {
      await reader.cancel().catch(() => {});
      throw error;
    } finally {
      reader.releaseLock();
    }
    const data = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
      data.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return { mime, data };
  }
}
