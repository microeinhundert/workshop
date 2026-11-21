import styles from '#src/components/skip-link/skip-link.module.css';

/**
 * The first focusable element of every page, jumping past the navigation to the page content.
 */
export const SkipLink = () => {
  return () => {
    return (
      <a class={styles.skipLink} href="#main">
        Skip to content
      </a>
    );
  };
};
