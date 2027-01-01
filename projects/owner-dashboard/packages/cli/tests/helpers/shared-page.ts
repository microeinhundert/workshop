import { Array, HashMap, Option, Schema, String, Struct } from 'effect';

import { type SavedDashboard, SavedDocumentSchema } from '#src/features/comparing/model/saved-documents.ts';
import type { DatabaseWrite } from '#src/shared/model/database-call.ts';

/**
 * A document of the shared page.
 */
interface StoredDocument {
  readonly data: Schema.JsonObject;
  readonly version: number;
}

/**
 * The documents of the page by their paths, as every session sees them.
 */
export type SharedPage = HashMap.HashMap<string, StoredDocument>;

/**
 * Reads a document as the tool `db_list` saves it.
 */
const savedDocument = Schema.decodeOption(SavedDocumentSchema);

/**
 * Whether the database takes a write: a new document where none is, any other change on the version it was made on.
 */
const isTaken = (page: SharedPage, write: DatabaseWrite) => {
  const document = HashMap.get(page, write.path);

  if (write.op !== 'set') {
    return Option.exists(document, ({ version }) => {
      return version === write.ifVersion;
    });
  }

  return Option.isNone(document);
};

/**
 * The page after a write of fields that it takes.
 */
const withFields = (
  page: SharedPage,
  {
    data,
    path,
  }: Exclude<
    DatabaseWrite,
    {
      readonly op: 'delete';
    }
  >,
): SharedPage => {
  const before = Option.getOrElse(HashMap.get(page, path), (): StoredDocument => {
    return {
      data: {},
      version: 0,
    };
  });

  return HashMap.set(page, path, {
    data: Struct.assign(before.data, data),
    version: before.version + 1,
  });
};

/**
 * The page after one write that it takes.
 */
const written = (page: SharedPage, write: DatabaseWrite): SharedPage => {
  if (write.op !== 'delete') {
    return withFields(page, write);
  }

  return HashMap.remove(page, write.path);
};

/**
 * The page after the writes of one call: all of them, or none where it refuses one, as the tool `db_write` does it.
 */
export const afterCall = (page: SharedPage, writes: readonly DatabaseWrite[]): SharedPage => {
  const areTaken = Array.every(writes, (write) => {
    return isTaken(page, write);
  });

  if (!areTaken) {
    return page;
  }

  return Array.reduce(writes, page, written);
};

/**
 * The documents of a collection as a session saves them.
 */
const listed = (page: SharedPage, collection: string) => {
  const documents = Array.map(HashMap.toEntries(page), ([path, document]) => {
    return Option.liftPredicate(path, String.startsWith(`${collection}/`)).pipe(
      Option.flatMap((own) => {
        return savedDocument({
          ...document,
          id: String.slice(own, collection.length + 1),
        });
      }),
    );
  });

  return Array.getSomes(documents);
};

/**
 * Everything a session saves before it asks GitHub.
 */
export const savedFrom = (page: SharedPage): SavedDashboard => {
  return {
    log: listed(page, 'log'),
    merges: listed(page, 'merges'),
    streams: listed(page, 'streams'),
    tasks: listed(page, 'tasks'),
  };
};
