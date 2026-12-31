import { givenFields } from '@microeinhundert/owner-dashboard-documents';
import { Option, type Schema } from 'effect';

import { changedFields } from '#src/features/writing/model/changed-fields.ts';
import type { DatabaseWrite } from '#src/shared/model/database-call.ts';
import { type DocumentPath, documentPath } from '#src/shared/model/document-path.ts';

/**
 * What a session wants to store.
 */
export interface WantedWrite {
  readonly fields: Schema.JsonObject;
  /**
   * Whether the owner said so in their own words, though not on the page.
   */
  readonly isOwnerSaid: boolean;
  readonly path: DocumentPath;
  /**
   * The version the session last read or wrote; none for a document that does not exist yet.
   */
  readonly version: Option.Option<number>;
}

/**
 * The write as the database takes it. A change names only its own fields and the
 * version it was made on, so the database refuses it where somebody else was faster.
 */
export const writeOf = ({ fields, path: [collection, , id], version }: Omit<WantedWrite, 'isOwnerSaid'>): DatabaseWrite => {
  const target = documentPath(collection, id);

  return Option.match(version, {
    onNone: () => {
      return {
        data: givenFields(fields),
        op: 'set',
        path: target,
      };
    },
    onSome: (ifVersion) => {
      return {
        data: changedFields(fields),
        ifVersion,
        op: 'update',
        path: target,
      };
    },
  });
};
