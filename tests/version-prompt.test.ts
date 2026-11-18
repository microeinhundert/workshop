import { describe, expect, it } from 'vite-plus/test';

import { studio } from './helpers/studio.ts';

type Studio = ReturnType<typeof studio>;

interface Ref {
  draft_id: string;
  request_id: string;
}

const HTML_ENTITIES: Record<string, string> = {
  '&#39;': "'",
  '&amp;': '&',
  '&gt;': '>',
  '&lt;': '<',
  '&quot;': '"',
};

const key = (ref: Ref) => {
  return `users/alice/jobs/${ref.draft_id}/${ref.request_id}`;
};

const page = async (fixture: Studio, ref: Ref) => {
  const response = await fixture.request(`/results/${ref.draft_id}/${ref.request_id}`, { method: 'GET' });
  return await response.text();
};

const displayedPrompt = (html: string) => {
  const content = /<pre class="prompt-text">([\s\S]*?)<\/pre>/u.exec(html);
  if (content === null) {
    throw new Error('The page does not display a prompt');
  }
  return content[1].replaceAll(/&(?:amp|lt|gt|quot|#39);/gu, (entity) => {
    return HTML_ENTITIES[entity];
  });
};

const submittedPrompt = (fixture: Studio) => {
  return JSON.parse(fixture.requests('/flux-3-image')[0].init?.body as string).prompt;
};

const storedJob = async (fixture: Studio, ref: Ref) => {
  const stored = await fixture.bucket.get(key(ref));
  if (stored === null) {
    throw new Error('Missing stored job');
  }
  return (await stored.json()) as Record<string, any>;
};

const legacy = async (fixture: Studio, ref: Ref, modify?: (record: Record<string, any>) => void) => {
  const record = await storedJob(fixture, ref);
  delete record.submitted_prompt;
  modify?.(record);
  await fixture.bucket.put(key(ref), JSON.stringify(record));
};

describe('Version generation prompts', () => {
  it('stores exactly the prompt sent in the BFL request', async () => {
    const fixture = studio();
    const { ref } = await fixture.submitted();
    const submitted = submittedPrompt(fixture);
    expect((await storedJob(fixture, ref)).submitted_prompt).toBe(submitted);
  });

  it('shows the complete submitted prompt in the version detail view', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    const submitted = submittedPrompt(fixture);
    expect(displayedPrompt(await page(fixture, ref))).toBe(submitted);
  });

  it('labels an exact saved prompt as submitted text', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    await expect(page(fixture, ref)).resolves.toMatch(/The exact prompt submitted for this version/u);
  });

  it('keeps an older version’s prompt when its draft is edited', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    const submitted = submittedPrompt(fixture);
    await fixture.tool('compose_update', {
      draft_id: ref.draft_id,
      prompt: 'An entirely different caption for a future generation in this same draft.',
    });
    expect(displayedPrompt(await page(fixture, ref))).toBe(submitted);
  });

  it('renders prompt markup as literal text', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    const record = await storedJob(fixture, ref);
    record.submitted_prompt = '<script>window.injected = true</script><img src=x onerror=alert(1)>';
    await fixture.bucket.put(key(ref), JSON.stringify(record));
    expect(displayedPrompt(await page(fixture, ref))).toBe(record.submitted_prompt);
  });

  it('preserves prompt strings that resemble template placeholders', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    const record = await storedJob(fixture, ref);
    record.submitted_prompt = 'Literal __SIZE__ and $& and __PROMPT_TEXT__ should remain readable.';
    await fixture.bucket.put(key(ref), JSON.stringify(record));
    expect(displayedPrompt(await page(fixture, ref))).toBe(record.submitted_prompt);
  });

  it('reconstructs a legacy version from its saved prompt and layout', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    const submitted = submittedPrompt(fixture);
    await legacy(fixture, ref);
    expect(displayedPrompt(await page(fixture, ref))).toBe(submitted);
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
      record.input.prompt = caption;
      delete record.input.boxes;
    });
    await expect(page(fixture, ref)).resolves.toContain(caption);
  });

  it('shows a clear unavailable state for versions with no saved prompt', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    await legacy(fixture, ref, (record) => {
      delete record.input;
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
