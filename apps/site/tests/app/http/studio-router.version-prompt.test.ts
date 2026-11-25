import { assert, describe, it } from '@effect/vitest';
import { forgetCalls, recordedCalls } from '@studio/test-kit/scripted-operation.ts';
import { Array, Effect, Option, Predicate, Result, String, Struct } from 'effect';

import { encodeFluxPromptLayout } from '#src/features/drafts/model/flux-prompt-layout.ts';
import { decodeRef, generationPath, type WireRef } from '#tests/helpers/addresses.ts';
import { submission } from '#tests/helpers/bfl-submissions.ts';
import { responseText } from '#tests/helpers/response-bodies.ts';
import { reviseGeneration, storedGeneration } from '#tests/helpers/stored-records.ts';
import { type Studio, studio } from '#tests/helpers/studio-fixture.ts';

import slideStyles from '#src/features/results/ui/viewer-slide/viewer-slide.module.css';

/**
 * HTML entities the result page escapes, paired with their characters; `&amp;` comes last, so unescaping one entity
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
 * Result page HTML of a generation.
 */
const page = Effect.fn('page')(function* (fixture: Studio, ref: WireRef) {
  const response = yield* fixture.get(generationPath('results', ref));

  return yield* responseText(response);
});

/**
 * Replaces every escaped entity in result page text with its character.
 */
const unescapeHtml = (text: string) => {
  return Array.reduce(HTML_ENTITIES, text, (unescaped, [entity, character]) => {
    return String.replaceAll(entity, character)(unescaped);
  });
};

/**
 * The prompt the result details of a generation answer with.
 */
const resultPrompt = Effect.fn('resultPrompt')(function* (fixture: Studio, ref: WireRef) {
  const address = yield* decodeRef(ref);
  const client = yield* fixture.rpc();
  const info = yield* client.ResultInfo(address);

  return info.prompt;
});

/**
 * The prompt the result details of a generation answer with, put back together with the layout rows they answer
 * apart, as the line it ends with.
 */
const reassembledPrompt = Effect.fn('reassembledPrompt')(function* (fixture: Studio, ref: WireRef) {
  const address = yield* decodeRef(ref);
  const client = yield* fixture.rpc();
  const info = yield* client.ResultInfo(address);

  return Result.map(encodeFluxPromptLayout(info.layout), (layoutLine) => {
    return `${info.prompt.text}\n${layoutLine}`;
  });
});

/**
 * Caption the result page's slide title displays, unescaped.
 */
const displayedCaption = Effect.fn('displayedCaption')(function* (fixture: Studio, ref: WireRef) {
  const html = yield* page(fixture, ref);

  const match = Option.fromNullishOr(new RegExp(`<header class="${slideStyles.title}"><strong>([\\s\\S]*?)</strong>`, 'u').exec(html));

  const content = yield* Effect.fromOption(Option.flatMap(match, Array.get(1)));

  return unescapeHtml(content);
});

/**
 * Removes the submitted prompt and saved input from a stored generation.
 */
const withoutSavedPrompt = (fixture: Studio, ref: WireRef) => {
  return reviseGeneration(fixture, ref, (record) => {
    return Struct.omit(record, ['submittedPrompt', 'input']);
  });
};

/**
 * Stores a literal prompt on a generation.
 */
const storePrompt = (fixture: Studio, ref: WireRef, prompt: string) => {
  return reviseGeneration(fixture, ref, (record) => {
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
      const stored = yield* storedGeneration(fixture, ref);
      assert.strictEqual(stored.submittedPrompt, sent.prompt);
    });
  });

  it.effect('answers the submitted prompt in the result details, with its layout line as rows of their own', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.completed;

      const prompt = yield* reassembledPrompt(fixture, ref);

      const sent = yield* submission(fixture, 'first');
      assert.deepStrictEqual(prompt, Result.succeed(sent.prompt));
    });
  });

  it.effect('marks an exact saved prompt as submitted text', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.completed;

      const prompt = yield* resultPrompt(fixture, ref);

      assert.strictEqual(prompt.source, 'submitted');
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

      const prompt = yield* reassembledPrompt(fixture, ref);

      const sent = yield* submission(fixture, 'first');
      assert.deepStrictEqual(prompt, Result.succeed(sent.prompt));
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
      yield* storePrompt(fixture, ref, prompt);

      const caption = yield* displayedCaption(fixture, ref);

      assert.strictEqual(caption, prompt);
    });
  });

  it.effect('answers an unavailable prompt for versions with no saved prompt', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.completed;
      yield* withoutSavedPrompt(fixture, ref);

      const prompt = yield* resultPrompt(fixture, ref);

      assert.deepStrictEqual(prompt, {
        source: 'unavailable',
        text: '',
      });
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
