import { assert, describe, it } from '@effect/vitest';
import { forgetCalls, recordedCalls } from '@microeinhundert/test-kit/shared/lib/scripted-operation.ts';
import { Effect, Predicate, Struct } from 'effect';

import { fluxBoundingBoxes } from '#src/features/drafts/model/flux-bounding-boxes.ts';
import { decodeRef, generationPath, type WireRef } from '#tests/helpers/addresses.ts';
import { submission } from '#tests/helpers/bfl-submissions.ts';
import { responseText } from '#tests/helpers/response-bodies.ts';
import { reviseGeneration, storedGeneration } from '#tests/helpers/stored-records.ts';
import { type Studio, studio } from '#tests/helpers/studio-fixture.ts';

/**
 * A prompt that is markup a browser would run if a page wrote it unescaped.
 */
const MARKUP_PROMPT = '<script>window.injected = true</script><img src=x onerror=alert(1)>';

/**
 * Result page HTML of a generation.
 */
const page = Effect.fn('page')(function* (fixture: Studio, ref: WireRef) {
  const response = yield* fixture.get(generationPath('results', ref));

  return yield* responseText(response);
});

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
 * The layout rows the result details of a generation answer with, as the bounding boxes a request sends them.
 */
const resultBoxes = Effect.fn('resultBoxes')(function* (fixture: Studio, ref: WireRef) {
  const address = yield* decodeRef(ref);
  const client = yield* fixture.rpc();
  const info = yield* client.ResultInfo(address);

  return fluxBoundingBoxes(info.layout);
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

  it.effect('answers the submitted prompt in the result details', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.completed;

      const prompt = yield* resultPrompt(fixture, ref);

      const sent = yield* submission(fixture, 'first');
      assert.strictEqual(prompt.text, sent.prompt);
    });
  });

  it.effect('answers the layout the request sent as bounding boxes in the result details', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.completed;

      const boxes = yield* resultBoxes(fixture, ref);

      const sent = yield* submission(fixture, 'first');
      assert.deepStrictEqual(boxes, sent.bounding_boxes);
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

      const prompt = yield* resultPrompt(fixture, ref);
      const boxes = yield* resultBoxes(fixture, ref);

      const sent = yield* submission(fixture, 'first');
      assert.deepStrictEqual([prompt.text, boxes], [sent.prompt, sent.bounding_boxes]);
    });
  });

  it.effect.each([
    {
      behavior: 'answers a prompt of markup as the text it is',
      prompt: MARKUP_PROMPT,
    },
    {
      behavior: 'answers a prompt that resembles template placeholders unchanged',
      prompt: 'Literal __SIZE__ and $& and __PROMPT_TEXT__ should remain readable.',
    },
  ])('$behavior', ({ prompt }) => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.completed;
      yield* storePrompt(fixture, ref, prompt);

      const answered = yield* resultPrompt(fixture, ref);

      assert.strictEqual(answered.text, prompt);
    });
  });

  it.effect('writes no prompt markup into the result page', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.completed;
      yield* storePrompt(fixture, ref, MARKUP_PROMPT);

      const html = yield* page(fixture, ref);

      assert.notInclude(html, MARKUP_PROMPT);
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
