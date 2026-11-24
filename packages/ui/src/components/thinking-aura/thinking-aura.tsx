import styles from '#src/components/thinking-aura/thinking-aura.module.css';

/**
 * An animated gradient that fills its positioned parent while work is in progress: four heavily blurred, dim colored
 * orbs that drift, swell and morph behind the parent's centered text and fade into its background, in the style of an
 * AI that is thinking. Decorative, so the text over it names the state.
 */
export const ThinkingAura = () => {
  return () => {
    return (
      <span aria-hidden="true" class={styles.aura}>
        <span class={styles.first} />
        <span class={styles.second} />
        <span class={styles.third} />
        <span class={styles.fourth} />
      </span>
    );
  };
};
