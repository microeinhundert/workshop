import { Function, HashMap, Option, Struct } from 'effect';
import { describe, expect, it } from 'vite-plus/test';

import { generationPath, jobKey, type WireRef } from './helpers/addresses.ts';
import { reviseJson, storedJson } from './helpers/bucket.ts';
import { type Studio, studio } from './helpers/studio.ts';

/**
 * HTML entities the detail page escapes, mapped to their characters.
 */
const HTML_ENTITIES = HashMap.fromIterable<string, string>([
  ['&#39;', "'"],
  ['&amp;', '&'],
  ['&gt;', '>'],
  ['&lt;', '<'],
  ['&quot;', '"'],
]);

/**
 * Detail page HTML of a generation.
 */
const page = async (fixture: Studio, ref: WireRef) => {
  return await (await fixture.get(generationPath('results', ref))).text();
};

/**
 * Prompt text the detail page displays, unescaped.
 */
const displayedPrompt = async (fixture: Studio, ref: WireRef) => {
  const content = Option.getOrThrowWith(Option.fromNullishOr(/<pre class="prompt-text">([\s\S]*?)<\/pre>/u.exec(await page(fixture, ref))), () => {
    return new Error('The page does not display a prompt');
  });

  return content[1].replaceAll(/&(?:amp|lt|gt|quot|#39);/gu, (entity) => {
    return HashMap.getUnsafe(HTML_ENTITIES, entity);
  });
};

/**
 * Turns a stored generation into a legacy record without its submitted prompt, applying a further revision.
 */
const legacy = async (fixture: Studio, ref: WireRef, revise: (record: any) => any = Function.identity) => {
  return await reviseJson(fixture.bucket, jobKey(ref), (record) => {
    return revise(Struct.omit(record, ['submitted_prompt']));
  });
};

/**
 * Stores a literal prompt on a generation.
 */
const storePrompt = async (fixture: Studio, ref: WireRef, prompt: string) => {
  await reviseJson(fixture.bucket, jobKey(ref), (record) => {
    return { ...record, submitted_prompt: prompt };
  });
};

describe('Version generation prompts', () => {
  it('stores exactly the prompt sent in the BFL request', async () => {
    const fixture = studio();
    const { ref } = await fixture.submitted();
    expect((await storedJson(fixture.bucket, jobKey(ref))).submitted_prompt).toBe(fixture.submissions()[0].prompt);
  });

  it('shows the complete submitted prompt in the version detail view', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    await expect(displayedPrompt(fixture, ref)).resolves.toBe(fixture.submissions()[0].prompt);
  });

  it('labels an exact saved prompt as submitted text', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    await expect(page(fixture, ref)).resolves.toMatch(/The exact prompt submitted for this version/u);
  });

  it('keeps an older version’s prompt when its draft is edited', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    await fixture.tool('compose_update', { draft_id: ref.draft_id, prompt: 'An entirely different caption for a future generation in this same draft.' });
    await expect(displayedPrompt(fixture, ref)).resolves.toBe(fixture.submissions()[0].prompt);
  });

  it.each([
    ['renders prompt markup as literal text', '<script>window.injected = true</script><img src=x onerror=alert(1)>'],
    ['preserves prompt strings that resemble template placeholders', 'Literal __SIZE__ and $& and __PROMPT_TEXT__ should remain readable.'],
  ])('%s', async (_, prompt) => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    await expect(displayedPrompt(fixture, ref)).resolves.not.toBe(prompt);
    await storePrompt(fixture, ref, prompt);
    await expect(displayedPrompt(fixture, ref)).resolves.toBe(prompt);
  });

  it('reconstructs a legacy version from its saved prompt and layout', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    await legacy(fixture, ref);
    await expect(displayedPrompt(fixture, ref)).resolves.toBe(fixture.submissions()[0].prompt);
  });

  it('identifies reconstructed legacy text instead of claiming an exact submission', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    await legacy(fixture, ref);
    await expect(page(fixture, ref)).resolves.toMatch(/Reconstructed from this version/u);
  });

  it('falls back to the saved caption when legacy layout data is incomplete', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    const caption = 'Historical saved caption with missing layout information.';
    await legacy(fixture, ref, (record) => {
      return { ...record, input: { ...Struct.omit(record.input, ['boxes']), prompt: caption } };
    });
    await expect(page(fixture, ref)).resolves.toContain(caption);
  });

  it('shows a clear unavailable state for versions with no saved prompt', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    await legacy(fixture, ref, (record) => {
      return Struct.omit(record, ['input']);
    });
    await expect(page(fixture, ref)).resolves.toMatch(/does not include a saved generation prompt/u);
  });

  it('keeps the exact prompt out of submission tool responses', async () => {
    const fixture = studio();
    const { ref } = await fixture.prepared();
    expect((await fixture.tool('compose_generate', ref)).submitted_prompt).toBeUndefined();
  });

  it('does not poll or generate while displaying the prompt', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    fixture.fetch.mockClear();
    await page(fixture, ref);
    expect(fixture.fetch).not.toHaveBeenCalled();
  });
});
