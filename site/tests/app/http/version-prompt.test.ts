import { describe, it } from '@effect/vitest';
import { Array, Effect, Option, Predicate, String, Struct } from 'effect';
import { expect } from 'vite-plus/test';

import { generationPath, type WireRef } from '#tests/helpers/addresses.ts';
import { submission } from '#tests/helpers/bfl-submissions.ts';
import { reviseJson, storedJson } from '#tests/helpers/bucket.ts';
import { responseText } from '#tests/helpers/response-bodies.ts';
import { jobRecord } from '#tests/helpers/storage-keys.ts';
import { type Studio, studio } from '#tests/helpers/studio-fixture.ts';

import promptStyles from '@/features/results/ui/result-prompt.module.css';

/**
 * HTML entities the detail page escapes, paired with their characters; `&amp;` comes last, so unescaping one entity
 * never forms another.
 */
const HTML_ENTITIES: readonly (readonly [string, string])[] = [
  ['&#39;', "'"],
  ['&gt;', '>'],
  ['&lt;', '<'],
  ['&quot;', '"'],
  ['&amp;', '&'],
];

/**
 * Detail page HTML of a generation.
 */
const page = Effect.fn('page')(function* (fixture: Studio, ref: WireRef) {
  const response = yield* fixture.get(generationPath('results', ref));

  return yield* responseText(response);
});

/**
 * Replaces every escaped entity in detail page text with its character.
 */
const unescapeHtml = (text: string) => {
  return Array.reduce(HTML_ENTITIES, text, (unescaped, [entity, character]) => {
    return String.replaceAll(entity, character)(unescaped);
  });
};

/**
 * Prompt text the detail page displays, unescaped.
 */
const displayedPrompt = Effect.fn('displayedPrompt')(function* (fixture: Studio, ref: WireRef) {
  const html = yield* page(fixture, ref);

  const match = Option.fromNullishOr(new RegExp(`<pre class="${promptStyles.text}">([\\s\\S]*?)</pre>`, 'u').exec(html));

  const content = Option.getOrThrowWith(Option.flatMap(match, Array.get(1)), () => {
    return new Error('The page does not display a prompt');
  });

  return unescapeHtml(content);
});

/**
 * Removes the submitted prompt and saved input from a stored generation.
 */
const withoutSavedPrompt = (fixture: Studio, ref: WireRef) => {
  return reviseJson(fixture.bucket, jobRecord(ref), (record) => {
    return Struct.omit(record, ['submitted_prompt', 'input']);
  });
};

/**
 * Stores a literal prompt on a generation.
 */
const storePrompt = (fixture: Studio, ref: WireRef, prompt: string) => {
  return reviseJson(fixture.bucket, jobRecord(ref), (record) => {
    return { ...record, submitted_prompt: prompt };
  });
};

describe('Version generation prompts', () => {
  it.effect('stores exactly the prompt sent in the BFL request', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.submitted;
      const sent = (yield* submission(fixture, 'first')).prompt;
      expect((yield* storedJson(fixture.bucket, jobRecord(ref))).submitted_prompt).toBe(sent);
    });
  });

  it.effect('shows the complete submitted prompt in the version detail view', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.completed;
      const displayed = yield* displayedPrompt(fixture, ref);
      const sent = (yield* submission(fixture, 'first')).prompt;
      expect(displayed).toBe(sent);
    });
  });

  it.effect('labels an exact saved prompt as submitted text', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.completed;
      const html = yield* page(fixture, ref);
      expect(html).toMatch(/The exact prompt submitted for this version/u);
    });
  });

  it.effect('shows the submitted prompt of a version after its draft is edited', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.completed;
      yield* fixture.tool('compose_update', { draft_id: ref.draft_id, prompt: 'An entirely different caption for a future generation in this same draft.' });
      const displayed = yield* displayedPrompt(fixture, ref);
      const sent = (yield* submission(fixture, 'first')).prompt;
      expect(displayed).toBe(sent);
    });
  });

  it.effect.each<readonly [string, string]>([
    ['renders prompt markup as literal text', '<script>window.injected = true</script><img src=x onerror=alert(1)>'],
    ['preserves prompt strings that resemble template placeholders', 'Literal __SIZE__ and $& and __PROMPT_TEXT__ should remain readable.'],
  ])('%s', ([, prompt]) => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.completed;
      const before = yield* displayedPrompt(fixture, ref);
      expect(before).not.toBe(prompt);
      yield* storePrompt(fixture, ref, prompt);
      const after = yield* displayedPrompt(fixture, ref);
      expect(after).toBe(prompt);
    });
  });

  it.effect('shows a clear unavailable state for versions with no saved prompt', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.completed;
      yield* withoutSavedPrompt(fixture, ref);
      const html = yield* page(fixture, ref);
      expect(html).toMatch(/does not include a saved generation prompt/u);
    });
  });

  it.effect('keeps the exact prompt out of submission tool responses', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.prepared;
      const result = yield* fixture.call('compose_generate', ref);
      expect(Predicate.hasProperty(result.structuredContent, 'submitted_prompt')).toBe(false);
    });
  });

  it.effect('does not poll or generate while displaying the prompt', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.completed;
      fixture.fetch.mockClear();
      yield* page(fixture, ref);
      expect(fixture.fetch).not.toHaveBeenCalled();
    });
  });
});
