import { DateTime } from 'effect';
import { Atom } from 'effect/reactivity';
import { type Handle, on } from 'remix/component';

import { cardState, cardTitle, createdDate, deleteLabel, promptPreview, viewLabel } from '@/features/generations/model/gallery-display';
import type { GenerationCardSchema } from '@/features/generations/model/gallery-views';
import { GALLERY_PREVIEW_SIZES, previewSourceSet } from '@/shared/lib/preview-images';
import { useState } from '@/shared/ui/component-atoms';
import { action } from '@/shared/ui/component-effects';

/**
 * A gallery card: one generation, or a group of them.
 */
type GenerationCard = typeof GenerationCardSchema.Type;

/**
 * Props of one gallery card: the generation or group it shows and what deleting it asks for.
 */
interface GenerationCardProps {
  readonly item: GenerationCard;
  readonly onDelete: (item: GenerationCard) => void;
}

/**
 * The card's preview image, or a text fallback when there is no image or it failed to load.
 */
const cardImage = (item: GenerationCard, unavailable: boolean, onError: () => void) => {
  if (unavailable) {
    return <span class="preview-fallback">Preview unavailable</span>;
  }

  if (item.image_url === undefined) {
    return <span class="preview-fallback">{item.status}</span>;
  }

  return <img alt="Generated person composition" decoding="async" loading="lazy" mix={on('error', onError)} sizes={GALLERY_PREVIEW_SIZES} src={item.image_url} srcset={previewSourceSet(item.image_url, 'gallery')} />;
};

/**
 * Wraps the card preview in a link to the composition when the card has a view page.
 */
const cardPreview = (item: GenerationCard, preview: JSX.Element) => {
  if (item.view_url === undefined) {
    return <div class="preview">{preview}</div>;
  }

  return (
    <a aria-label="View composition" class="preview" data-rmx-prefetch="intent" href={item.view_url}>
      {preview}
    </a>
  );
};

/**
 * How many images of a group are ready; single generations show nothing.
 */
const groupProgress = (item: GenerationCard) => {
  if (item.kind !== 'bulk') {
    return null;
  }

  return (
    <p class="group-progress">
      {item.counts.ready} of {item.count} ready
    </p>
  );
};

/**
 * The card's view link and delete button.
 */
const cardActions = (handle: Handle<GenerationCardProps>) => {
  const { item } = handle.props;

  return (
    <div class="actions">
      {item.view_url !== undefined && (
        <a class="view" data-rmx-prefetch="intent" href={item.view_url}>
          {viewLabel(item)}
        </a>
      )}
      <button
        aria-label={deleteLabel(item)}
        class="delete"
        mix={on('click', () => {
          handle.props.onDelete(item);
        })}
        title="Delete generation"
        type="button"
      >
        <svg aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" viewBox="0 0 24 24">
          <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 10v7m4-7v7" />
        </svg>
      </button>
    </div>
  );
};

/**
 * The card's text: title, status, date, group progress, prompt excerpt and actions.
 */
const cardBody = (handle: Handle<GenerationCardProps>) => {
  const { item } = handle.props;

  return (
    <div class="body">
      <div class="card-heading">
        <h2>{cardTitle(item)}</h2>
        <span class="state-pill" data-state={cardState(item)}>
          {item.status}
        </span>
      </div>
      <time dateTime={DateTime.formatIso(item.created)}>{createdDate(item)}</time>
      {groupProgress(item)}
      <p class="prompt">{promptPreview(item)}</p>
      {cardActions(handle)}
    </div>
  );
};

/**
 * One gallery card for a generation or group, falling back to text when its preview fails to load.
 */
export const GenerationCardView = (handle: Handle<GenerationCardProps>) => {
  const unavailable = useState(handle, false);

  const markUnavailable = action(handle, () => {
    return Atom.set(unavailable.atom, true);
  });

  return () => {
    const { item } = handle.props;

    const preview = (
      <>
        {cardImage(item, unavailable.read(), markUnavailable)}
        {item.kind === 'bulk' && <span class="group-count">{item.count} images</span>}
      </>
    );

    return (
      <article>
        <>{cardPreview(item, preview)}</>
        {cardBody(handle)}
      </article>
    );
  };
};
