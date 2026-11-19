import type { Handle } from 'remix/component';

import { formatName, formatSize } from '@/features/results/model/result-display';
import type { ResultInfoSchema } from '@/features/results/model/result-views';
import { ResultDownloadHelp } from '@/features/results/ui/result-download-help';
import { ResultFigure } from '@/features/results/ui/result-figure';
import { ResultHeading } from '@/features/results/ui/result-heading';
import { ResultPrompt } from '@/features/results/ui/result-prompt';
import { studioRoutes } from '@/shared/routes/studio-routes';
import { Page } from '@/shared/ui/page';
import { PageFooter } from '@/shared/ui/page-footer';
import { PageTopline } from '@/shared/ui/page-topline';
import { PrivacyDot } from '@/shared/ui/privacy-dot';
import { PrivateLabel } from '@/shared/ui/private-label';

/**
 * The page content for a generation whose details are known.
 */
export const ResultContent = (handle: Handle<{ readonly info: typeof ResultInfoSchema.Type }>) => {
  return () => {
    const { info } = handle.props;
    const format = formatName(info.mime);
    const params = { draftId: info.draft_id, requestId: info.request_id };

    return (
      <Page width="detail">
        <PageTopline compact>
          <a data-rmx-prefetch="intent" href={studioRoutes.pages.generations.href()}>
            <span aria-hidden="true">←</span> Back to generations
          </a>
          <PrivateLabel>
            <PrivacyDot />
            Private composition
          </PrivateLabel>
        </PageTopline>
        <ResultHeading downloadHref={studioRoutes.files.download.href(params)} format={format} />
        <ResultFigure format={format} height={info.height} previewBase={studioRoutes.files.image.href(params)} size={formatSize(info.size_bytes)} width={info.width} />
        <ResultPrompt prompt={info.prompt} />
        <ResultDownloadHelp />
        <PageFooter />
      </Page>
    );
  };
};
