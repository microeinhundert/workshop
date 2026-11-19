import type { Handle } from 'remix/component';

import { formatName, formatSize } from '@/features/results/model/result-display';
import type { ResultInfoSchema } from '@/features/results/model/result-views';
import { ResultDownloadHelp } from '@/features/results/ui/result-download-help';
import { ResultFigure } from '@/features/results/ui/result-figure';
import { ResultHeading } from '@/features/results/ui/result-heading';
import { ResultPrompt } from '@/features/results/ui/result-prompt';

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
        <ResultHeading downloadHref={info.download_url} format={format} />
        <ResultFigure format={format} height={info.height} previewBase={info.preview_url} size={formatSize(info.size_bytes)} width={info.width} />
        <ResultPrompt prompt={info.prompt} />
        <ResultDownloadHelp />
      </>
    );
  };
};
