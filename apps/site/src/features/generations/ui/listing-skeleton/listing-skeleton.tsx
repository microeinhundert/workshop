import { Skeleton } from '@studio/ui/components/skeleton/skeleton.tsx';
import { Array, Match } from 'effect';
import type { Handle } from 'remix/component';

import { PageInset } from '#src/shared/ui/page-inset/page-inset.remix.tsx';
import { TileGrid } from '#src/shared/ui/tile-grid/tile-grid.remix.tsx';

import styles from '#src/features/generations/ui/listing-skeleton/listing-skeleton.module.css';

/**
 * What a listing lists: images in an edge-to-edge grid, or groups as folders with their titles.
 */
type ListingKind = 'folders' | 'images';

/**
 * How many image tiles the skeleton of an image listing shows, enough to fill a phone screen.
 */
const IMAGE_TILES = 24;

/**
 * How many folders the skeleton of the groups shows.
 */
const FOLDERS = 6;

/**
 * The skeleton of a listing of images: shimmering square tiles in the grid the loaded images take.
 */
const ListingSkeletonImages = () => {
  return () => {
    return (
      <TileGrid layout="images">
        {Array.makeBy(IMAGE_TILES, (index) => {
          return <Skeleton class={styles.image} form="block" key={index} />;
        })}
      </TileGrid>
    );
  };
};

/**
 * The skeleton of the groups: shimmering folders, each over a title line and a shorter summary line, in the grid the
 * loaded folders take.
 */
const ListingSkeletonFolders = () => {
  return () => {
    return (
      <PageInset width="full">
        <TileGrid layout="folders">
          {Array.makeBy(FOLDERS, (index) => {
            return (
              <div class={styles.folder} key={index}>
                <Skeleton class={styles.cover} form="block" />
                <span class={styles.caption}>
                  <Skeleton form="line" width="wide" />
                  <Skeleton form="line" width="half" />
                </span>
              </div>
            );
          })}
        </TileGrid>
      </PageInset>
    );
  };
};

/**
 * The skeleton a listing page shows under its head while its first page loads, in the form of what it lists.
 */
export const ListingSkeleton = (
  handle: Handle<{
    readonly kind: ListingKind;
  }>,
) => {
  return () => {
    return (
      <div aria-hidden="true" class={styles.skeleton}>
        {Match.value(handle.props.kind).pipe(
          Match.when('folders', () => {
            return <ListingSkeletonFolders />;
          }),
          Match.when('images', () => {
            return <ListingSkeletonImages />;
          }),
          Match.exhaustive,
        )}
      </div>
    );
  };
};
