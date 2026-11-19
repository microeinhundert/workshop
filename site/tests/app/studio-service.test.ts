import { layer } from '@effect/vitest';
import { assertFalse, assertTrue, deepStrictEqual, notDeepStrictEqual, strictEqual } from '@effect/vitest/utils';
import { Effect, Predicate, Schema } from 'effect';

import { completed, prepared } from '#tests/helpers/application-scenarios.ts';
import { ApplicationFixture, applicationLayer } from '#tests/helpers/application.ts';
import { GenerationRefWire } from '@/shared/model/identity';

layer(applicationLayer, { buildPerTest: true })('Composition application use cases', (it) => {
  it.effect('submits a repeated request ID only once', () => {
    return Effect.gen(function* () {
      const fixture = yield* ApplicationFixture;
      const { app, ref } = yield* prepared;
      yield* app.generate(ref);
      yield* app.generate(ref);
      strictEqual(fixture.generator.submit.mock.calls.length, 1);
    });
  });

  it.effect('reports the draft an overview is asked about', () => {
    return Effect.gen(function* () {
      const { app, draft } = yield* prepared;
      strictEqual((yield* app.status({ draft_id: draft.id })).draft_id, draft.id);
    });
  });

  it.effect('names no draft in an overview that is not asked about one', () => {
    return Effect.gen(function* () {
      const { app } = yield* prepared;
      const overview = yield* app.status();
      assertFalse(Predicate.hasProperty(overview, 'draft_id'));
    });
  });

  it.effect('makes a completed result available', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* completed;
      assertTrue((yield* app.result(ref)).result.available);
    });
  });

  it.effect('keeps binary data out of a result descriptor', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* completed;
      assertFalse(Predicate.hasProperty((yield* app.result(ref)).result, 'data'));
    });
  });

  it.effect('creates a separate draft for a follow-up edit', () => {
    return Effect.gen(function* () {
      const { app, draft, ref } = yield* completed;
      notDeepStrictEqual((yield* app.edit(ref, 'Extend the hair to the knees')).id, draft.id);
    });
  });

  it.effect('records the source generation as the edit parent', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* completed;
      const edited = yield* app.edit(ref, 'Extend the hair to the knees');
      const parent = yield* Schema.encodeEffect(GenerationRefWire)(ref);
      deepStrictEqual(edited.parent, parent);
    });
  });

  it.effect('carries the original identity reference into an edit', () => {
    return Effect.gen(function* () {
      const { app, draft, ref } = yield* completed;
      const original = yield* app.read(draft.id);
      strictEqual((yield* app.edit(ref, 'Extend the hair to the knees')).person?.id, original.person?.id);
    });
  });

  it.effect('retains the selected version’s layout when branching a revision', () => {
    return Effect.gen(function* () {
      const { app, draft, ref } = yield* completed;
      const original = yield* app.read(draft.id);
      deepStrictEqual((yield* app.edit(ref, 'Extend the hair')).boxes, original.boxes);
    });
  });

  it.effect('does not submit a new generation when preparing an edit', () => {
    return Effect.gen(function* () {
      const fixture = yield* ApplicationFixture;
      const { app, ref } = yield* completed;
      fixture.generator.submit.mockClear();
      yield* app.edit(ref, 'Extend the hair');
      strictEqual(fixture.generator.submit.mock.calls.length, 0);
    });
  });
});
