import type { Html } from '@effect/ui/html';

import styles from '#src/shared/ui/thinking-aura/thinking-aura.module.css';

/**
 * Props of {@link ThinkingAura}: whether it fills a whole screen, where it glows brighter, breathes and reaches the
 * edges, and its tone: the many colors of work in progress, or the reds of work that failed.
 */
export interface ThinkingAuraProps {
  readonly isScreen?: boolean;
  readonly tone?: 'failed' | 'thinking';
}

/**
 * Options of {@link ThinkingAura}.
 */
export interface ThinkingAuraOptions {
  /**
   * The props of the aura.
   */
  readonly props?: ThinkingAuraProps;
}

/**
 * An animated gradient that fills its positioned parent while work is in progress: four heavily blurred, dim colored
 * orbs that drift, swell and morph behind the parent's centered text and fade into its background, in the style of an
 * AI that is thinking. Decorative, so the text over it names the state.
 */
export const ThinkingAura = <Msg>(h: Html.H<Msg>, options: ThinkingAuraOptions = {}) => {
  const props = options.props ?? {};

  return h.span
    .attrs({
      'aria-hidden': 'true',
      'data-screen': props.isScreen === true ? '' : undefined,
      'data-tone': props.tone ?? 'thinking',
    })
    .class(styles.aura)
    .children(h.span.class(styles.first), h.span.class(styles.second), h.span.class(styles.third), h.span.class(styles.fourth));
};
