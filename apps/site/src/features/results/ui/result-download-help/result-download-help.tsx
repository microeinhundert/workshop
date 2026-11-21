import styles from '#src/features/results/ui/result-download-help/result-download-help.module.css';

/**
 * Help for saving the download on iOS, where Download may open the share sheet instead.
 */
export const ResultDownloadHelp = () => {
  return () => {
    return (
      <details class={styles.help}>
        <summary class={styles.summary}>
          Saving on iPhone or iPad <span aria-hidden="true">↗</span>
        </summary>
        <p class={styles.text}>
          On iPhone or iPad, Download may open the system share sheet. Choose Save Image or Save to Files when available. You can also touch and hold the preview to see the image actions supported by your browser.
        </p>
      </details>
    );
  };
};
