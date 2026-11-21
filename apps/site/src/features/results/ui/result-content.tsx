import type { Handle } from 'remix/component';

import { formatName, formatSize } from '#src/features/results/model/file-labels.ts';
import type { ResultInfoSchema } from '#src/features/results/model/result-views.ts';
import { ResultDownloadHelp } from '#src/features/results/ui/result-download-help.tsx';
import { ResultFigure } from '#src/features/results/ui/result-figure.tsx';
import { ResultHeading } from '#src/features/results/ui/result-heading.tsx';
import { ResultPrompt } from '#src/features/results/ui/result-prompt.tsx';

/**
 * The page content for a generation whose details are known: heading with the download, preview, prompt and
 * saving help.
 */
export const ResultContent = (handle: Handle<{ readonly info: typeof ResultInfoSchema.Type }>) => {
  return () => {
    const { info } = handle.props;
    const format = formatName(info.mime);

    return (
      <>
        <ResultHeading downloadHref={info.downloadUrl} format={format} />
        <ResultFigure format={format} height={info.height} previewUrl={info.previewUrl} size={formatSize(info.size)} width={info.width} />
        <ResultPrompt prompt={info.prompt} />
        <ResultDownloadHelp />
      </>
    );
  };
};
