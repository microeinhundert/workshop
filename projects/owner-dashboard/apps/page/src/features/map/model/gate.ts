import type { DocumentId, GithubReference, TimeSpan } from '@microeinhundert/owner-dashboard-documents';
import type { Option } from 'effect';

/**
 * A merge or a task of the owner that stands behind a session.
 */
export interface Gate {
  /**
   * The session it stands behind.
   */
  readonly after: DocumentId;
  readonly expected: Option.Option<TimeSpan>;
  /**
   * What stands still until the owner has done it.
   */
  readonly holds: Option.Option<string>;
  readonly id: DocumentId;
  /**
   * Whether it waits for the owner now.
   */
  readonly isDue: boolean;
  readonly kind: 'merge' | 'task';
  readonly references: readonly GithubReference[];
  /**
   * What it is called, with what the owner does where the name does not say so.
   */
  readonly title: string;
  readonly waits: Option.Option<string>;
  readonly why: Option.Option<string>;
}
