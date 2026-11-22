import { useQuery } from '@studio/ui/binding/component-atoms.ts';
import { ButtonLink } from '@studio/ui/components/button/button.tsx';
import { PageHeading } from '@studio/ui/components/page-heading/page-heading.tsx';
import { Struct } from 'effect';
import type { Hydration } from 'effect/reactivity';
import { clientEntry, type Handle } from 'remix/component';

import { isEmptyCollection } from '#src/features/generations/model/gallery-display.ts';
import type { GalleryFilterSchema } from '#src/features/generations/model/gallery-views.ts';
import { DeletionFlow } from '#src/features/generations/ui/deletion-flow.tsx';
import { GalleryContent } from '#src/features/generations/ui/gallery-content.tsx';
import { GalleryEmptyState } from '#src/features/generations/ui/gallery-empty-state/gallery-empty-state.tsx';
import { favoritesQuery, type GalleryPosition, galleryQuery } from '#src/shared/rpc/studio-queries.ts';
import { studioClientEntry } from '#src/shared/ui/client-entry.ts';
import { PAGE_TOPLINE, PageFrame } from '#src/shared/ui/page-frame/page-frame.tsx';

/**
 * Where ChatGPT users install the Studio plugin, which creates new generations.
 */
const PLUGIN_URL = 'https://chatgpt.com/plugins/plugin_asdk_app_sites_b692168177b881918f6176d47a06e9e5';

/**
 * Props of {@link GalleryPage}: the position its page starts at, the filter of the generations it shows, if any, and
 * the query results the server loaded for it.
 */
interface GalleryProps {
  readonly filter?: typeof GalleryFilterSchema.Type;
  readonly hydration: readonly Hydration.DehydratedAtom[];
  readonly position: GalleryPosition;
}

/**
 * The query of the gallery page the props name: the favorites page under the favorites filter, otherwise the page of
 * all generations.
 */
const pageQuery = (props: GalleryProps) => {
  if (props.filter === 'favorites') {
    return favoritesQuery.atom(props.position);
  }

  return galleryQuery.atom(props.position);
};

/**
 * The heading of the library page, with the link to the Studio plugin in ChatGPT that creates new generations.
 */
const GalleryHeading = () => {
  return () => {
    return (
      <PageHeading eyebrow="THE COLLECTION" intro="Compositions, versions, and the ideas behind them." title="Your generations">
        <ButtonLink href={PLUGIN_URL} rel="noopener" target="_blank" variant="primary">
          Open in ChatGPT <span aria-hidden="true">↗</span>
        </ButtonLink>
      </PageHeading>
    );
  };
};

/**
 * The library page listing saved generations newest first, or the favorites newest favorite first, with paging and
 * delete confirmation; deleting a card or changing a favorite refreshes the page in place.
 */
const GalleryPage = (handle: Handle<GalleryProps>) => {
  const generations = useQuery(handle, pageQuery, Struct.get('hydration'));

  return () => {
    return (
      <DeletionFlow page="gallery">
        <PageFrame
          content={(page) => {
            return <GalleryContent filter={handle.props.filter} page={page} position={handle.props.position} />;
          }}
          empty={{
            placeholder: <GalleryEmptyState filter={handle.props.filter} />,
            when: isEmptyCollection,
          }}
          heading={<GalleryHeading />}
          result={generations()}
          topline={PAGE_TOPLINE.Section({
            privacy: 'Only visible to you',
            section: 'Library',
          })}
          width="library"
        />
      </DeletionFlow>
    );
  };
};

/**
 * The gallery page, hydrated in the browser from the Studio client bundle.
 */
export const Gallery = clientEntry(studioClientEntry('Gallery'), GalleryPage);
