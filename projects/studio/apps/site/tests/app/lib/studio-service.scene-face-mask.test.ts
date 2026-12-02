import { assert, layer } from '@effect/vitest';
import { structuredLogs } from '@microeinhundert/test-kit/features/logs/lib/structured-logs.ts';
import { answerNext, recordedCalls } from '@microeinhundert/test-kit/shared/lib/scripted-operation.ts';
import { Array, Effect, Layer, MutableRef, Option, Record, Schema, Tracer } from 'effect';
import { TestConsole } from 'effect/testing';

import { OperationError } from '#src/shared/model/studio-failures.ts';
import { ApplicationFixture, applicationLayer } from '#tests/helpers/application-fixture.ts';
import { prepared } from '#tests/helpers/application-scenarios.ts';
import { CAPTION, REPLACEMENT_FACE_BOX, REPLACEMENT_ROW } from '#tests/helpers/draft-inputs.ts';
import { storedFormOf } from '#tests/helpers/image-inspection.ts';
import { expectSubmissions } from '#tests/helpers/provider-probes.ts';

/**
 * Bytes the scripted mask answers with in place of a blurred scene.
 */
const BLURRED_SCENE = Uint8Array.of(255, 216, 255, 1, 2, 3);

/**
 * The sentence that tells the model whose face was blurred.
 */
const BLURRED_FACE_LINE = 'The blurred face in <ref_image_0> (image 1) belongs to the person being replaced';

/**
 * Name of the span that records what became of the scene face.
 */
const MASKING_SPAN = 'Generations.maskedSubmission';

/**
 * Whether a structured log line is the line that records what became of the scene face.
 */
const isMaskLine = Schema.is(
  Schema.Struct({
    message: Schema.Literal('scene_face_mask'),
  }),
);

/**
 * A tracer that keeps every span it starts, so a test can read the attributes a use case recorded.
 */
const recordingTracer = () => {
  const spans = MutableRef.make<readonly Tracer.NativeSpan[]>([]);

  const tracer = Tracer.make({
    span: (options) => {
      const span = new Tracer.NativeSpan(options);
      MutableRef.update(spans, Array.append(span));

      return span;
    },
  });

  return {
    spans,
    tracer,
  };
};

/**
 * A ready draft whose layout records the face of the person it replaces.
 */
const withFaceBox = Effect.gen(function* () {
  const setup = yield* prepared;

  yield* setup.app.update({
    boxes: [REPLACEMENT_ROW],
    draftId: setup.draft.id,
    prompt: CAPTION,
  });

  return setup;
});

/**
 * Generates the prepared request and returns the `sceneFaceMask` attribute its masking span recorded.
 */
const generateRecordingOutcome = Effect.fn('generateRecordingOutcome')(function* (setup: Effect.Success<typeof prepared>) {
  const { spans, tracer } = recordingTracer();
  yield* setup.app.generate(setup.ref).pipe(Effect.withTracer(tracer));

  const span = Array.findFirst(MutableRef.get(spans), ({ name }) => {
    return name === MASKING_SPAN;
  });

  return Option.flatMap(span, ({ attributes }) => {
    return Option.fromUndefinedOr(attributes.get('sceneFaceMask'));
  });
});

/**
 * The prompt and the bytes of the given role that the last paid submission sent.
 */
const lastSubmission = Effect.fn('lastSubmission')(function* (role: string) {
  const applicationFixture = yield* ApplicationFixture;
  const [input] = yield* Effect.fromOption(Array.last(recordedCalls(applicationFixture.generator.submit)));
  const image = yield* Effect.fromOption(Record.get(input.images, role));

  return {
    image: yield* image.asset.readBytes,
    prompt: input.prompt,
  };
});

/**
 * The upright JPEG a submission sends for the fixture's stored PNG in the given role.
 */
const sentForm = Effect.fn('sentForm')(function* (setup: Effect.Success<typeof prepared>, role: string) {
  const read = yield* setup.app.read({
    draftId: setup.draft.id,
  });

  const image = yield* Effect.fromOption(Record.get(read.images, role));
  const stored = yield* image.asset.readBytes;

  return yield* storedFormOf(stored);
});

