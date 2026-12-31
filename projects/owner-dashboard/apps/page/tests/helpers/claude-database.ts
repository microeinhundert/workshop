import type { CollectionName, DocumentId } from '@microeinhundert/owner-dashboard-documents';
import { Effect, Queue, type Schema } from 'effect';

import type { DocumentChange } from '#src/shared/model/document-store.ts';

/**
 * What the page handed to the database to follow a collection.
 */
export interface Followed {
  readonly onError: (error: { readonly code: string; readonly message: string }) => void;
  readonly onNext: (snapshot: {
    readonly docs: readonly {
      readonly data: () => Schema.Json;
      readonly id: string;
    }[];
    readonly metadata: {
      readonly fromCache: boolean;
    };
  }) => void;
}

/**
 * What the database says of a snapshot that it has confirmed.
 */
export const CONFIRMED = {
  fromCache: false,
};

/**
 * What a test hears of the page.
 */
interface Heard {
  readonly changes: Queue.Queue<DocumentChange>;
  readonly ends: Queue.Queue<string>;
  readonly follows: Queue.Queue<Followed>;
}

/**
 * A collection of the stand-in database.
 */
const collectionTelling = ({ changes, ends, follows }: Heard, collection: CollectionName) => {
  return {
    doc: (id: DocumentId) => {
      return {
        update: (fields: Schema.JsonObject) => {
          Queue.offerUnsafe(changes, {
            collection,
            fields,
            id,
          });

          return Promise.resolve();
        },
      };
    },
    onSnapshot: (onNext: Followed['onNext'], onError: Followed['onError']) => {
      Queue.offerUnsafe(follows, {
        onError,
        onNext,
      });

      return () => {
        Queue.offerUnsafe(ends, collection);
      };
    },
  };
};

/**
 * A database that tells the test who follows it, and who stops.
 */
export const makeDatabase = Effect.gen(function* () {
  const heard: Heard = {
    changes: yield* Queue.unbounded<DocumentChange>(),
    ends: yield* Queue.unbounded<string>(),
    follows: yield* Queue.unbounded<Followed>(),
  };

  return {
    ...heard,
    database: {
      collection: (name: CollectionName) => {
        return collectionTelling(heard, name);
      },
    },
  };
});
