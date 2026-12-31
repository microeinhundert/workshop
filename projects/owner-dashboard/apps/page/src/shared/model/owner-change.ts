import type { DocumentId } from '@microeinhundert/owner-dashboard-documents';
import type { Option, Schema } from 'effect';

/**
 * Something the owner changes about a document.
 */
export interface OwnerChange {
  /**
   * What the page says once it is saved.
   */
  readonly answer: Option.Option<string>;
  readonly collection: string;
  /**
   * The fields that change, with the time they are saved at.
   */
  readonly fieldsAt: (savedAt: string) => Schema.JsonObject;
  readonly id: DocumentId;
  /**
   * The change that takes it back, where the answer offers one.
   */
  readonly undo: Option.Option<OwnerChange>;
}

/**
 * How a part of the page hands on what the owner changes.
 */
export type OnOwnerChange = (change: OwnerChange) => void;
