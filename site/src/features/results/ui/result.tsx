import { Option } from 'effect';
import { AsyncResult, type Hydration } from 'effect/reactivity';
import { clientEntry, type Handle } from 'remix/component';

import { formatName, formatSize, PROMPT_NOTES } from '@/features/results/model/result-display';
import type { ResultInfoSchema } from '@/features/results/model/result-views';
import { previewImageUrl, previewSourceSet } from '@/shared/lib/preview-images';
import { textOr } from '@/shared/lib/text';
import type { PromptDetails } from '@/shared/model/view-models';
import { resultInfoQuery } from '@/shared/rpc/studio-client';
import type { GenerationAddressSchema } from '@/shared/rpc/studio-rpcs';
import { useQuery } from '@/shared/ui/component-atoms';
import { PageFooter } from '@/shared/ui/page-layout';
import { studioClientEntry, studioRoutes } from '@/shared/ui/routes';

/**
 * Props of the preview figure.
 */
interface ResultFigureProps {
  readonly format: string;
  readonly height: number;
  readonly previewBase: string;
  readonly size: string;
  readonly width: number;
}

/**
 * Props of the page heading with its download button.
 */
interface ResultHeadingProps {
  readonly downloadHref: string;
  readonly format: string;
}

/**
 * Props of the result page: the generation it shows and the query results the server loaded for it.
 */
interface ResultProps {
  readonly address: typeof GenerationAddressSchema.Type;
  readonly hydration: readonly Hydration.DehydratedAtom[];
}

/**
 * The details of a finished generation.
 */
type ResultInfo = typeof ResultInfoSchema.Type;

/**
 * The responsive `sizes` attribute: the preview fills the content column, capped by viewport height and native width.
 */
const previewSizes = (width: number, ratio: number) => {
  const cap = `${width}px`;
  const mobile = `min(calc(100vw - 70px), ${(65 * ratio).toFixed(3)}vh, ${cap})`;

  /**
   * The desktop column width next to a navigation rail of the given width.
   */
  const desktop = (rail: number) => {
    return `min(calc(min(calc(100vw - ${rail}px), 1320px) - clamp(28px, 4.2vw, 68px) - clamp(28px, 4.2vw, 68px) - 62px), ${(75 * ratio).toFixed(3)}vh, ${cap})`;
  };

  return `(max-width: 760px) ${mobile}, (max-width: 1100px) ${desktop(195)}, ${desktop(224)}`;
};

/**
 * The top line with the way back to the gallery and the privacy label.
 */
const ResultTopline = () => {
  return () => {
    return (
      <div class="page-topline">
        <a data-rmx-prefetch="intent" href={studioRoutes.pages.generations.href()}>
          <span aria-hidden="true">←</span> Back to generations
        </a>
        <span class="private-label">
          <span aria-hidden="true" class="privacy-dot" />
          Private composition
        </span>
      </div>
    );
  };
};

/**
 * The page heading with the download button for the original image.
 */
const ResultHeading = (handle: Handle<ResultHeadingProps>) => {
  return () => {
    const { props } = handle;

    return (
      <header class="page-heading heading">
        <div>
          <p class="eyebrow">THE FINISHED FRAME</p>
          <h1>
            Your composition<span class="heading-dot">.</span>
          </h1>
          <p class="intro">Preview the full image, or save a copy.</p>
        </div>
        <a class="button button-primary download" download href={props.downloadHref}>
          <svg aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" viewBox="0 0 24 24">
            <path d="M12 3v12m-4-4 4 4 4-4M4 16v4h16v-4" />
          </svg>
          Download {props.format}
        </a>
      </header>
    );
  };
};

/**
 * The responsive preview image, sized to its native aspect ratio.
 */
const previewImage = ({ height, previewBase, width }: ResultFigureProps) => {
  const ratio = width / height;

  return (
    <img
      alt="Your completed FLUX person composition"
      fetchpriority="high"
      height={height}
      sizes={previewSizes(width, ratio)}
      src={previewImageUrl(previewBase, 960)}
      srcset={previewSourceSet(previewBase)}
      style={`--image-aspect: ${ratio.toFixed(6)}; --image-width: ${width}px`}
      width={width}
    />
  );
};

/**
 * The responsive preview, sized to its native aspect ratio, with its format and file size.
 */
const ResultFigure = (handle: Handle<ResultFigureProps>) => {
  return () => {
    const { props } = handle;

    return (
      <figure>
        <div class="preview">{previewImage(props)}</div>
        <figcaption>
          <span class="image-credit">
            <span aria-hidden="true" class="privacy-dot" />
            BFL FLUX 3 Image
          </span>
          <span>
            {props.format} <span class="meta-separator">/</span> {props.size}
          </span>
        </figcaption>
      </figure>
    );
  };
};

/**
 * The expandable generation prompt, with a note on where the shown text comes from.
 */
const ResultPrompt = (handle: Handle<{ readonly prompt: PromptDetails }>) => {
  return () => {
    const { prompt } = handle.props;

    return (
      <details class="generation-prompt" open>
        <summary>
          <span>
            <span class="section-label">BEHIND THE IMAGE</span>
            <span class="summary-title">Generation prompt</span>
          </span>
          <span aria-hidden="true" class="disclosure">
            +
          </span>
        </summary>
        <div class="prompt-body">
          <p class="prompt-note">{PROMPT_NOTES[prompt.source]}</p>
          <pre class="prompt-text">{textOr(prompt.text, 'No prompt available.')}</pre>
        </div>
      </details>
    );
  };
};

/**
 * Help for saving the download on iOS, where Download may open the share sheet instead.
 */
const ResultDownloadHelp = () => {
  return () => {
    return (
      <details class="download-help">
        <summary>
          Saving on iPhone or iPad <span aria-hidden="true">↗</span>
        </summary>
        <p class="help">
          On iPhone or iPad, Download may open the system share sheet. Choose Save Image or Save to Files when available. You can also touch and hold the preview to see the image actions supported by your browser.
        </p>
      </details>
    );
  };
};

/**
 * The query of the generation the props name.
 */
const infoQuery = (props: ResultProps) => {
  return resultInfoQuery(props.address);
};

/**
 * The query results the server loaded for the page.
 */
const seededResults = (props: ResultProps) => {
  return props.hydration;
};

/**
 * The page content for a generation whose details are known.
 */
const resultPage = (info: ResultInfo) => {
  const format = formatName(info.mime);
  const params = { draftId: info.draft_id, requestId: info.request_id };

  return (
    <div class="page detail-page">
      <ResultTopline />
      <ResultHeading downloadHref={studioRoutes.files.download.href(params)} format={format} />
      <ResultFigure format={format} height={info.height} previewBase={studioRoutes.files.image.href(params)} size={formatSize(info.size_bytes)} width={info.width} />
      <ResultPrompt prompt={info.prompt} />
      <ResultDownloadHelp />
      <PageFooter />
    </div>
  );
};

/**
 * The detail page of one finished generation: preview, download, prompt and saving help.
 */
const ResultPageView = (handle: Handle<ResultProps>) => {
  const info = useQuery(handle, infoQuery, seededResults);

  return () => {
    return (
      <main class="workspace" id="main">
        {Option.match(AsyncResult.value(info()), {
          onNone: () => {
            return null;
          },
          onSome: resultPage,
        })}
      </main>
    );
  };
};

/**
 * The result page, hydrated in the browser from the Studio client bundle.
 */
export const ResultView = clientEntry(studioClientEntry('ResultView'), ResultPageView);
