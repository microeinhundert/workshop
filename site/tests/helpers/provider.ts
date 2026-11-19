import { Effect, Predicate, String } from 'effect';
import { vi } from 'vite-plus/test';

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
 * Builds the response for one outbound request from its URL.
 */
type Responder = (url: string) => Response;

/**
 * Text of a captured request body; the provider client sends JSON as UTF-8 bytes.
 */
export const bodyText = (body: BodyInit | null | undefined) => {
  if (Predicate.isUint8Array(body)) {
    return new TextDecoder().decode(body);
  }

  return body;
};

/**
 * Fetch stub that answers every call with a fresh response built from the request URL.
 */
export const respondWith = (respond: Responder) => {
  return vi.fn<typeof fetch>((input) => {
    return Effect.runPromise(
      Effect.sync(() => {
        return respond(new Request(input).url);
      }),
    );
  });
};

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
 * Whether a request URL is a BFL status check.
 */
export const isStatusCheck = (url: string) => {
  return String.includes('get_result')(url);
};

/**
 * Whether a request URL is a paid BFL submission.
 */
export const isSubmission = (url: string) => {
  return String.includes('/flux-3-image')(url);
};

/**
 * Provider that reports every job ready and runs an action before delivering the result image, to race the download.
 */
export const readyAfter = <Result, Failure>(action: Effect.Effect<Result, Failure>, bytes: Uint8Array<ArrayBuffer>) => {
  return (input: RequestInfo | URL) => {
    return Effect.runPromise(
      Effect.gen(function* () {
        if (isStatusCheck(new Request(input).url)) {
          return readyStatus();
        }

        yield* action;

        return imageResponse(bytes);
      }),
    );
  };
};
