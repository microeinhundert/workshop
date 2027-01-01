import { type CollectionName, type DocumentId, DocumentIdSchema } from '@microeinhundert/owner-dashboard-documents';
import { Array, Cause, Effect, Layer, Option, Predicate, Queue, type Schema, Stream } from 'effect';

import { DatabaseRefused } from '#src/shared/api/claude-document-store-failures.ts';
import { ChangeRefused, CollectionLost } from '#src/shared/model/document-store-failures.ts';
import { type DocumentChange, DocumentStore, type StoredDocument } from '#src/shared/model/document-store.ts';

/**
 * A document as the database of an artifact hands it out.
 */
interface ClaudeDocument {
  readonly data: () => Schema.Json;
  // oxlint-disable-next-line house/require-branded-ids -- the frame's own shape, whose text the adapter makes an ID of.
  readonly id: string;
}

/**
 * All documents of a collection at one time.
 */
interface ClaudeSnapshot {
  readonly docs: readonly ClaudeDocument[];
  readonly metadata: {
    /**
     * Whether the database has not confirmed it, such as a copy that the browser kept from an earlier visit.
     */
    readonly fromCache: boolean;
  };
}

/**
 * Why a collection is not followed any more.
 */
interface ClaudeDatabaseError {
  readonly code: string;
  readonly message: string;
}

/**
 * A collection of the database.
 */
interface ClaudeCollection {
  /**
   * A document of the collection. An update leaves the fields it does not name as they are.
   */
  readonly doc: (id: DocumentId) => {
    readonly update: (fields: Schema.JsonObject) => Promise<void>;
  };
  /**
   * Follows the collection until the function it gives back is called. After an error it says nothing more.
   */
  readonly onSnapshot: (onNext: (snapshot: ClaudeSnapshot) => void, onError: (error: ClaudeDatabaseError) => void) => () => void;
}

/**
 * What the page uses of the database that the frame of an artifact gives it (the capability `db`).
 */
export interface ClaudeDatabase {
  readonly collection: (name: CollectionName) => ClaudeCollection;
}

/**
 * How the page asks its frame for the database.
 */
type AskForDatabase = () => Promise<ClaudeDatabase | null>;

/**
 * A document without what the database keeps about it. The database's own code may throw while it hands one out.
 */
const readStoredDocument = Option.liftThrowable((document: ClaudeDocument): StoredDocument => {
  return {
    fields: document.data(),
    id: DocumentIdSchema.make(document.id),
  };
});

/**
 * The documents of a snapshot. One that the database cannot hand out is left out.
 */
const storedDocuments = ({ docs }: ClaudeSnapshot): readonly StoredDocument[] => {
  return Array.getSomes(Array.map(docs, readStoredDocument));
};

/**
 * Whether a snapshot says anything. That nothing is stored only the database
 * knows: a copy from an earlier visit may be empty while something waits.
 */
const isAnswer = ({ docs, metadata }: ClaudeSnapshot) => {
  return Array.isReadonlyArrayNonEmpty(docs) || !metadata.fromCache;
};

/**
 * Follows a collection, and gives what ends that.
 */
const subscribe = (database: ClaudeDatabase, collection: CollectionName, queue: Queue.Enqueue<ClaudeSnapshot, CollectionLost>) => {
  /**
   * That the collection is lost, and what to.
   */
  const lostTo = (cause: unknown) => {
    return CollectionLost.make({
      cause,
      collection,
    });
  };

  return Effect.try({
    catch: lostTo,
    try: () => {
      return database.collection(collection).onSnapshot(
        (snapshot) => {
          Queue.offerUnsafe(queue, snapshot);
        },
        (error) => {
          Queue.failCauseUnsafe(queue, Cause.fail(lostTo(error)));
        },
      );
    },
  });
};

/**
 * Ends following a collection. By then the page has what it wanted of it, so nothing hangs on a refusal.
 */
const unsubscribe = (stop: () => void) => {
  return Effect.ignore(
    Effect.try({
      catch: (cause) => {
        return DatabaseRefused.make({
          cause,
        });
      },
      try: stop,
    }),
  );
};

/**
 * Every state of a collection.
 */
const snapshotsOf = (database: ClaudeDatabase, collection: CollectionName) => {
  return Stream.callback<ClaudeSnapshot, CollectionLost>((queue) => {
    return Effect.acquireRelease(subscribe(database, collection, queue), unsubscribe);
  }).pipe(Stream.filter(isAnswer), Stream.map(storedDocuments));
};

/**
 * Asks for the database, which can take a while. The answer is `null` where the page has none.
 */
const databaseFrom = Effect.fn('databaseFrom')(function* (askForDatabase: AskForDatabase) {
  const answer = yield* Effect.tryPromise({
    catch: (cause) => {
      return DatabaseRefused.make({
        cause,
      });
    },
    try: askForDatabase,
  });

  if (Predicate.isNull(answer)) {
    return yield* DatabaseRefused.make({});
  }

  return answer;
});

/**
 * Saves a change in the database, once that has answered.
 */
const saveChange = Effect.fn('saveChange')(function* (asked: Effect.Effect<ClaudeDatabase, DatabaseRefused>, { collection, fields, id }: DocumentChange) {
  /**
   * That the change is not saved, and why.
   */
  const refusedFor = (cause: unknown) => {
    return ChangeRefused.make({
      cause,
      collection,
    });
  };

  const database = yield* Effect.mapError(asked, refusedFor);

  yield* Effect.tryPromise({
    catch: refusedFor,
    try: () => {
      return database.collection(collection).doc(id).update(fields);
    },
  });
});

/**
 * Follows a collection of the database, once that has answered.
 */
const followCollection = (asked: Effect.Effect<ClaudeDatabase, DatabaseRefused>, collection: CollectionName) => {
  return asked.pipe(
    Effect.mapBoth({
      onFailure: (cause) => {
        return CollectionLost.make({
          cause,
          collection,
        });
      },
      onSuccess: (database) => {
        return snapshotsOf(database, collection);
      },
    }),
    Stream.unwrap,
  );
};

/**
 * The store of the page inside of an artifact. It asks for the
 * database once, and every collection is lost where it gets none.
 */
export const layerClaude = (askForDatabase: AskForDatabase): Layer.Layer<DocumentStore> => {
  return Layer.effect(
    DocumentStore,
    Effect.gen(function* () {
      const asked = yield* Effect.cached(databaseFrom(askForDatabase));

      return DocumentStore.of({
        change: (change) => {
          return saveChange(asked, change);
        },
        follow: (collection) => {
          return followCollection(asked, collection);
        },
      });
    }),
  );
};
