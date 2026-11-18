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

export function ResultView(handle: Handle<ResultProps>) {
  return () => {
    const p = handle.props;
    const format = ({ 'image/jpeg': 'JPEG', 'image/png': 'PNG', 'image/webp': 'WebP' } as Record<string, string>)[p.mime] || 'image';
    const size = p.sizeBytes >= 1_048_576 ? `${(p.sizeBytes / 1_048_576).toFixed(1)} MB` : `${Math.max(1, Math.ceil(p.sizeBytes / 1024))} KB`;
    const note = {
      reconstructed: 'Reconstructed from this version’s saved prompt and layout. Older versions did not store the final submitted text.',
      saved: 'Saved prompt for this version. The final submitted text is unavailable for this older version.',
      submitted: 'The exact prompt submitted for this version, including Studio’s reference labels and layout instructions.',
      unavailable: 'This older version does not include a saved generation prompt.',
    }[p.prompt.source];
    const base = `/image/${p.draftId}/${p.requestId}`;
    const ratio = p.width / p.height;
    const cap = `${p.width}px`;
    const mobile = `min(calc(100vw - 70px), ${(65 * ratio).toFixed(3)}vh, ${cap})`;
    const desktop = (rail: number) => {
      return `min(calc(min(calc(100vw - ${rail}px), 1320px) - clamp(28px, 4.2vw, 68px) - clamp(28px, 4.2vw, 68px) - 62px), ${(75 * ratio).toFixed(3)}vh, ${cap})`;
    };
    const sizes = `(max-width: 760px) ${mobile}, (max-width: 1100px) ${desktop(195)}, ${desktop(224)}`;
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
            <a class="button button-primary download" download href={`/download/${p.draftId}/${p.requestId}`}>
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
                height={p.height}
                sizes={sizes}
                src={previewImageUrl(base, 960)}
                srcset={previewSourceSet(base)}
                style={`--image-aspect: ${ratio.toFixed(6)}; --image-width: ${p.width}px`}
                width={p.width}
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
              <pre class="prompt-text">{p.prompt.text || 'No prompt available.'}</pre>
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
}
