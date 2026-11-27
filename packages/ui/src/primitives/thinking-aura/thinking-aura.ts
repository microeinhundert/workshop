import type { Html } from '@effect/ui/html';

import styles from '#src/primitives/thinking-aura/thinking-aura.module.css';

/**
 * Options of {@link ThinkingAura}: whether it fills a whole screen, where it glows brighter, breathes and reaches the
 * edges, and its tone: the many colors of work in progress, or the reds of work that failed.
 */
export interface ThinkingAuraOptions {
  readonly isScreen?: boolean;
  readonly tone?: 'failed' | 'thinking';
}

/**
 * An animated gradient that fills its positioned parent while work is in progress: four heavily blurred, dim colored
 * orbs that drift, swell and morph behind the parent's centered text and fade into its background, in the style of an
 * AI that is thinking. Decorative, so the text over it names the state.
 */
export const ThinkingAura = <Msg>(h: Html.H<Msg>, options: ThinkingAuraOptions = {}) => {
  return h.span
    .attrs({
      'aria-hidden': 'true',
      'data-screen': options.isScreen === true ? '' : undefined,
      'data-tone': options.tone ?? 'thinking',
    })
    .class(styles.aura)
    .children(h.span.class(styles.first), h.span.class(styles.second), h.span.class(styles.third), h.span.class(styles.fourth));
};
