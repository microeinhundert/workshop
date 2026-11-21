import styles from '#src/features/generations/ui/gallery-empty-state/gallery-empty-state.module.css';

/**
 * The placeholder shown while the collection is empty.
 */
export const GalleryEmptyState = () => {
  return () => {
    return (
      <section class={styles.empty} id="empty-state">
        <span aria-hidden="true" class={styles.symbol}>
          ✳
        </span>
        <h2 class={styles.title}>Your collection starts here.</h2>
        <p class={styles.text}>Your saved compositions will appear here. Start with a scene and a person in your ChatGPT conversation.</p>
        <span class={styles.note}>Create in chat. Collect here.</span>
      </section>
    );
  };
};
