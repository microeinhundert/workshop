import { ByteSize, DateTime, Option } from 'effect';

import type { GroupStateSchema } from '#src/features/generations/model/group-views.ts';
import type { ResultInfoSchema } from '#src/features/results/model/result-views.ts';
import { type GenerationRef, RequestIdSchema } from '#src/shared/model/identifiers.ts';

/**
 * Status counts of a group whose single member is ready.
 */
const ONE_READY: (typeof GroupStateSchema.Type)['counts'] = {
  active: 0,
  deleted: 0,
  failed: 0,
  ready: 1,
  unknown: 0,
};

/**
 * The ready member of the finished group at the address.
 */
const readyMember = (address: GenerationRef): (typeof GroupStateSchema.Type)['items'][number] => {
  return {
    downloadUrl: `/download/${address.draftId}/member`,
    draftId: address.draftId,
    error: Option.none(),
    index: 1,
    requestId: RequestIdSchema.make('member'),
    status: 'Ready',
  };
};

/**
 * A finished group of one ready image at the address, as the server saved it.
 */
export const finishedGroup = (address: GenerationRef): typeof GroupStateSchema.Type => {
  return {
    ...address,
    count: 1,
    counts: ONE_READY,
    coverRequestId: Option.some(RequestIdSchema.make('member')),
    created: DateTime.makeUnsafe('2026-11-18'),
    input: {
      prompt: 'A saved composition',
    },
    items: [readyMember(address)],
    kind: 'group',
    polling: {
      continuePolling: false,
    },
    promptDetails: {
      source: 'submitted',
      text: 'A saved composition',
    },
    resolution: '2k',
    status: 'Ready',
    viewUrl: `/results/${address.draftId}/${address.requestId}`,
  };
};

/**
 * The details of a finished PNG generation at the address, with the URLs the server presents for it.
 */
export const finishedResult = (address: GenerationRef): typeof ResultInfoSchema.Type => {
  return {
    ...address,
    created: DateTime.makeUnsafe('2026-11-18T20:00:00Z'),
    downloadUrl: `https://studio.example/download/${address.draftId}/${address.requestId}`,
    height: 1024,
    layout: [],
    lineage: [],
    mime: 'image/png',
    previewUrl: `https://studio.example/image/${address.draftId}/${address.requestId}?view=detail&width=960&version=v1`,
    prompt: {
      source: 'submitted',
      text: 'A saved composition',
    },
    references: [],
    size: ByteSize.toNumberUnsafe(ByteSize.mebibytes(2)),
    width: 768,
  };
};
