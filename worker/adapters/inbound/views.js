import { privatePage } from './responses.js';

export function galleryPage(template) {
  const nonce = crypto.randomUUID();
  return privatePage(template.replaceAll('__NONCE__', nonce), { nonce });
}

export function resultPage(template, ref, result) {
  const format =
    { 'image/png': 'PNG', 'image/jpeg': 'JPEG', 'image/webp': 'WebP' }[result.mime] ||
    'image';
  const size =
    result.size_bytes >= 1048576
      ? `${(result.size_bytes / 1048576).toFixed(1)} MB`
      : `${Math.max(1, Math.ceil(result.size_bytes / 1024))} KB`;
  return privatePage(
    template
      .replaceAll('__RESULT_PATH__', `${ref.draftId}/${ref.requestId}`)
      .replaceAll('__FORMAT__', format)
      .replaceAll('__SIZE__', size),
  );
}
