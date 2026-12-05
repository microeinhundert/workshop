import { Effect, Function, Layer, Match, Option, Schema } from 'effect';
import { HttpRouter, HttpServerRequest, HttpServerResponse } from 'effect/http';

import { BflScript } from '#src/features/bfl/lib/bfl-script.ts';
import { CreditsAnswerSchema, RefusalAnswerSchema, StatusAnswerSchema, SubmissionAnswerSchema } from '#src/features/bfl/model/bfl-answers.ts';
import { INVALID_BFL_KEY } from '#src/features/bfl/model/bfl-behaviour.ts';
import { FakeJobIdSchema } from '#src/features/bfl/model/fake-job-id.ts';
import { jobStatus } from '#src/features/bfl/model/job-status.ts';
import { cannedImageResponse } from '#src/features/stand-in/lib/canned-image.ts';

/**
 * Origin the Site polls jobs at; the Site's URL guard sends its key only to BFL hosts.
 */
const BFL_API_ORIGIN = 'https://api.bfl.ai';

/**
 * Credits every accepted key holds at the fake.
 */
const CREDITS = 1000;

/**
 * The query of a status poll: the job it asks about.
 */
const JobQuerySchema = Schema.Struct({
  id: FakeJobIdSchema,
});

/**
 * The header a BFL request carries its key in.
 */
const KeyHeaderSchema = Schema.Struct({
  'x-key': Schema.String,
});

/**
 * Reads the key header of a request.
 */
const keyHeaders = KeyHeaderSchema.pipe(HttpServerRequest.schemaHeaders);

/**
 * Reads the polled job's id from the query of a request.
 */
const jobQuery = HttpServerRequest.schemaSearchParams(JobQuerySchema);

/**
 * Answers a credits read.
 */
const creditsAnswer = HttpServerResponse.schemaJson(CreditsAnswerSchema);

/**
 * Answers a request the fake refuses.
 */
const refusalAnswer = HttpServerResponse.schemaJson(RefusalAnswerSchema);

/**
 * Answers an accepted submission.
 */
const submissionAnswer = HttpServerResponse.schemaJson(SubmissionAnswerSchema);

/**
 * Answers a status poll.
 */
const statusAnswer = HttpServerResponse.schemaJson(StatusAnswerSchema);

/**
 * The answer to a request the fake cannot read.
 */
const badRequest = HttpServerResponse.empty({
  status: 400,
});

/**
 * Refuses a request with an HTTP status and a reason, as BFL does.
 */
const refuse = (status: number, detail: string) => {
  return Effect.orDie(
    refusalAnswer(
      {
        detail,
      },
      {
        status,
      },
    ),
  );
};

/**
 * Runs a handler for a request with an accepted key; the designated invalid key and a missing key are refused.
 */
const withAcceptedKey = Effect.fnUntraced(function* <Requirements>(handler: Effect.Effect<HttpServerResponse.HttpServerResponse, never, Requirements>) {
  const headers = yield* keyHeaders.pipe(Effect.option);

  if (Option.isNone(headers) || headers.value['x-key'] === INVALID_BFL_KEY) {
    return yield* refuse(403, 'Not authenticated - Invalid Authentication');
  }

  return yield* handler;
});

/**
 * The credits read the Site verifies a key with.
 */
const readCredits = creditsAnswer({
  credits: CREDITS,
}).pipe(Effect.orDie, withAcceptedKey);

/**
 * Opens a new job for a submission, polled at BFL's API host.
 */
const openJob = Effect.gen(function* () {
  const bflScript = yield* BflScript;
  const id = yield* bflScript.submit;

  return yield* Effect.orDie(
    submissionAnswer({
      id,
      pollingUrl: `${BFL_API_ORIGIN}/v1/get_result?id=${id}`,
    }),
  );
});

/**
 * Accepts a submission as a new job, polled at BFL's API host, or refuses it when the script says the account has no
 * credits.
 */
const acceptSubmission = withAcceptedKey(
  Effect.gen(function* () {
    const bflScript = yield* BflScript;
    const behaviour = yield* bflScript.current;

    return yield* Match.value(behaviour).pipe(
      Match.when('insufficient-credits', () => {
        return refuse(402, 'Insufficient credits');
      }),
      Match.whenOr('failed', 'invalid-key', 'moderated', 'pending', 'success', Function.constant(openJob)),
      Match.exhaustive,
    );
  }),
);

/**
 * Reports the status the script gives the polled job.
 */
const reportStatus = Effect.gen(function* () {
  const bflScript = yield* BflScript;
  const { id } = yield* jobQuery;
  const behaviour = yield* bflScript.behaviourOf(id);

  return yield* Effect.orDie(statusAnswer(jobStatus(id, behaviour)));
}).pipe(
  Effect.catchTag('SchemaError', () => {
    return Effect.succeed(badRequest);
  }),
);

/**
 * The BFL endpoints the Site calls, answered locally as the script says: every key but the designated invalid one is
 * accepted, a job follows the behaviour it was submitted under, and every result is the canned image.
 */
export const fakeBflRoutes = Layer.unwrap(
  Effect.map(cannedImageResponse, (image) => {
    return Layer.mergeAll(HttpRouter.add('GET', '/v1/credits', readCredits), HttpRouter.add('POST', '/v1/flux-3.1-image', acceptSubmission), HttpRouter.add('GET', '/v1/get_result', reportStatus), HttpRouter.add('GET', '/results/:file', image));
  }),
);
