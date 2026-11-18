import { Array, MutableRef, Option } from 'effect';
import { Base64 } from 'effect/encoding';
import { vi } from 'vite-plus/test';

import { imageFile, png } from './images.ts';
import { createRequests, createSubmissions } from './outbound-calls.ts';
import { acceptedSubmission, BFL_CREDITS_URL, BFL_POLL_URL, BFL_RESULT_URL, BFL_SUBMIT_URL, imageResponse, pendingStatus, readyStatus } from './provider.ts';

/**
 * Provider state a test steers: whether the job is ready, and the image it delivers.
 * Readiness changes during a test, so it lives in a `MutableRef` that the test sets.
 */
export interface ProviderState {
  readonly ready: MutableRef.MutableRef<boolean>;
  readonly result: Uint8Array<ArrayBuffer>;
}

/**
 * File roles the fixture serves chat attachments for.
 */
const ATTACHMENT_ROLES = ['accessory', 'outfit', 'person', 'scene'] as const;

/**
 * Chat attachment bytes served for each fixture file role.
 */
const attachmentImages = () => {
  return {
    accessory: png({ color: 192 }),
    outfit: png({ color: 64 }),
    person: png({ color: 144, height: 512 }),
    scene: png(),
  };
};

/**
 * Chat attachment bytes by fixture file role.
 */
type AttachmentImages = ReturnType<typeof attachmentImages>;

/**
 * Fixture file role whose chat attachment URL was requested, if any.
 */
const attachmentRole = (url: string) => {
  return Array.findFirst(ATTACHMENT_ROLES, (role) => {
    return imageFile(role).download_url === url;
  });
};

/**
 * Answers BFL traffic from the provider state.
 */
const providerResponse = (state: ProviderState, url: string): Response => {
  switch (url) {
    case BFL_CREDITS_URL: {
      return Response.json({ credits: 100 });
    }

    case BFL_POLL_URL: {
      if (!MutableRef.get(state.ready)) {
        return pendingStatus();
      }

      return readyStatus();
    }

    case BFL_RESULT_URL: {
      return imageResponse(state.result);
    }

    case BFL_SUBMIT_URL: {
      return acceptedSubmission();
    }

    default: {
      throw new Error(`Unexpected test network request: ${url}`);
    }
  }
};

/**
 * Serves chat attachments by file URL and answers everything else as the BFL provider.
 */
const createServe = (state: ProviderState, served: MutableRef.MutableRef<AttachmentImages>) => {
  return async (input: RequestInfo | URL) => {
    const { url } = new Request(input);
    const role = attachmentRole(url);

    if (Option.isNone(role)) {
      return await Promise.resolve(providerResponse(state, url));
    }

    return new Response(MutableRef.get(served)[role.value]);
  };
};

/**
 * Encodes a fixture attachment as Base64, as BFL submissions and draft reads carry it.
 */
const createEncodedImage = (images: AttachmentImages) => {
  return (role: keyof AttachmentImages) => {
    return Base64.encode(images[role]);
  };
};

/**
 * Replaces the chat attachment served for one file role from now on; `images` keeps the initial bytes.
 */
const createReplaceImage = (served: MutableRef.MutableRef<AttachmentImages>) => {
  return (role: keyof AttachmentImages, bytes: Uint8Array) => {
    MutableRef.update(served, (images) => {
      return { ...images, [role]: bytes };
    });
  };
};

/**
 * Replaces the network with chat attachments and a BFL provider that delivers the given result once ready.
 */
export const stubProvider = (result: Uint8Array<ArrayBuffer>) => {
  const images = attachmentImages();
  const served = MutableRef.make(images);
  const state: ProviderState = { ready: MutableRef.make(false), result };
  const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation(createServe(state, served));
  const requests = createRequests(fetch);

  return { encodedImage: createEncodedImage(images), fetch, images, replaceImage: createReplaceImage(served), requests, state, submissions: createSubmissions(requests) };
};
