import {
  requirePollingUrl,
  requireNoBflRedirect,
  requireAcceptedBflKey,
  requireSuccessfulPoll,
  requireResultUrl,
  requireResultResponse,
  requireResultSize,
} from './bfl-guards.js';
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
  async submit({ prompt, images }, key) {
    const encodedImages = [];
    for (const image of Object.values(images))
      encodedImages.push(encodeBase64(await image.asset.readBytes()));
    const response = await this.request('https://api.bfl.ai/v1/flux-3-image', {
      method: 'POST',
      headers: { 'x-key': key, 'content-type': 'application/json' },
      body: JSON.stringify({
        prompt,
        images: encodedImages,
        resolution: '2k',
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
    const data = new Uint8Array(await response.arrayBuffer());
    requireResultSize(data.length);
    return { mime, data };
  }
}
