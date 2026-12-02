import type { SnapshotId } from '@microeinhundert/studio-image-search/shared/model/snapshot-id.ts';
import { Array, Effect, Function, Match, Schema, Struct } from 'effect';

import { ListSnapshotCollectionMembers, ListSnapshotCollections, ListSnapshotMemberships } from '#src/features/snapshots/client/snapshot-collection-queries.ts';
import { requireCollectionName } from '#src/features/snapshots/model/snapshot-collection-rule.ts';
import { SnapshotCollectionAdditionSchema, type SnapshotCollectionNamingSchema, SnapshotCollectionRequestSchema, type SnapshotCollectionSchema, SnapshotMembershipSchema } from '#src/features/snapshots/model/snapshot-collections.ts';
import { domain } from '#src/shared/lib/domain-effect.ts';
import type { CallFailure } from '#src/shared/model/call-failure.ts';
import { type SnapshotCollectionId, SnapshotCollectionIdSchema } from '#src/shared/model/identifiers.ts';

/**
 * The id and the name a person typed for a collection they make or rename. The id of a new collection is minted once
 * per intent, when the person submits the name, and sent with every try of it, so the Worker keeps one collection
 * however often the request arrives.
 */
const NAMING = {
  id: SnapshotCollectionIdSchema,
  name: Schema.String,
};

/**
 * What a person chose of the collections, by kind: a collection made (`Create`) under a name, renamed (`Rename`) or
 * deleted with its snapshots (`Delete`), and a snapshot added to a collection with the finder's record of it (`Add`) or
 * taken out of it (`Remove`). The names are the text a person typed, which the save checks. The saves of the snapshots'
 * choices carry them as their `Collection` choice.
 */
export const SnapshotCollectionChoiceSchema = Schema.TaggedUnion({
  Add: SnapshotCollectionAdditionSchema.fields,
  Create: NAMING,
  Delete: SnapshotCollectionRequestSchema.fields,
  Remove: SnapshotMembershipSchema.fields,
  Rename: NAMING,
});

/**
 * What a person chose of the collections, as {@link SnapshotCollectionChoiceSchema} decodes it.
 */
export type SnapshotCollectionChoice = typeof SnapshotCollectionChoiceSchema.Type;

/**
 * What the saves ask of the Studio RPC client: its calls on the collections, each answering as the Worker does or ending
 * with a failure. The client satisfies it, and a test answers it with a fake.
 */
export interface SnapshotCollectionClient {
  readonly AddToSnapshotCollection: (addition: typeof SnapshotCollectionAdditionSchema.Type) => Effect.Effect<typeof SnapshotMembershipSchema.Type, CallFailure>;
  readonly CreateSnapshotCollection: (naming: typeof SnapshotCollectionNamingSchema.Type) => Effect.Effect<typeof SnapshotCollectionRequestSchema.Type, CallFailure>;
  readonly DeleteSnapshotCollection: (request: typeof SnapshotCollectionRequestSchema.Type) => Effect.Effect<typeof SnapshotCollectionRequestSchema.Type, CallFailure>;
  readonly RemoveFromSnapshotCollection: (membership: typeof SnapshotMembershipSchema.Type) => Effect.Effect<typeof SnapshotMembershipSchema.Type, CallFailure>;
  readonly RenameSnapshotCollection: (naming: typeof SnapshotCollectionNamingSchema.Type) => Effect.Effect<typeof SnapshotCollectionSchema.Type, CallFailure>;
}

/**
 * The collections the snapshot is in without the collection, then with it first when the snapshot is added.
 */
const withMembership = (collectionId: SnapshotCollectionId, snapshotId: SnapshotId, isMember: boolean) => {
  return ListSnapshotMemberships.patch(
    {
      snapshotId,
    },
    ({ memberships }) => {
      const others = Array.filter(memberships, (membership) => {
        return membership.collectionId !== collectionId || membership.snapshotId !== snapshotId;
      });

      if (!isMember) {
        return {
          memberships: others,
        };
      }

      return {
        memberships: [
          {
            collectionId,
            snapshotId,
          },
          ...others,
        ],
      };
    },
  );
};

/**
 * The collection's page without the snapshot, with the collection's size to match.
 */
const withoutMember = (collectionId: SnapshotCollectionId, snapshotId: SnapshotId) => {
  return ListSnapshotCollectionMembers.patch(
    {
      id: collectionId,
    },
    ({ collection, members }) => {
      const remaining = Array.filter(members, (member) => {
        return member.snapshot.id !== snapshotId;
      });

      return {
        collection: {
          ...collection,
          size: remaining.length,
        },
        members: remaining,
      };
    },
  );
};

/**
 * The collections without the one of an id.
 */
const withoutCollection = (id: SnapshotCollectionId) => {
  return ListSnapshotCollections.patch({}, ({ collections }) => {
    return {
      collections: Array.filter(collections, (collection) => {
        return collection.id !== id;
      }),
    };
  });
};

/**
 * What a collection choice shows from the moment its run is issued: a snapshot added to or taken out of a collection
 * shows in the memberships, a snapshot taken out shows gone from its collection's page, and a deleted collection leaves
 * the collections. A new or renamed collection shows once the refetch the run's end starts brings it.
 */
export const collectionPatchesOf = Match.type<SnapshotCollectionChoice>().pipe(
  Match.tag('Add', ({ collectionId, snapshot }) => {
    return [withMembership(collectionId, snapshot.id, true)];
  }),
  Match.tag('Create', 'Rename', Function.constant([])),
  Match.tag('Delete', ({ id }) => {
    return [withoutCollection(id)];
  }),
  Match.tag('Remove', ({ collectionId, snapshotId }) => {
    return [withMembership(collectionId, snapshotId, false), withoutMember(collectionId, snapshotId)];
  }),
  Match.exhaustive,
);

/**
 * Makes a collection under the id its choice carries, failing with a validation failure for a name that is none.
 */
const createCollection = Effect.fnUntraced(function* (client: SnapshotCollectionClient, id: SnapshotCollectionId, text: string) {
  const name = yield* domain(() => {
    return requireCollectionName(text);
  });

  return yield* client.CreateSnapshotCollection({
    id,
    name,
  });
});

/**
 * Renames a collection, failing with a validation failure for a name that is none.
 */
const renameCollection = Effect.fnUntraced(function* (client: SnapshotCollectionClient, id: SnapshotCollectionId, text: string) {
  const name = yield* domain(() => {
    return requireCollectionName(text);
  });

  return yield* client.RenameSnapshotCollection({
    id,
    name,
  });
});

/**
 * Saves a collection choice through the Studio RPC client, ending with the call of its kind.
 */
export const saveCollectionChoice = (client: SnapshotCollectionClient, choice: SnapshotCollectionChoice) => {
  return Match.value(choice).pipe(
    Match.tag('Add', (addition) => {
      return Effect.asVoid(client.AddToSnapshotCollection(Struct.omit(addition, ['_tag'])));
    }),
    Match.tag('Create', ({ id, name }) => {
      return Effect.asVoid(createCollection(client, id, name));
    }),
    Match.tag('Delete', (request) => {
      return Effect.asVoid(client.DeleteSnapshotCollection(Struct.omit(request, ['_tag'])));
    }),
    Match.tag('Remove', (membership) => {
      return Effect.asVoid(client.RemoveFromSnapshotCollection(Struct.omit(membership, ['_tag'])));
    }),
    Match.tag('Rename', ({ id, name }) => {
      return Effect.asVoid(renameCollection(client, id, name));
    }),
    Match.exhaustive,
  );
};
