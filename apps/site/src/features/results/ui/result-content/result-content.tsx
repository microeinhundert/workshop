import type { Handle } from 'remix/component';

import { formatDimensions, formatName, formatSize } from '#src/features/results/model/file-labels.ts';
import { PROMPT_NOTES } from '#src/features/results/model/prompt-notes.ts';
import type { ResultInfoSchema } from '#src/features/results/model/result-views.ts';
import { ResultDownloadHelp } from '#src/features/results/ui/result-download-help/result-download-help.tsx';
import { ResultFacts } from '#src/features/results/ui/result-facts/result-facts.tsx';
import { ResultFigure } from '#src/features/results/ui/result-figure/result-figure.tsx';
import { ResultHeading } from '#src/features/results/ui/result-heading/result-heading.tsx';
import { ResultLineage } from '#src/features/results/ui/result-lineage/result-lineage.tsx';
import { ResultRepeat } from '#src/features/results/ui/result-repeat/result-repeat.tsx';
import { PromptCard } from '#src/shared/ui/prompt-card/prompt-card.tsx';

import styles from '#src/features/results/ui/result-content/result-content.module.css';

/**
 * The page content for a generation whose details are known: the heading with the star and the download, then the preview beside
 * one panel whose sections hold the repeat action, the links to related images, the image's facts and its prompt, with the
 * saving help below it, all stacked below the preview on smaller screens.
 */
export const ResultContent = (
  handle: Handle<{
    readonly info: typeof ResultInfoSchema.Type;
  }>,
) => {
  return () => {
    const { info } = handle.props;
    const format = formatName(info.mime);

    return (
      <>
        <ResultHeading downloadHref={info.downloadUrl} format={format} generation={info} />
        <div class={styles.layout}>
          <ResultFigure height={info.height} previewUrl={info.previewUrl} width={info.width} />
          <aside aria-label="About this image" class={styles.aside}>
            <div class={styles.panel}>
              <ResultRepeat generation={info} />
              <ResultLineage lineage={info.lineage} />
              <ResultFacts dimensions={formatDimensions(info)} format={format} size={formatSize(info.size)} />
              <PromptCard label="BEHIND THE IMAGE" note={PROMPT_NOTES[info.prompt.source]} open text={info.prompt.text} variant="section" />
            </div>
            <ResultDownloadHelp />
          </aside>
        </div>
      </>
    );
  };
};
