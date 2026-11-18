import { Number, Option, Record } from 'effect';
import type { Handle } from 'remix/component';

import { previewImageUrl, previewSourceSet } from '@/shared/lib/preview-images';
import { textOr } from '@/shared/lib/text';
import type { PromptDetails } from '@/shared/model/view-models';
import { PageFooter } from '@/shared/ui/page-layout';
import { studioRoutes } from '@/shared/ui/routes';

/**
 * Props of the preview figure.
 */
interface ResultFigureProps {
  format: string;
  height: number;
  previewBase: string;
  size: string;
  width: number;
}

/**
 * Props of the page heading with its download button.
 */
interface ResultHeadingProps {
  downloadHref: string;
  format: string;
}

export interface ResultProps {
  draftId: string;
  height: number;
  mime: string;
  prompt: PromptDetails;
  requestId: string;
  sizeBytes: number;
  width: number;
}

/**
 * Bytes in a kilobyte, used to label small downloads.
 */
const BYTES_PER_KILOBYTE = 1024;

/**
 * Bytes in a megabyte, used to label downloads of at least one megabyte.
 */
const BYTES_PER_MEGABYTE = 1_048_576;

/**
 * Display names of the image formats a result can have.
 */
const FORMAT_NAMES: Record.ReadonlyRecord<string, string> = { 'image/jpeg': 'JPEG', 'image/png': 'PNG', 'image/webp': 'WebP' };

/**
 * Explains where the shown prompt comes from, since older versions did not store the submitted text.
 */
const PROMPT_NOTES: Record.ReadonlyRecord<PromptDetails['source'], string> = {
  reconstructed: 'Reconstructed from this version’s saved prompt and layout. Older versions did not store the final submitted text.',
  saved: 'Saved prompt for this version. The final submitted text is unavailable for this older version.',
  submitted: 'The exact prompt submitted for this version, including Studio’s reference labels and layout instructions.',
  unavailable: 'This older version does not include a saved generation prompt.',
};

/**
 * The display name of an image MIME type, or `image` for an unknown type.
 */
const formatName = (mime: string) => {
  return Option.getOrElse(Record.get(FORMAT_NAMES, mime), () => {
    return 'image';
  });
};

/**
 * A human-readable file size, rounded up to whole kilobytes below one megabyte.
 */
const formatSize = (sizeBytes: number) => {
  if (sizeBytes >= BYTES_PER_MEGABYTE) {
    return `${(sizeBytes / BYTES_PER_MEGABYTE).toFixed(1)} MB`;
  }

  return `${Number.max(1, Math.ceil(sizeBytes / BYTES_PER_KILOBYTE))} KB`;
};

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
        <a href={studioRoutes.generations.href()}>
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
const GenerationPrompt = (handle: Handle<{ prompt: PromptDetails }>) => {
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
const DownloadHelp = () => {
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
 * The detail page of one finished generation: preview, download, prompt and saving help.
 */
export const ResultView = (handle: Handle<ResultProps>) => {
  return () => {
    const { props } = handle;
    const format = formatName(props.mime);

    return (
      <main class="workspace" id="main">
        <div class="page detail-page">
          <ResultTopline />
          <ResultHeading downloadHref={`/download/${props.draftId}/${props.requestId}`} format={format} />
          <ResultFigure format={format} height={props.height} previewBase={`/image/${props.draftId}/${props.requestId}`} size={formatSize(props.sizeBytes)} width={props.width} />
          <GenerationPrompt prompt={props.prompt} />
          <DownloadHelp />
          <PageFooter />
        </div>
      </main>
    );
  };
};
