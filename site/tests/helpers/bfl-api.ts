import { Array, Effect, Schema } from 'effect';

import { BflSubmissionBodySchema } from '@/features/generations/api/bfl-requests';

import { bodyText, type RequestsMatching } from './fetch-stub.ts';

/**
 * BFL account endpoint that verifies a key.
 */
export const BFL_CREDITS_URL = 'https://api.bfl.ai/v1/credits';

/**
 * BFL status endpoint of the fixture's submitted job.
 */
export const BFL_POLL_URL = 'https://api.bfl.ai/v1/get_result?id=bfl-test';

/**
 * Signed delivery URL of the fixture's result image.
 */
export const BFL_RESULT_URL = 'https://delivery.bfl.ai/test.png';

/**
 * BFL endpoint that accepts paid FLUX 3 Image submissions.
 */
export const BFL_SUBMIT_URL = 'https://api.bfl.ai/v1/flux-3-image';

/**
 * Provider redirect that a paid or credential request must never follow.
 */
export const untrustedRedirect = () => {
  return new Response(null, { headers: { location: 'https://untrusted.example/steal' }, status: 302 });
};

/**
 * Image response as the BFL delivery host serves it.
 */
export const imageResponse = (bytes: Uint8Array<ArrayBuffer>) => {
  return new Response(bytes, { headers: { 'content-type': 'image/png' } });
};

/**
 * BFL status answer for a job that is still running.
 */
export const pendingStatus = () => {
  return Response.json({ status: 'Pending' });
};

/**
 * BFL status answer for a finished job, optionally in another provider state.
 */
export const readyStatus = (status = 'Ready') => {
  return Response.json({ result: { sample: BFL_RESULT_URL }, status });
};

/**
 * BFL answer to an accepted paid submission.
 */
export const acceptedSubmission = () => {
  return Response.json({ id: 'bfl-test', polling_url: BFL_POLL_URL });
};

/**
 * Decodes the JSON body of a paid BFL submission through the provider adapter's wire schema.
 */
const decodeSubmission = Schema.decodeUnknownEffect(Schema.fromJsonString(BflSubmissionBodySchema));

/**
 * Decodes the bodies of every paid BFL submission so far, oldest first.
 */
export const createSubmissions = (requests: RequestsMatching) => {
  return Effect.suspend(() => {
    return Effect.forEach(
      requests(BFL_SUBMIT_URL),
      (captured) => {
        return decodeSubmission(bodyText(captured.init?.body));
      },
      { concurrency: 1 },
    );
  });
};

/**
 * The parsed body of the first or the most recent paid BFL submission; the fixture dies loudly when nothing was
 * submitted.
 */
export const submission = Effect.fn('submission')(function* (fixture: { readonly submissions: ReturnType<typeof createSubmissions> }, position: 'first' | 'last') {
  const submissions = yield* fixture.submissions;
  const selected = position === 'first' ? Array.head(submissions) : Array.last(submissions);

  return yield* Effect.orDie(Effect.fromOption(selected));
});
