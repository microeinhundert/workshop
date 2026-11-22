import { Array, DateTime, Effect, Schema, Struct } from 'effect';

import {
  type LegacyChoices,
  LegacyCredentialSchema,
  type LegacyDraft,
  LegacyDraftSchema,
  type LegacyGeneration,
  type LegacyGenerationInput,
  LegacyGenerationSchema,
  type LegacyGroup,
  LegacyGroupSchema,
} from '#src/app/r2-copy/model/legacy-records.ts';
import { IdentifierSchema } from '#src/shared/model/identifiers.ts';
import { OWNER } from '#tests/helpers/addresses.ts';
import { draft, image } from '#tests/helpers/complete-draft.ts';
import type { StoredBucket } from '#tests/helpers/scripted-bucket.ts';
import { draftKey, jobKey } from '#tests/helpers/storage-keys.ts';

/**
 * When the first record of the R2 layout was created; later members follow a minute apart.
 */
export const LEGACY_CREATED = DateTime.makeUnsafe('2026-11-01T10:00:00.000Z');

/**
 * The options a replacement with long hair confirmed at every stage, by the R2 questionnaire's stage IDs.
 */
export const CONFIRMED_STAGES = {
  accessories: {
    id: 'none',
    label: 'No accessories',
  },
  clothing: {
    id: 'reference_outfit',
    label: 'Reference outfit',
  },
  expression: {
    id: 'gentle_smile',
    label: 'Gentle smile',
  },
  framing: {
    id: 'original_scene',
    label: 'Original scene',
  },
  gaze: {
    id: 'toward_camera',
    label: 'Toward camera',
  },
  hair_drape: {
    details: 'Over the left shoulder to the waist',
    id: 'front_drape',
    label: 'Front drape',
  },
  hairstyle: {
    id: 'reference_hair',
    label: 'Reference hair',
  },
  operation: {
    id: 'replace',
    label: 'Replace',
  },
  pose: {
    id: 'scene_pose',
    label: 'Scene pose',
  },
  review_and_generate: {},
  target: {
    id: 'seated_woman',
    label: 'Seated woman',
  },
};

/**
 * Choices the R2 layout kept for a draft whose questionnaire confirmed every stage of a replacement with long hair:
 * the defaults it started with, and the confirmed options in its schemaVersion 2 `workflow` record.
 */
export const CONFIRMED_CHOICES: LegacyChoices = {
  clothing: 'reference',
  mode: 'replace',
  pose: 'scene',
  workflow: {
    confirmed: CONFIRMED_STAGES,
    nextStage: 'review_and_generate',
    schemaVersion: 2,
  },
};

/**
 * A complete draft `draft` of the R2 layout with the given choices.
 */
export const legacyDraft = (choices: LegacyChoices = CONFIRMED_CHOICES): LegacyDraft => {
  return {
    ...Struct.omit(draft(), ['answers']),
    choices,
  };
};

/**
 * The saved input of a generation of the R2 layout with the given choices.
 */
export const legacyInput = (choices: LegacyChoices = CONFIRMED_CHOICES): LegacyGenerationInput => {
  return {
    ...Struct.pick(draft(), ['boxes', 'outfits', 'parent', 'prompt', 'references', 'resolution']),
    choices,
    person: image('person-image'),
    scene: image('scene-image'),
  };
};

/**
 * Where a generation of the R2 layout sits: its request id, its status, how many minutes after the first record it
 * was created and, for a member, its bulk group.
 */
interface LegacyGenerationOptions {
  readonly batchId?: string;
  readonly minutes?: number;
  readonly requestId: string;
  readonly status?: LegacyGeneration['status'];
}

/**
 * A finished generation of draft `draft` of the R2 layout with its saved input, or a member of a bulk group.
 */
