import styles from '#src/shared/ui/privacy-dot.module.css';

/**
 * The small accent dot that marks private content.
 */
export const PrivacyDot = () => {
  return () => {
    return <span aria-hidden="true" class={styles.dot} />;
  };
};
