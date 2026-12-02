import type { Effect } from 'effect';

import type { ClipboardRefused } from '#src/shared/model/clipboard-failures.ts';

/**
 * What a page asks of the person's clipboard: to write plain text, which fails with {@link ClipboardRefused} when
 * there is no clipboard to write (a page that is not served securely) or the browser denies the write.
 */
export interface ClipboardPort {
  readonly writeText: (text: string) => Effect.Effect<void, ClipboardRefused>;
}
