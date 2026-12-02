import { LookupTable } from '@microeinhundert/effect-kit';
import { createRequests, scriptedFetch } from '@microeinhundert/test-kit/features/http/lib/fetch-stub.ts';
import { png } from '@microeinhundert/test-kit/features/images/lib/png-images.ts';
import { Array, Effect, MutableRef, Option, type Schema, Tuple } from 'effect';

import { acceptedSubmission, BFL_CREDITS_URL, BFL_POLL_URL, BFL_RESULT_URL, BFL_SUBMIT_URL, imageResponse, pendingStatus, readyStatus } from '#tests/helpers/bfl-api.ts';
import { createSubmissions } from '#tests/helpers/bfl-submissions.ts';
import { imageFile } from '#tests/helpers/draft-inputs.ts';

/**
 * BFL key the fixture connects with; the stubbed provider accepts it.
 */
export const TEST_KEY = 'bfl-test-private-key';

/**
 * File roles the fixture serves chat attachments for.
 */
const ATTACHMENT_ROLES = Tuple.make('accessory', 'outfit', 'person', 'scene');

/**
 * Provider state a test steers: whether the job is ready, the progress it reports while it is not, and the image it
 * delivers.
 * Readiness changes during a test, so it lives in a `MutableRef` that the test sets.
 */
export interface ProviderState {
  readonly pendingProgress: MutableRef.MutableRef<Schema.Json>;
  readonly ready: MutableRef.MutableRef<boolean>;
  readonly result: Uint8Array<ArrayBuffer>;
}

/**
 * Chat attachment bytes by fixture file role.
 */
type AttachmentImages = { readonly [Key in (typeof ATTACHMENT_ROLES)[number]]: Uint8Array<ArrayBuffer> };

/**
 * Chat attachment bytes served for each fixture file role.
 */
const attachmentImages = (): AttachmentImages => {
  return {
    accessory: png({
      color: 192,
    }),
    outfit: png({
      color: 64,
    }),
    person: png({
      color: 144,
      height: 512,
    }),
    scene: png(),
  };
};

/**
 * Fixture file role whose chat attachment URL was requested, if any.
 */
const attachmentRole = (url: string) => {
  return Array.findFirst(ATTACHMENT_ROLES, (role) => {
    return imageFile(role).download_url === url;
  });
};

/**
 * The job status BFL reports for the fixture's job: pending until the test marks it ready.
 */
const jobStatus = (state: ProviderState) => {
  if (!MutableRef.get(state.ready)) {
    return state.pendingProgress.pipe(MutableRef.get, pendingStatus);
  }

  return readyStatus();
};

/**
 * The BFL endpoints the fixture answers, each with the response it builds from the provider state.
 */
const providerResponders = (state: ProviderState) => {
  return LookupTable.make({
    [BFL_CREDITS_URL]: () => {
      return Response.json({
        credits: 100,
      });
    },
    [BFL_POLL_URL]: () => {
      return jobStatus(state);
    },
    [BFL_RESULT_URL]: () => {
      return imageResponse(state.result);
    },
    [BFL_SUBMIT_URL]: acceptedSubmission,
  });
};

/**
 * Answers BFL traffic from the provider state; any other request is a test defect.
 */
const providerResponse = (state: ProviderState, url: string): Effect.Effect<Response> => {
  const responder = providerResponders(state).lookup(url);

  return Option.match(responder, {
    onNone: () => {
      return Effect.die(`Unexpected test network request: ${url}`);
    },
    onSome: Effect.sync,
  });
};

/**
 * Answers one outbound request: a chat attachment by file URL, everything else as the BFL provider.
 */
const serve = (state: ProviderState, served: MutableRef.MutableRef<AttachmentImages>, url: string) => {
  const role = attachmentRole(url);

  if (Option.isNone(role)) {
    return providerResponse(state, url);
  }

  return Effect.succeed(new Response(MutableRef.get(served)[role.value]));
};

/**
 * The `fetch` implementation of the stub: the network as chat attachments plus the BFL provider.
 */
const createServe = (state: ProviderState, served: MutableRef.MutableRef<AttachmentImages>) => {
  return (input: RequestInfo | URL) => {
    return Effect.runPromise(serve(state, served, new Request(input).url));
  };
};

/**
 * Replaces the chat attachment served for one file role from now on; `images` keeps the initial bytes.
 */
const createReplaceImage = (served: MutableRef.MutableRef<AttachmentImages>) => {
  return (role: keyof AttachmentImages, bytes: Uint8Array) => {
    MutableRef.update(served, (images) => {
      return {
        ...images,
        [role]: bytes,
      };
    });
  };
};

/**
 * A `fetch` stub that serves chat attachments and a BFL provider that delivers the given result once ready.
 */
export const stubProvider = (result: Uint8Array<ArrayBuffer>) => {
  const images = attachmentImages();
  const served = MutableRef.make(images);

  const state: ProviderState = {
    pendingProgress: MutableRef.make<Schema.Json>(null),
    ready: MutableRef.make(false),
    result,
  };

  const fetch = scriptedFetch(createServe(state, served));
  const requests = createRequests(fetch);

  return {
    fetch,
    images,
    replaceImage: createReplaceImage(served),
    requests,
    state,
    submissions: createSubmissions(requests),
  };
};
