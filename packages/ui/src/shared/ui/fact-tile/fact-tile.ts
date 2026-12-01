import type { View } from '@effect/ui';
import type { Html } from '@effect/ui/html';

import styles from '#src/shared/ui/fact-tile/fact-tile.module.css';

/**
 * Options of {@link FactTile}: the fact's name as `props`, and its value, its `view`.
 */
export interface FactTileOptions<Msg, Value extends View.Children<Msg>> {
  readonly props: string;
  readonly view: Value;
}

/**
 * One fact as a tile, for a `FactTiles` section: its name over its value, which is cut short with an ellipsis rather
 * than wrapped.
 */
export const FactTile = <Msg, const Value extends View.Children<Msg>>(h: Html.H<Msg>, options: FactTileOptions<Msg, Value>) => {
  return h.div.class(styles.tile).children(h.dt.children(options.props), h.dd.children(options.view));
};
