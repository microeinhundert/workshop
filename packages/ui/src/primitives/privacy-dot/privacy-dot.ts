import type { Html } from '@effect/ui/html';

import styles from '#src/primitives/privacy-dot/privacy-dot.module.css';

/**
 * The small accent dot that marks private content; decorative, so the text beside it says what is private.
 */
export const PrivacyDot = <Msg>(h: Html.H<Msg>) => {
  return h.span.attr('aria-hidden', 'true').class(styles.dot);
};
