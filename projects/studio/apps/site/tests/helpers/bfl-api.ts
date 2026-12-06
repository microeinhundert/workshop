import type { Schema } from 'effect';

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
 * BFL endpoint that accepts paid FLUX 3.1 Image submissions.
 */
export const BFL_SUBMIT_URL = 'https://api.bfl.ai/v1/flux-3.1-image';

/**
 * Provider redirect that a paid or credential request must never follow.
 */
export const untrustedRedirect = () => {
  return new Response(null, {
    headers: {
      location: 'https://untrusted.example/steal',
    },
    status: 302,
  });
};

/**
 * Image response as the BFL delivery host serves it.
 */
export const imageResponse = (bytes: Uint8Array<ArrayBuffer>) => {
  return new Response(bytes, {
    headers: {
      'content-length': `${bytes.byteLength}`,
      'content-type': 'image/png',
    },
  });
};

/**
 * BFL status answer for a job that is still running: its full `get_result` answer, which reports the given progress
 * and the result, details and preview as `null`.
 */
export const pendingStatus = (progress: Schema.Json = null) => {
  return Response.json({
    details: null,
    id: 'bfl-test',
    preview: null,
    progress,
    result: null,
    status: 'Pending',
  });
};

/**
 * BFL status answer for a finished job, optionally in another provider state.
 */
export const readyStatus = (status = 'Ready') => {
  return Response.json({
    result: {
      sample: BFL_RESULT_URL,
    },
    status,
  });
};

/**
 * BFL answer to an accepted paid submission.
 */
export const acceptedSubmission = () => {
  return Response.json({
    id: 'bfl-test',
    polling_url: BFL_POLL_URL,
  });
};