export const legacyGeneration = ({ batchId, minutes = 0, requestId, status = 'Ready' }: LegacyGenerationOptions): LegacyGeneration => {
  const generation = LegacyGenerationSchema.make({
    created: DateTime.add(LEGACY_CREATED, {
      minutes,
    }),
    draftId: IdentifierSchema.make('draft'),
    input: legacyInput(),
    requestId: IdentifierSchema.make(requestId),
    resolution: '2k',
    status,
    submittedPrompt: draft().prompt,
  });

  if (batchId === undefined) {
    return generation;
  }

  return {
    ...generation,
    batchId: IdentifierSchema.make(batchId),
    batchIndex: minutes,
  };
};

/**
 * The tombstone of a deleted generation of the R2 layout.
 */
export const legacyTombstone = (requestId: string): LegacyGeneration => {
  return LegacyGenerationSchema.make({
    created: LEGACY_CREATED,
    deletedAt: LEGACY_CREATED,
    draftId: IdentifierSchema.make('draft'),
    requestId: IdentifierSchema.make(requestId),
    resolution: '2k',
    status: 'Deleted',
  });
};

/**
 * A bulk group `group` of draft `draft` of the R2 layout with the given members, each projected as ready, plus one
 * member that was never submitted.
 */
export const legacyGroup = (members: readonly string[]): LegacyGroup => {
  return LegacyGroupSchema.make({
    created: LEGACY_CREATED,
    draftId: IdentifierSchema.make('draft'),
    input: legacyDraft(),
    kind: 'bulk',
    members: Array.map(Array.append(members, 'bgi_queued'), (member) => {
      return IdentifierSchema.make(member);
    }),
    projection: {
      counts: {
        active: 0,
        deleted: 0,
        failed: 0,
        queued: 1,
        ready: members.length,
        unknown: 0,
      },
      coverRequestId: Array.head(members),
      status: 'Queued',
    },
    requestId: IdentifierSchema.make('group'),
    resolution: '2k',
    status: 'Queued',
    submittedPrompt: draft().prompt,
  });
};

/**
 * Where a record of the R2 layout is stored and the schema it is stored with.
 */
interface LegacyRecord<Type, Encoded> {
  readonly key: string;
  readonly schema: Schema.Codec<Type, Encoded>;
}

/**
 * Stores a record of the R2 layout under its key, as the R2 layout stored its records: JSON encoded by its schema.
 */
const storeRecord = Effect.fn('storeRecord')(function* <Type, Encoded>(bucket: StoredBucket, { key, schema }: LegacyRecord<Type, Encoded>, value: Type) {
  const text = yield* Schema.encodeEffect(Schema.fromJsonString(schema))(value);

  yield* Effect.promise(() => {
    return bucket.put(key, text);
  });
});

/**
 * Stores a draft of the R2 layout for its owner.
 */
export const storeLegacyDraft = (bucket: StoredBucket, value: LegacyDraft, owner = OWNER) => {
  return storeRecord(
    bucket,
    {
      key: draftKey(value.id, owner),
      schema: LegacyDraftSchema,
    },
    value,
  );
};

/**
 * Stores a generation of the R2 layout for its owner.
 */
export const storeLegacyGeneration = (bucket: StoredBucket, value: LegacyGeneration, owner = OWNER) => {
  return storeRecord(
    bucket,
    {
      key: jobKey(Struct.pick(value, ['draftId', 'requestId']), owner),
      schema: LegacyGenerationSchema,
    },
    value,
  );
};

/**
 * Stores a bulk group of the R2 layout for its owner.
 */
export const storeLegacyGroup = (bucket: StoredBucket, value: LegacyGroup, owner = OWNER) => {
  return storeRecord(
    bucket,
    {
      key: jobKey(Struct.pick(value, ['draftId', 'requestId']), owner),
      schema: LegacyGroupSchema,
    },
    value,
  );
};

/**
 * Stores a sealed BFL key of the R2 layout for its owner.
 */
export const storeLegacyCredential = (bucket: StoredBucket, owner = OWNER) => {
  return storeRecord(
    bucket,
    {
      key: `users/${owner}/credential`,
      schema: LegacyCredentialSchema,
    },
    {
      data: 'c2VhbGVk',
      iv: 'aXYtYnl0ZXMtMTI=',
    },
  );
};
