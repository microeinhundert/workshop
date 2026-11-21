import { assert, describe, it } from '@effect/vitest';
import { forgetCalls, recordedCalls } from '@studio/test-kit/scripted-operation.ts';
import { Array, Effect, Option, Predicate, String, Struct } from 'effect';

import { generationPath, type WireRef } from '#tests/helpers/addresses.ts';
import { submission } from '#tests/helpers/bfl-submissions.ts';
import { reviseJson, storedJson } from '#tests/helpers/bucket.ts';
import { responseText } from '#tests/helpers/response-bodies.ts';
import { jobRecord } from '#tests/helpers/storage-keys.ts';
import { type Studio, studio } from '#tests/helpers/studio-fixture.ts';

import promptStyles from '#src/shared/ui/prompt-card/prompt-card.module.css';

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

  const content = yield* Effect.fromOption(Option.flatMap(match, Array.get(1)));

  return unescapeHtml(content);
});

/**
 * Removes the submitted prompt and saved input from a stored generation.
 */
const withoutSavedPrompt = (fixture: Studio, ref: WireRef) => {
  return reviseJson(fixture.bucket, jobRecord(ref), (record) => {
    return Struct.omit(record, ['submittedPrompt', 'input']);
  });
};

/**
 * Stores a literal prompt on a generation.
 */
const storePrompt = (fixture: Studio, ref: WireRef, prompt: string) => {
  return reviseJson(fixture.bucket, jobRecord(ref), (record) => {
    return {
      ...record,
      submittedPrompt: prompt,
    };
  });
};

describe('Version generation prompts', () => {
  it.effect('stores exactly the prompt sent in the BFL request', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.submitted;

      const sent = yield* submission(fixture, 'first');
      const stored = yield* storedJson(fixture.bucket, jobRecord(ref));
      assert.strictEqual(stored.submittedPrompt, sent.prompt);
    });
  });

  it.effect('shows the complete submitted prompt in the version detail view', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.completed;

      const displayed = yield* displayedPrompt(fixture, ref);

      const sent = yield* submission(fixture, 'first');
      assert.strictEqual(displayed, sent.prompt);
    });
  });

  it.effect('labels an exact saved prompt as submitted text', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.completed;

      const html = yield* page(fixture, ref);

      assert.match(html, /The exact prompt submitted for this version/u);
    });
  });

  it.effect('shows the submitted prompt of a version after its draft is edited', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.completed;
      yield* fixture.tool('compose_update', {
        draftId: ref.draftId,
        prompt: 'An entirely different caption for a future generation in this same draft.',
      });

      const displayed = yield* displayedPrompt(fixture, ref);

      const sent = yield* submission(fixture, 'first');
      assert.strictEqual(displayed, sent.prompt);
    });
  });

  it.effect.each([
    {
      behavior: 'renders prompt markup as literal text',
      prompt: '<script>window.injected = true</script><img src=x onerror=alert(1)>',
    },
    {
      behavior: 'preserves prompt strings that resemble template placeholders',
      prompt: 'Literal __SIZE__ and $& and __PROMPT_TEXT__ should remain readable.',
    },
  ])('$behavior', ({ prompt }) => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.completed;
      const before = yield* displayedPrompt(fixture, ref);
      assert.notStrictEqual(before, prompt);
      yield* storePrompt(fixture, ref, prompt);

      const after = yield* displayedPrompt(fixture, ref);

      assert.strictEqual(after, prompt);
    });
  });

  it.effect('shows a clear unavailable state for versions with no saved prompt', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.completed;
      yield* withoutSavedPrompt(fixture, ref);

      const html = yield* page(fixture, ref);

      assert.match(html, /does not include a saved generation prompt/u);
    });
  });

  it.effect('keeps the exact prompt out of submission tool responses', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.prepared;

      const result = yield* fixture.call('compose_generate', ref);

      assert.isFalse(Predicate.hasProperty(result.structuredContent, 'submittedPrompt'));
    });
  });

  it.effect('does not poll or generate while displaying the prompt', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.completed;
      forgetCalls(fixture.fetch);

      yield* page(fixture, ref);

      assert.lengthOf(recordedCalls(fixture.fetch), 0);
    });
  });
});
