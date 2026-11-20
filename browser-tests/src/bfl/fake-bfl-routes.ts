import { Effect, Layer, Ref, Schema } from 'effect';
import { HttpRouter, HttpServerRequest, HttpServerResponse } from 'effect/http';

import { CreditsAnswerSchema, ReadyAnswerSchema, SubmissionAnswerSchema } from '#src/bfl/bfl-answers.ts';
import { cannedImage } from '#src/bfl/canned-image.ts';

/**
 * Origin the Site polls jobs at; the Site's URL guard sends its key only to BFL hosts.
 */
const BFL_API_ORIGIN = 'https://api.bfl.ai';

/**
 * Origin the Site downloads results from; the Site's URL guard accepts only BFL's delivery hosts.
 */
const BFL_DELIVERY_ORIGIN = 'https://delivery.bfl.ai';

/**
 * Credits every key holds at the fake.
 */
const CREDITS = 1000;

/**
 * The query of a status poll: the job it asks about.
 */
const JobQuerySchema = Schema.Struct({ id: Schema.String });

/**
 * Answers a credits read.
 */
const creditsAnswer = HttpServerResponse.schemaJson(CreditsAnswerSchema);

/**
 * Answers an accepted submission.
 */
const submissionAnswer = HttpServerResponse.schemaJson(SubmissionAnswerSchema);

/**
 * Answers a status poll of a finished job.
 */
const readyAnswer = HttpServerResponse.schemaJson(ReadyAnswerSchema);

/**
 * The answer to a request the fake cannot read.
 */
const badRequest = HttpServerResponse.empty({ status: 400 });

/**
 * Accepts every key: the credits read the Site verifies a key with.
 */
const verifyKey = Effect.orDie(creditsAnswer({ credits: CREDITS }));

/**
 * Accepts a submission as the next numbered job, polled at BFL's API host.
 */
const acceptSubmission = Effect.fnUntraced(function* (jobs: Ref.Ref<number>) {
  const number = yield* Ref.updateAndGet(jobs, (count) => {
    return count + 1;
  });

  const id = `fake-job-${number}`;

  return yield* Effect.orDie(submissionAnswer({ id, pollingUrl: `${BFL_API_ORIGIN}/v1/get_result?id=${id}` }));
});

/**
 * Reports the polled job as finished, with its image at BFL's delivery host.
 */
const reportReady = Effect.gen(function* () {
  const { id } = yield* HttpServerRequest.schemaSearchParams(JobQuerySchema);

  return yield* Effect.orDie(readyAnswer({ id, result: { sample: `${BFL_DELIVERY_ORIGIN}/results/${id}.png` }, status: 'Ready' }));
}).pipe(
  Effect.catchTag('SchemaError', () => {
    return Effect.succeed(badRequest);
  }),
);

/**
 * The BFL endpoints the Site calls, answered locally: every key is accepted, every submission succeeds at once and
 * every job delivers the canned image.
 */
export const fakeBflRoutes = Layer.unwrap(
  Effect.gen(function* () {
    const image = yield* cannedImage;
    const jobs = yield* Ref.make(0);

    return Layer.mergeAll(
      HttpRouter.add('GET', '/v1/credits', verifyKey),
      HttpRouter.add('POST', '/v1/flux-3-image', acceptSubmission(jobs)),
      HttpRouter.add('GET', '/v1/get_result', reportReady),
      HttpRouter.add('GET', '/results/:file', HttpServerResponse.uint8Array(image, { contentType: 'image/png' })),
    );
  }),
);
