import { Eyebrow } from '@studio/ui/components/eyebrow/eyebrow.tsx';
import { riseIn } from '@studio/ui/lib/motion.ts';
import { Array } from 'effect';
import type { Handle, RemixNode } from 'remix/component';

import type { EmptyListingCopy } from '#src/features/generations/model/listing-display.ts';
import { PageInset } from '#src/shared/ui/page-inset/page-inset.remix.tsx';

import styles from '#src/features/generations/ui/listing-empty-state/listing-empty-state.module.css';

/**
 * How many faded tiles the backdrop of an empty listing shows, three rows of three.
 */
const GHOST_TILES = 9;

/**
 * Props of {@link ListingEmptyState}: what the empty listing says, the icon of the listing, and the link onward, if
 * the listing has one.
 */
interface ListingEmptyStateProps {
  readonly action?: RemixNode;
  readonly copy: EmptyListingCopy;
  readonly icon: RemixNode;
}

/**
 * The faded grid of empty tiles behind an empty listing, the outline of what will fill it.
 */
const ListingEmptyStateGhosts = () => {
  return () => {
    return (
      <span aria-hidden="true" class={styles.ghosts}>
        {Array.makeBy(GHOST_TILES, (index) => {
          return <span class={styles.ghost} key={index} />;
        })}
      </span>
    );
  };
};

/**
 * The placeholder shown while a listing, such as the library, its favorites or the groups, is empty: the listing's
 * icon in a glowing glass lens over a faded grid of empty tiles, the note, the title, the explanation and the link
 * onward.
 */
export const ListingEmptyState = (handle: Handle<ListingEmptyStateProps>) => {
  return () => {
    const { action, copy, icon } = handle.props;

    return (
      <PageInset width="full">
        <section class={styles.empty} id="empty-state" mix={riseIn()}>
          <div class={styles.art}>
            <ListingEmptyStateGhosts />
            <span aria-hidden="true" class={styles.lens}>
              {icon}
            </span>
          </div>
          <Eyebrow class={styles.note} text={copy.note} />
          <h2 class={styles.title}>{copy.title}</h2>
          <p class={styles.text}>{copy.text}</p>
          {action}
        </section>
      </PageInset>
    );
  };
};
