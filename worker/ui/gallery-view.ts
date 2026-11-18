import type { GenerationCard } from '../shared/view-models.ts';
import { previewSourceSet, GALLERY_PREVIEW_SIZES } from '../shared/preview-images.ts';

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}
export function renderGalleryCards(
  grid: HTMLElement,
  items: readonly GenerationCard[],
  onDelete: (item: GenerationCard) => void,
) {
  grid.replaceChildren();
  for (const item of items) {
    const card = element('article');
    const preview = element(item.view_url ? 'a' : 'div', 'preview');
    if (item.view_url) {
      if (preview instanceof HTMLAnchorElement) preview.href = item.view_url;
      preview.setAttribute('aria-label', 'View composition');
      if (item.image_url) {
        const image = element('img');
        image.alt = 'Generated person composition';
        image.loading = 'lazy';
        image.decoding = 'async';
        image.sizes = GALLERY_PREVIEW_SIZES;
        image.srcset = previewSourceSet(item.image_url, 'gallery');
        image.src = item.image_url!;
        image.addEventListener('error', () =>
          preview.replaceChildren(
            element('span', 'preview-fallback', 'Preview unavailable'),
          ),
        );
        preview.append(image);
      } else preview.append(element('span', 'preview-fallback', item.status));
      if (item.kind === 'bulk')
        preview.append(element('span', 'group-count', `${item.count} images`));
    } else preview.append(element('span', 'preview-fallback', item.status));
    const body = element('div', 'body');
    const heading = element('div', 'card-heading');
    const state = element('span', 'state-pill', item.status);
    state.dataset.state =
      item.status === 'Ready'
        ? 'ready'
        : ['Pending', 'Reasoning', 'Generating', 'Submitting'].includes(item.status)
          ? 'pending'
          : 'error';
    heading.append(
      element(
        'h2',
        '',
        item.kind === 'bulk' ? 'Generation group' : 'Person composition',
      ),
      state,
    );
    body.append(heading);
    const time = element('time');
    if (item.created) {
      time.dateTime = item.created;
      time.textContent = new Date(item.created).toLocaleDateString(undefined, {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      });
    }
    body.append(time);
    if (item.kind === 'bulk')
      body.append(
        element('p', 'group-progress', `${item.counts.ready} of ${item.count} ready`),
      );
    body.append(
      element(
        'p',
        'prompt',
        item.prompt ? item.prompt.slice(0, 180) : 'No caption saved',
      ),
    );
    const actions = element('div', 'actions');
    if (item.view_url) {
      const view = element(
        'a',
        'view',
        item.kind === 'bulk' ? 'View group' : 'View composition',
      );
      view.href = item.view_url;
      actions.append(view);
    }
    const remove = element('button', 'delete');
    remove.setAttribute(
      'aria-label',
      `Delete ${item.kind === 'bulk' ? 'group' : 'generation'}${time.textContent ? ' from ' + time.textContent : ''}`,
    );
    remove.title = 'Delete generation';
    const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    icon.setAttribute('viewBox', '0 0 24 24');
    icon.setAttribute('fill', 'none');
    icon.setAttribute('stroke', 'currentColor');
    icon.setAttribute('stroke-width', '1.5');
    icon.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 10v7m4-7v7');
    icon.append(path);
    remove.append(icon);
    remove.addEventListener('click', () => onDelete(item));
    actions.append(remove);
    body.append(actions);
    card.append(preview, body);
    grid.append(card);
  }
}
