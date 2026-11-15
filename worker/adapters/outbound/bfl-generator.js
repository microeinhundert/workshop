import { encodeBase64 } from '../../shared/encoding.js';

function pollingUrl(value) {
  const url = new URL(value);
  if (
    url.protocol !== 'https:' ||
    !(url.hostname === 'api.bfl.ai' || url.hostname.endsWith('.bfl.ai')) ||
    url.username ||
    url.password
  )
    throw Error('Invalid BFL polling host');
  return url.href;
}

export class BflImageGenerator {
  constructor(fetcher = (...args) => fetch(...args)) {
    this.fetcher = fetcher;
  }
  async request(url, options = {}) {
    const response = await this.fetcher(url, { ...options, redirect: 'manual' });
    if (response.status >= 300 && response.status < 400)
      throw Error(
        'BFL returned an unexpected redirect. The request was stopped without forwarding credentials.',
      );
    return response;
  }
  async verify(key) {
    const response = await this.request('https://api.bfl.ai/v1/credits', {
      headers: { 'x-key': key },
    });
    if (!response.ok)
      throw Error(`BFL did not accept the key (HTTP ${response.status}).`);
  }
  async submit({ prompt, images }, key) {
    const response = await this.request('https://api.bfl.ai/v1/flux-3-image', {
      method: 'POST',
      headers: { 'x-key': key, 'content-type': 'application/json' },
      body: JSON.stringify({
        prompt,
        images: [
          encodeBase64(await images.scene.asset.readBytes()),
          encodeBase64(await images.person.asset.readBytes()),
        ],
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
      polling_url: pollingUrl(result.polling_url),
      status: 'Pending',
      cost: result.cost ?? null,
    };
  }
  async poll(url, key, timeout = 15000) {
    const response = await this.request(pollingUrl(url), {
      headers: { 'x-key': key },
      signal: AbortSignal.timeout(timeout),
    });
    if (!response.ok) throw Error('Polling failed; resume the same job later');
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
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password)
      throw Error('Invalid BFL result URL');
    if (
      !['.bfl.ai', '.bfl.ml', '.blob.core.windows.net', '.amazonaws.com'].some(
        (suffix) => url.hostname.endsWith(suffix),
      )
    )
      throw Error('Unrecognized BFL download host; result remains at BFL');
    const response = await this.request(url.href, {
      signal: AbortSignal.timeout(20000),
    });
    const mime = response.headers.get('content-type')?.split(';')[0];
    if (!response.ok || !['image/jpeg', 'image/png', 'image/webp'].includes(mime))
      throw Error('Result download failed; resume this job');
    const data = new Uint8Array(await response.arrayBuffer());
    if (data.length > 24 * 1024 * 1024) throw Error('Result too large');
    return { mime, data };
  }
}
