import type { CollectionName, DocumentId } from '@microeinhundert/owner-dashboard-documents';
import type { Option, Schema } from 'effect';

/**
 * What the page says to a change of the owner.
 */
export interface ChangeAnswer {
  /**
   * What it says, where it says anything.
   */
  readonly answer: Option.Option<string>;
  /**
   * The change that takes it back, where the answer offers one.
   */
  readonly undo: Option.Option<OwnerChange>;
}

/**
 * Something the owner changes about a document, and what the page says once it is saved.
 */
export interface OwnerChange extends ChangeAnswer {
  readonly collection: CollectionName;
  /**
   * The fields that change, with the time they are saved at.
   */
  readonly fieldsAt: (savedAt: string) => Schema.JsonObject;
  readonly id: DocumentId;
}

/**
 * How a part of the page hands on what the owner changes.
 */
export type OnOwnerChange = (change: OwnerChange) => void;
