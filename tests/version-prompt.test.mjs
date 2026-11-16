import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { studio } from './helpers/studio.mjs';

const key = (ref) => `users/alice/jobs/${ref.draft_id}/${ref.request_id}`;
const page = async (f, ref) =>
  (
    await f.request(`/results/${ref.draft_id}/${ref.request_id}`, { method: 'GET' })
  ).text();
function displayedPrompt(html) {
  const content = html.match(/<pre class="prompt-text">([\s\S]*?)<\/pre>/)[1];
  return content.replace(
    /&(?:amp|lt|gt|quot|#39);/g,
    (entity) =>
      ({
        '&amp;': '&',
        '&lt;': '<',
        '&gt;': '>',
        '&quot;': '"',
        '&#39;': "'",
      })[entity],
  );
}
async function legacy(f, ref, modify = () => {}) {
  const record = await (await f.bucket.get(key(ref))).json();
  delete record.submitted_prompt;
  modify(record);
  await f.bucket.put(key(ref), JSON.stringify(record));
}

describe('Version generation prompts', () => {
  it('stores exactly the prompt sent in the BFL request', async (t) => {
    const f = studio(t);
    const { ref } = await f.submitted();
    const submitted = JSON.parse(
      f.requests('/flux-3-image')[0].arguments[1].body,
    ).prompt;
    assert.equal(
      (await (await f.bucket.get(key(ref))).json()).submitted_prompt,
      submitted,
    );
  });

  it('shows the complete submitted prompt in the version detail view', async (t) => {
    const f = studio(t);
    const { ref } = await f.completed();
    const submitted = JSON.parse(
      f.requests('/flux-3-image')[0].arguments[1].body,
    ).prompt;
    assert.equal(displayedPrompt(await page(f, ref)), submitted);
  });

  it('labels an exact saved prompt as submitted text', async (t) => {
    const f = studio(t);
    const { ref } = await f.completed();
    assert.match(await page(f, ref), /The exact prompt submitted for this version/);
  });

  it('keeps an older version’s prompt when its draft is edited', async (t) => {
    const f = studio(t);
    const { ref } = await f.completed();
    const submitted = JSON.parse(
      f.requests('/flux-3-image')[0].arguments[1].body,
    ).prompt;
    await f.tool('compose_update', {
      draft_id: ref.draft_id,
      prompt:
        'An entirely different caption for a future generation in this same draft.',
    });
    assert.equal(displayedPrompt(await page(f, ref)), submitted);
  });

  it('renders prompt markup as literal text', async (t) => {
    const f = studio(t);
    const { ref } = await f.completed();
    const record = await (await f.bucket.get(key(ref))).json();
    record.submitted_prompt =
      '<script>window.injected = true</script><img src=x onerror=alert(1)>';
    await f.bucket.put(key(ref), JSON.stringify(record));
    assert.equal(displayedPrompt(await page(f, ref)), record.submitted_prompt);
  });

  it('preserves prompt strings that resemble template placeholders', async (t) => {
    const f = studio(t);
    const { ref } = await f.completed();
    const record = await (await f.bucket.get(key(ref))).json();
    record.submitted_prompt =
      'Literal __SIZE__ and $& and __PROMPT_TEXT__ should remain readable.';
    await f.bucket.put(key(ref), JSON.stringify(record));
    assert.equal(displayedPrompt(await page(f, ref)), record.submitted_prompt);
  });

  it('reconstructs a legacy version from its saved prompt and layout', async (t) => {
    const f = studio(t);
    const { ref } = await f.completed();
    const submitted = JSON.parse(
      f.requests('/flux-3-image')[0].arguments[1].body,
    ).prompt;
    await legacy(f, ref);
    assert.equal(displayedPrompt(await page(f, ref)), submitted);
  });

  it('identifies reconstructed legacy text instead of claiming an exact submission', async (t) => {
    const f = studio(t);
    const { ref } = await f.completed();
    await legacy(f, ref);
    assert.match(await page(f, ref), /Reconstructed from this version/);
  });

  it('falls back to the saved caption when legacy layout data is incomplete', async (t) => {
    const f = studio(t);
    const { ref } = await f.completed();
    const caption = 'Historical saved caption with missing layout information.';
    await legacy(f, ref, (record) => {
      record.input.prompt = caption;
      delete record.input.boxes;
    });
    assert.ok((await page(f, ref)).includes(caption));
  });

  it('shows a clear unavailable state for versions with no saved prompt', async (t) => {
    const f = studio(t);
    const { ref } = await f.completed();
    await legacy(f, ref, (record) => {
      delete record.input;
    });
    assert.match(await page(f, ref), /does not include a saved generation prompt/);
  });

  it('keeps the exact prompt out of submission tool responses', async (t) => {
    const f = studio(t);
    const { ref } = await f.prepared();
    assert.equal((await f.tool('compose_generate', ref)).submitted_prompt, undefined);
  });

  it('does not poll or generate while displaying the prompt', async (t) => {
    const f = studio(t);
    const { ref } = await f.completed();
    f.fetch.mock.resetCalls();
    await page(f, ref);
    assert.equal(f.fetch.mock.callCount(), 0);
  });
});
