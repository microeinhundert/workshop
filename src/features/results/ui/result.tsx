import { Option, Record } from 'effect';
import type { Handle } from 'remix/component';

import { previewImageUrl, previewSourceSet } from '@/shared/lib/preview-images';
import type { PromptDetails } from '@/shared/model/view-models';
import { PageFooter } from '@/shared/ui/page-layout';
import { studioRoutes } from '@/shared/ui/routes';

export interface ResultProps {
  draftId: string;
  height: number;
  mime: string;
  prompt: PromptDetails;
  requestId: string;
  sizeBytes: number;
  width: number;
}

const BYTES_PER_KILOBYTE = 1024;

const BYTES_PER_MEGABYTE = 1_048_576;

const FORMAT_NAMES: Record.ReadonlyRecord<string, string> = { 'image/jpeg': 'JPEG', 'image/png': 'PNG', 'image/webp': 'WebP' };

const PROMPT_NOTES: Record.ReadonlyRecord<PromptDetails['source'], string> = {
  reconstructed: 'Reconstructed from this version’s saved prompt and layout. Older versions did not store the final submitted text.',
  saved: 'Saved prompt for this version. The final submitted text is unavailable for this older version.',
  submitted: 'The exact prompt submitted for this version, including Studio’s reference labels and layout instructions.',
  unavailable: 'This older version does not include a saved generation prompt.',
};

const formatName = (mime: string) => {
  return Option.getOrElse(Record.get(FORMAT_NAMES, mime), () => {
    return 'image';
  });
};

const formatSize = (sizeBytes: number) => {
  if (sizeBytes >= BYTES_PER_MEGABYTE) {
    return `${(sizeBytes / BYTES_PER_MEGABYTE).toFixed(1)} MB`;
  }
  return `${Math.max(1, Math.ceil(sizeBytes / BYTES_PER_KILOBYTE))} KB`;
};

/** The responsive `sizes` attribute: the preview fills the content column, capped by viewport height and native width. */
const previewSizes = (width: number, ratio: number) => {
  const cap = `${width}px`;
  const mobile = `min(calc(100vw - 70px), ${(65 * ratio).toFixed(3)}vh, ${cap})`;
  const desktop = (rail: number) => {
    return `min(calc(min(calc(100vw - ${rail}px), 1320px) - clamp(28px, 4.2vw, 68px) - clamp(28px, 4.2vw, 68px) - 62px), ${(75 * ratio).toFixed(3)}vh, ${cap})`;
  };
  return `(max-width: 760px) ${mobile}, (max-width: 1100px) ${desktop(195)}, ${desktop(224)}`;
};

export const ResultView = (handle: Handle<ResultProps>) => {
  return () => {
    const { props } = handle;
    const format = formatName(props.mime);
    const size = formatSize(props.sizeBytes);
    const note = PROMPT_NOTES[props.prompt.source];
    const base = `/image/${props.draftId}/${props.requestId}`;
    const ratio = props.width / props.height;
    const sizes = previewSizes(props.width, ratio);
    return (
      <main class="workspace" id="main">
        <div class="page detail-page">
          <div class="page-topline">
            <a href={studioRoutes.generations.href()}>
              <span aria-hidden="true">←</span> Back to generations
            </a>
            <span class="private-label">
              <span aria-hidden="true" class="privacy-dot" />
              Private composition
            </span>
          </div>
          <header class="page-heading heading">
            <div>
              <p class="eyebrow">THE FINISHED FRAME</p>
              <h1>
                Your composition<span class="heading-dot">.</span>
              </h1>
              <p class="intro">Preview the full image, or save a copy.</p>
            </div>
            <a class="button button-primary download" download href={`/download/${props.draftId}/${props.requestId}`}>
              <svg aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" viewBox="0 0 24 24">
                <path d="M12 3v12m-4-4 4 4 4-4M4 16v4h16v-4" />
              </svg>
              Download {format}
            </a>
          </header>
          <figure>
            <div class="preview">
              <img
                alt="Your completed FLUX person composition"
                fetchpriority="high"
                height={props.height}
                sizes={sizes}
                src={previewImageUrl(base, 960)}
                srcset={previewSourceSet(base)}
                style={`--image-aspect: ${ratio.toFixed(6)}; --image-width: ${props.width}px`}
                width={props.width}
              />
            </div>
            <figcaption>
              <span class="image-credit">
                <span aria-hidden="true" class="privacy-dot" />
                BFL FLUX 3 Image
              </span>
              <span>
                {format} <span class="meta-separator">/</span> {size}
              </span>
            </figcaption>
          </figure>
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
              <p class="prompt-note">{note}</p>
              <pre class="prompt-text">{props.prompt.text || 'No prompt available.'}</pre>
            </div>
          </details>
          <details class="download-help">
            <summary>
              Saving on iPhone or iPad <span aria-hidden="true">↗</span>
            </summary>
            <p class="help">
              On iPhone or iPad, Download may open the system share sheet. Choose Save Image or Save to Files when available. You can also touch and hold the preview to see the image actions supported by your browser.
            </p>
          </details>
          <PageFooter />
        </div>
      </main>
    );
  };
};
