import type { Handle } from 'remix/component';
import type { PromptDetails } from '../shared/view-models.ts';
import { previewImageUrl, previewSourceSet } from '../shared/preview-images.ts';
import { PageFooter } from './layout.tsx';
import { studioRoutes } from './routes.ts';
export interface ResultProps {
  draftId: string;
  requestId: string;
  mime: string;
  sizeBytes: number;
  prompt: PromptDetails;
  width: number;
  height: number;
}
export function ResultView(handle: Handle<ResultProps>) {
  return () => {
    const p = handle.props;
    const format =
      (
        { 'image/png': 'PNG', 'image/jpeg': 'JPEG', 'image/webp': 'WebP' } as Record<
          string,
          string
        >
      )[p.mime] || 'image';
    const size =
      p.sizeBytes >= 1048576
        ? `${(p.sizeBytes / 1048576).toFixed(1)} MB`
        : `${Math.max(1, Math.ceil(p.sizeBytes / 1024))} KB`;
    const note = {
      submitted:
        'The exact prompt submitted for this version, including Studio’s reference labels and layout instructions.',
      reconstructed:
        'Reconstructed from this version’s saved prompt and layout. Older versions did not store the final submitted text.',
      saved:
        'Saved prompt for this version. The final submitted text is unavailable for this older version.',
      unavailable: 'This older version does not include a saved generation prompt.',
    }[p.prompt.source];
    const base = `/image/${p.draftId}/${p.requestId}`,
      ratio = p.width / p.height,
      cap = `${p.width}px`;
    const mobile = `min(calc(100vw - 70px), ${(65 * ratio).toFixed(3)}vh, ${cap})`;
    const desktop = (rail: number) =>
      `min(calc(min(calc(100vw - ${rail}px), 1320px) - clamp(28px, 4.2vw, 68px) - clamp(28px, 4.2vw, 68px) - 62px), ${(75 * ratio).toFixed(3)}vh, ${cap})`;
    const sizes = `(max-width: 760px) ${mobile}, (max-width: 1100px) ${desktop(195)}, ${desktop(224)}`;
    return (
      <main id="main" class="workspace">
        <div class="page detail-page">
          <div class="page-topline">
            <a href={studioRoutes.generations.href()}>
              <span aria-hidden="true">←</span> Back to generations
            </a>
            <span class="private-label">
              <span class="privacy-dot" aria-hidden="true" />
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
            <a
              class="button button-primary download"
              href={`/download/${p.draftId}/${p.requestId}`}
              download
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.6"
                aria-hidden="true"
              >
                <path d="M12 3v12m-4-4 4 4 4-4M4 16v4h16v-4" />
              </svg>
              Download {format}
            </a>
          </header>
          <figure>
            <div class="preview">
              <img
                src={previewImageUrl(base, 960)}
                srcset={previewSourceSet(base)}
                sizes={sizes}
                width={p.width}
                height={p.height}
                style={`--image-aspect: ${ratio.toFixed(6)}; --image-width: ${p.width}px`}
                alt="Your completed FLUX person composition"
                fetchpriority="high"
              />
            </div>
            <figcaption>
              <span class="image-credit">
                <span class="privacy-dot" aria-hidden="true" />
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
              <span class="disclosure" aria-hidden="true">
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
              On iPhone or iPad, Download may open the system share sheet. Choose Save
              Image or Save to Files when available. You can also touch and hold the
              preview to see the image actions supported by your browser.
            </p>
          </details>
          <PageFooter />
        </div>
      </main>
    );
  };
}
