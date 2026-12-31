import type { Option } from 'effect';

import type { DocumentId } from '#src/shared/model/document-store.ts';
import type { GithubReference } from '#src/shared/model/github-reference.ts';
import type { TimeSpan } from '#src/shared/model/time-span.ts';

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
