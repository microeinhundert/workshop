import { HtmlLocator } from '@effect/ui/html/testing';
import { Locator } from '@effect/ui/testing';

import styles from '#src/features/snapshots/ui/snapshot-tile/snapshot-tile.module.css';

/**
 * The badge that names the source of a snapshot's tile, found in the tile's group by the snapshot's title.
 */
export const tileSourceOf = (title: string) => {
  return Locator.inside(
    HtmlLocator.role('group', {
      name: title,
    }),
    Locator.attr('class', styles.source),
  );
};
