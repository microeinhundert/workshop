import { privatePage } from './responses.js';

export function galleryPage(template) {
  const nonce = crypto.randomUUID();
  return privatePage(template.replaceAll('__NONCE__', nonce), { nonce });
}

function escapeText(value) {
  return value.replace(
    /[&<>"']/g,
    (character) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[
        character
      ],
  );
}

export function resultPage(
  template,
  ref,
  result,
  prompt = { text: '', source: 'unavailable' },
) {
  const format =
    { 'image/png': 'PNG', 'image/jpeg': 'JPEG', 'image/webp': 'WebP' }[result.mime] ||
    'image';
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
  return privatePage(
    template
      .replaceAll('__RESULT_PATH__', `${ref.draftId}/${ref.requestId}`)
      .replaceAll('__FORMAT__', format)
      .replaceAll('__SIZE__', size)
      .replaceAll('__PROMPT_NOTE__', promptNote)
      .replaceAll('__PROMPT_TEXT__', () =>
        escapeText(prompt.text || 'No prompt available.'),
      ),
  );
}
