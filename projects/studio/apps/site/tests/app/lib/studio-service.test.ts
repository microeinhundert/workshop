import { assert, layer } from '@effect/vitest';
import { assertSome } from '@effect/vitest/utils';
import { forgetCalls } from '@microeinhundert/test-kit/shared/lib/scripted-operation.ts';
import { Effect, Predicate } from 'effect';

import { ApplicationFixture, applicationLayer } from '#tests/helpers/application-fixture.ts';
import { completed, prepared } from '#tests/helpers/application-scenarios.ts';
import { expectSubmissions } from '#tests/helpers/provider-probes.ts';

/**
 * The instruction of a follow-up edit.
 */
const EDIT_INSTRUCTION = 'Extend the hair to the knees';

layer(applicationLayer, {
  buildPerTest: true,
})('Composition application use cases', (it) => {
  it.effect('submits a repeated request ID only once', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* prepared;

      yield* app.generate(ref);
      yield* app.generate(ref);

      yield* expectSubmissions(1);
    });
  });

  it.effect('reports the draft an overview is asked about', () => {
    return Effect.gen(function* () {
      const { app, draft } = yield* prepared;

      const overview = yield* app.status({
        draftId: draft.id,
      });

      assert.strictEqual(overview.draftId, draft.id);
    });
  });

  it.effect('names no draft in an overview that is not asked about one', () => {
    return Effect.gen(function* () {
      const { app } = yield* prepared;

      const overview = yield* app.status();

      assert.isFalse(Predicate.hasProperty(overview, 'draftId'));
    });
  });

  it.effect('makes a completed result available', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* completed;

      const { result } = yield* app.result(ref);

      assert.isTrue(result.available);
    });
  });

  it.effect('keeps binary data out of a result descriptor', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* completed;

      const { result } = yield* app.result(ref);

      assert.isFalse(Predicate.hasProperty(result, 'data'));
    });
  });

  it.effect('creates a separate draft for a follow-up edit', () => {
    return Effect.gen(function* () {
      const { app, draft, ref } = yield* completed;

      const edited = yield* app.edit({
        ...ref,
        instruction: EDIT_INSTRUCTION,
      });

      assert.notStrictEqual(edited.id, draft.id);
    });
  });

  it.effect('records the source generation as the edit parent', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* completed;

      const edited = yield* app.edit({
        ...ref,
        instruction: EDIT_INSTRUCTION,
      });

      assertSome(edited.parent, ref);
    });
  });

  it.effect('carries the original identity reference into an edit', () => {
    return Effect.gen(function* () {
      const { app, draft, ref } = yield* completed;

      const original = yield* app.read({
        draftId: draft.id,
      });

      const edited = yield* app.edit({
        ...ref,
        instruction: EDIT_INSTRUCTION,
      });

      assert.strictEqual(edited.person?.id, original.person?.id);
    });
  });

  it.effect('retains the selected version’s layout when branching a revision', () => {
    return Effect.gen(function* () {
      const { app, draft, ref } = yield* completed;

      const original = yield* app.read({
        draftId: draft.id,
      });

      const edited = yield* app.edit({
        ...ref,
        instruction: EDIT_INSTRUCTION,
      });

      assert.deepStrictEqual(edited.boxes, original.boxes);
    });
  });

  it.effect('does not submit a new generation when preparing an edit', () => {
    return Effect.gen(function* () {
      const applicationFixture = yield* ApplicationFixture;
      const { app, ref } = yield* completed;
      forgetCalls(applicationFixture.generator.submit);

      yield* app.edit({
        ...ref,
        instruction: EDIT_INSTRUCTION,
      });

      yield* expectSubmissions(0);
    });
  });
});
