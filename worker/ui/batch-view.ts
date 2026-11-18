import type { GroupItem } from '../shared/view-models.ts';
import { previewSourceSet } from '../shared/preview-images.ts';

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (text) node.textContent = text;
  return node;
}

/** Keep loaded images in place as other members progress. No HTML from prompts. */
export function createBatchView(
  root: HTMLElement,
  onDelete: (item: GroupItem) => void,
) {
  const cards = new Map<string, { node: HTMLElement; signature: string }>();
  return (items: readonly GroupItem[]) => {
    for (const item of items) {
      const signature = JSON.stringify([item.status, item.error, item.image_url]);
      const previous = cards.get(item.request_id);
      if (previous?.signature === signature) continue;
      const card = element('article', 'group-item');
      const heading = element('div', 'item-heading');
      heading.append(
        element('h2', '', `Image ${item.index}`),
        element('span', 'state-pill', item.status),
      );
      card.append(heading);
      const preview = element('div', 'item-preview');
      if (item.status === 'Ready' && item.image_url) {
        const image = element('img', '');
        image.alt = `Generated composition ${item.index}`;
        image.loading = 'lazy';
        image.decoding = 'async';
        image.sizes =
          'auto, (max-width: 760px) calc(100vw - 44px), (max-width: 1100px) calc((100vw - 300px) / 2), 500px';
        image.srcset = previewSourceSet(item.image_url, 'detail');
        image.src = item.image_url;
        image.addEventListener('error', () => {
          preview.textContent =
            'Preview unavailable. You can still download the original.';
        });
        preview.append(image);
      } else
        preview.textContent =
          item.error ||
          {
            Queued: 'Waiting to be submitted from your conversation.',
            Deleted: 'This image was deleted.',
            Unknown: 'Submission outcome is uncertain. Do not resubmit this item.',
          }[item.status] ||
          'Your image is being generated.';
      card.append(preview);
      const actions = element('div', 'item-actions');
      if (item.download_url) {
        const download = element('a', 'button button-primary', 'Download original');
        download.href = item.download_url;
        download.download = '';
        actions.append(download);
      }
      if (item.status !== 'Deleted' && item.status !== 'Queued') {
        const remove = element('button', 'text-button', 'Delete image');
        remove.setAttribute('aria-label', `Delete image ${item.index}`);
        remove.addEventListener('click', () => onDelete(item));
        actions.append(remove);
      }
      card.append(actions);
      if (previous) previous.node.replaceWith(card);
      else root.append(card);
      cards.set(item.request_id, { node: card, signature });
    }
  };
}
