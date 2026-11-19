// @vitest-environment happy-dom
import { describe, it } from '@effect/vitest';
import { Array, DateTime, Option } from 'effect';
import { createElement } from 'remix/component';
import { render } from 'remix/component/test';
import { expect, onTestFinished } from 'vite-plus/test';

import type { GalleryPageSchema } from '@/features/generations/model/gallery-views';
import type { GenerationStatusSchema } from '@/features/generations/model/generation-status';
import { Gallery } from '@/features/generations/ui/gallery';
import { IdentifierSchema } from '@/shared/model/identity';
import { galleryQuery } from '@/shared/rpc/studio-queries';

import card from '@/features/generations/ui/generation-card.module.css';
import pill from '@/shared/ui/state-pill.module.css';

/**
 * One page of the gallery.
 */
type GalleryPage = typeof GalleryPageSchema.Type;

/**
 * A saved single generation created on the given day.
 */
const entry = (requestId: string, created: string, status: typeof GenerationStatusSchema.Type = 'Ready') => {
  return { created: DateTime.makeUnsafe(created), draft_id: IdentifierSchema.make('draft'), input: { prompt: 'A saved composition' }, request_id: IdentifierSchema.make(requestId), resolution: '2k', status } as const;
};

/**
 * Renders the newest gallery page as the server seeded it, removed when the test finishes, also after a failed
 * assertion.
 */
const renderGallery = (page: GalleryPage) => {
  const view = render(createElement(Gallery, { hydration: galleryQuery.seed({}, page), position: {} }));
  onTestFinished(view.cleanup);

  return view;
};

/**
 * Text of every element matching a selector.
 */
const textsOf = (view: ReturnType<typeof render>, selector: string) => {
  return Array.map(Array.fromIterable(view.$$(selector)), (element) => {
    return element.textContent;
  });
};

describe('Gallery page', () => {
  it('shows one card per saved generation, newest first', () => {
    const view = renderGallery({ generations: [entry('earlier', '2026-11-15'), entry('later', '2026-11-18')], next_cursor: Option.none() });
    expect(textsOf(view, `.${card.date}`)).toStrictEqual(['18 Nov 2026', '15 Nov 2026']);
  });

  it('shows the saved status of each generation', () => {
    const view = renderGallery({ generations: [entry('job', '2026-11-18', 'Failed')], next_cursor: Option.none() });
    expect(textsOf(view, `.${pill.pill}`)).toStrictEqual(['Failed']);
  });

  it('links to the next page through its cursor when more generations exist', () => {
    const view = renderGallery({ generations: [entry('job', '2026-11-18')], next_cursor: Option.some('next') });
    expect(Option.fromNullOr(view.$('#more')?.getAttribute('href'))).toStrictEqual(Option.some('/generations?cursor=next'));
  });

  it('invites a first composition when nothing is saved', () => {
    const view = renderGallery({ generations: [], next_cursor: Option.none() });
    expect([view.$('#empty-state') !== null, view.$$('article').length]).toStrictEqual([true, 0]);
  });
});