layer(Layer.merge(applicationLayer, structuredLogs), {
  buildPerTest: true,
})('Scene face masking at submission', (it) => {
  it.effect('sends the blurred scene for a layout with a face box', () => {
    return Effect.gen(function* () {
      const applicationFixture = yield* ApplicationFixture;
      const setup = yield* withFaceBox;
      answerNext(applicationFixture.ports.faceMask.blur, () => {
        return Effect.succeed(BLURRED_SCENE);
      });

      const outcome = yield* generateRecordingOutcome(setup);

      const sent = yield* lastSubmission('scene');
      assert.deepStrictEqual(sent.image, BLURRED_SCENE);
      assert.include(sent.prompt, BLURRED_FACE_LINE);
      assert.deepStrictEqual(outcome, Option.some('applied'));
    });
  });

  it.effect('blurs the scene at the face box the layout records', () => {
    return Effect.gen(function* () {
      const applicationFixture = yield* ApplicationFixture;
      const setup = yield* withFaceBox;
      const scene = yield* sentForm(setup, 'scene');

      yield* setup.app.generate(setup.ref);

      assert.deepStrictEqual(recordedCalls(applicationFixture.ports.faceMask.blur), [[scene, REPLACEMENT_FACE_BOX]]);
    });
  });

  it.effect('never blurs the person image', () => {
    return Effect.gen(function* () {
      const applicationFixture = yield* ApplicationFixture;
      const setup = yield* withFaceBox;
      const person = yield* sentForm(setup, 'person');
      answerNext(applicationFixture.ports.faceMask.blur, () => {
        return Effect.succeed(BLURRED_SCENE);
      });

      yield* setup.app.generate(setup.ref);

      const sent = yield* lastSubmission('person');
      assert.lengthOf(recordedCalls(applicationFixture.ports.faceMask.blur), 1);
      assert.deepStrictEqual(sent.image, person);
    });
  });

  it.effect('sends the scene as stored and says nothing of a blur for a layout without a face box', () => {
    return Effect.gen(function* () {
      const applicationFixture = yield* ApplicationFixture;
      const setup = yield* prepared;
      const scene = yield* sentForm(setup, 'scene');

      const outcome = yield* generateRecordingOutcome(setup);

      const sent = yield* lastSubmission('scene');
      assert.deepStrictEqual(sent.image, scene);
      assert.notInclude(sent.prompt, 'blurred face');
      assert.lengthOf(recordedCalls(applicationFixture.ports.faceMask.blur), 0);
      assert.deepStrictEqual(outcome, Option.some('skipped'));
    });
  });

  it.effect('still submits the unblurred scene when the blur fails', () => {
    return Effect.gen(function* () {
      const applicationFixture = yield* ApplicationFixture;
      const setup = yield* withFaceBox;
      const scene = yield* sentForm(setup, 'scene');
      answerNext(applicationFixture.ports.faceMask.blur, () => {
        return Effect.fail(
          OperationError.make({
            message: 'Could not blur the replaced face in the scene',
          }),
        );
      });

      const outcome = yield* generateRecordingOutcome(setup);

      const sent = yield* lastSubmission('scene');
      yield* expectSubmissions(1);
      assert.deepStrictEqual(sent.image, scene);
      assert.notInclude(sent.prompt, 'blurred face');
      assert.deepStrictEqual(outcome, Option.some('failed'));
    });
  });

  it.effect('still submits the unblurred scene when the blur crashes', () => {
    return Effect.gen(function* () {
      const applicationFixture = yield* ApplicationFixture;
      const setup = yield* withFaceBox;
      const scene = yield* sentForm(setup, 'scene');
      answerNext(applicationFixture.ports.faceMask.blur, () => {
        return Effect.die(new Error('codec crashed'));
      });

      const outcome = yield* generateRecordingOutcome(setup);

      const sent = yield* lastSubmission('scene');
      assert.deepStrictEqual(sent.image, scene);
      assert.notInclude(sent.prompt, 'blurred face');
      assert.deepStrictEqual(outcome, Option.some('failed'));
    });
  });

  it.effect('logs what became of the scene face', () => {
    return Effect.gen(function* () {
      const setup = yield* withFaceBox;

      yield* setup.app.generate(setup.ref);

      const lines = yield* TestConsole.logLines;
      const logged = Array.findFirst(lines, isMaskLine);

      assert.deepStrictEqual(
        logged,
        Option.some({
          annotations: {
            outcome: 'applied',
          },
          message: 'scene_face_mask',
        }),
      );
    });
  });
});
