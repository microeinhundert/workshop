import type { Handle } from 'remix/component';

import styles from '#src/components/thinking-aura/thinking-aura.module.css';

/**
 * The mood of a {@link ThinkingAura}: the cool, many-colored glow of work in progress, or the warm red glow of work
 * that went wrong.
 */
type AuraTone = 'failed' | 'thinking';

/**
 * Props of {@link ThinkingAura}: its mood.
 */
interface ThinkingAuraProps {
  readonly tone: AuraTone;
}

/**
 * An animated gradient that fills its positioned parent: four heavily blurred colored orbs that drift, swell and morph
 * behind the parent's centered text, in the style of an AI that is thinking. Decorative, so the text over it names the
 * state.
 */
export const ThinkingAura = (handle: Handle<ThinkingAuraProps>) => {
  return () => {
    return (
      <span aria-hidden="true" class={styles.aura} data-tone={handle.props.tone}>
        <span class={styles.first} />
        <span class={styles.second} />
        <span class={styles.third} />
        <span class={styles.fourth} />
      </span>
    );
  };
};
