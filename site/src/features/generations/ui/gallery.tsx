import { Struct } from 'effect';
import type { Hydration } from 'effect/reactivity';
import { clientEntry, type Handle } from 'remix/component';

import { isEmptyCollection } from '@/features/generations/model/gallery-display';
import { DeletionFlow } from '@/features/generations/ui/deletion-flow';
import { GalleryContent } from '@/features/generations/ui/gallery-content';
import { GalleryEmptyState } from '@/features/generations/ui/gallery-empty-state';
import { type GalleryPosition, galleryQuery } from '@/shared/rpc/studio-queries';
import { ButtonLink } from '@/shared/ui/button';
import { studioClientEntry } from '@/shared/ui/client-entry';
import { useQuery } from '@/shared/ui/component-atoms';
import { PAGE_TOPLINE, PageFrame } from '@/shared/ui/page-frame';
import { PageHeading } from '@/shared/ui/page-heading';

/**
 * Where ChatGPT users install the Studio plugin, which creates new generations.
 */
const PLUGIN_URL = 'https://chatgpt.com/plugins/plugin_asdk_app_sites_b692168177b881918f6176d47a06e9e5';

/**
 * Props of {@link GalleryPage}: the position its page starts at and the query results the server loaded for it.
 */
interface GalleryProps {
  readonly hydration: readonly Hydration.DehydratedAtom[];
  readonly position: GalleryPosition;
}

/**
 * The query of the gallery page the props name.
 */
const pageQuery = (props: GalleryProps) => {
  return galleryQuery.atom(props.position);
};

/**
 * The library page listing saved generations newest first, with paging and delete confirmation; deleting a card
 * refreshes the page in place.
 */
const GalleryPage = (handle: Handle<GalleryProps>) => {
  const generations = useQuery(handle, pageQuery, Struct.get('hydration'));

  return () => {
    return (
      <DeletionFlow page="gallery">
        <PageFrame
          content={(page) => {
            return <GalleryContent page={page} position={handle.props.position} />;
          }}
          empty={{ placeholder: <GalleryEmptyState />, when: isEmptyCollection }}
          heading={
            <PageHeading eyebrow="THE COLLECTION" intro="Compositions, versions, and the ideas behind them." title="Your generations">
              <ButtonLink href={PLUGIN_URL} rel="noopener" target="_blank" variant="primary">
                Open in ChatGPT <span aria-hidden="true">↗</span>
              </ButtonLink>
            </PageHeading>
          }
          result={generations()}
          topline={PAGE_TOPLINE.Section({ privacy: 'Only visible to you', section: 'Library' })}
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
