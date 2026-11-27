import type { Handle } from 'remix/component';

import styles from '#src/primitives/thinking-aura/thinking-aura.module.css';

/**
 * Props of {@link ThinkingAura}: whether it fills a whole screen, where it glows brighter, breathes and reaches the
 * edges, and its tone: the many colors of work in progress, or the reds of work that failed.
 */
interface ThinkingAuraProps {
  readonly screen?: boolean;
  readonly tone?: 'failed' | 'thinking';
}

/**
 * An animated gradient that fills its positioned parent while work is in progress: four heavily blurred, dim colored
 * orbs that drift, swell and morph behind the parent's centered text and fade into its background, in the style of an
 * AI that is thinking. Decorative, so the text over it names the state.
 */
export const ThinkingAura = (handle: Handle<ThinkingAuraProps>) => {
  return () => {
    const { screen, tone } = handle.props;

    return (
      <span aria-hidden="true" class={styles.aura} data-screen={screen} data-tone={tone ?? 'thinking'}>
        <span class={styles.first} />
        <span class={styles.second} />
        <span class={styles.third} />
        <span class={styles.fourth} />
      </span>
    );
  };
};
