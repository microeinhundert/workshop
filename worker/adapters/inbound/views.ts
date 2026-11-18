import type { GenerationRef } from '../../domain/identity.ts';
import type { PromptDetails, Dimensions } from '../../domain/types.ts';
import { previewImageUrl, previewSourceSet } from '../../shared/preview-images.ts';
import { privatePage } from './responses.ts';

export function galleryPage(template: string) {
  const nonce = crypto.randomUUID();
  return privatePage(template.replaceAll('__NONCE__', nonce), { nonce });
}

function escapeText(value: string) {
  return value.replace(
    /[&<>"']/g,
    (character) =>
      (
        ({
          '&': '&amp;',
          '<': '&lt;',
          '>': '&gt;',
          '"': '&quot;',
          "'": '&#39;',
        }) as Record<string, string>
      )[character],
  );
}

export function resultPage(
  template: string,
  ref: GenerationRef,
  result: { mime: string; size_bytes: number },
  prompt: PromptDetails = { text: '', source: 'unavailable' },
  image: Dimensions = { width: 1024, height: 1024 },
) {
  const format =
    (
      { 'image/png': 'PNG', 'image/jpeg': 'JPEG', 'image/webp': 'WebP' } as Record<
        string,
        string
      >
    )[result.mime] || 'image';
  const size =
    result.size_bytes >= 1048576
      ? `${(result.size_bytes / 1048576).toFixed(1)} MB`
      : `${Math.max(1, Math.ceil(result.size_bytes / 1024))} KB`;
  const promptNote = {
    submitted:
      'The exact prompt submitted for this version, including Studio’s reference labels and layout instructions.',
    reconstructed:
      'Reconstructed from this version’s saved prompt and layout. Older versions did not store the final submitted text.',
    saved:
      'Saved prompt for this version. The final submitted text is unavailable for this older version.',
    unavailable: 'This older version does not include a saved generation prompt.',
  }[prompt.source];
  const base = `/image/${ref.draftId}/${ref.requestId}`;
  const ratio = image.width / image.height;
  const cap = `${image.width}px`;
  const mobile = `min(calc(100vw - 70px), ${(65 * ratio).toFixed(3)}vh, ${cap})`;
  const desktop = (rail: number) =>
    `min(calc(min(calc(100vw - ${rail}px), 1320px) - clamp(28px, 4.2vw, 68px) - clamp(28px, 4.2vw, 68px) - 62px), ${(75 * ratio).toFixed(3)}vh, ${cap})`;
  const sizes = `(max-width: 760px) ${mobile}, (max-width: 1100px) ${desktop(195)}, ${desktop(224)}`;
  return privatePage(
    template
      .replaceAll('__RESULT_PATH__', `${ref.draftId}/${ref.requestId}`)
      .replaceAll('__PREVIEW_SRC__', () => escapeText(previewImageUrl(base, 960)))
      .replaceAll('__PREVIEW_SRCSET__', () => escapeText(previewSourceSet(base)))
      .replaceAll('__PREVIEW_SIZES__', sizes)
      .replaceAll('__IMAGE_WIDTH__', String(image.width))
      .replaceAll('__IMAGE_HEIGHT__', String(image.height))
      .replaceAll('__IMAGE_RATIO__', ratio.toFixed(6))
      .replaceAll('__FORMAT__', format)
      .replaceAll('__SIZE__', size)
      .replaceAll('__PROMPT_NOTE__', promptNote)
      .replaceAll('__PROMPT_TEXT__', () =>
        escapeText(prompt.text || 'No prompt available.'),
      ),
  );
}

export function batchPage(template: string, ref: GenerationRef) {
  const nonce = crypto.randomUUID();
  return privatePage(
    template
      .replaceAll('__BATCH_DRAFT__', ref.draftId)
      .replaceAll('__BATCH_REQUEST__', ref.requestId)
      .replaceAll('__NONCE__', nonce),
    { nonce },
  );
}
