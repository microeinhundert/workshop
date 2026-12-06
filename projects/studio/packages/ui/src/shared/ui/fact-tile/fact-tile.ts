import type { View } from '@effect/ui';
import type { Html } from '@effect/ui/html';

import styles from '#src/shared/ui/fact-tile/fact-tile.module.css';

/**
 * Options of {@link FactTile}.
 */
export interface FactTileOptions<Msg, Value extends View.Children<Msg>> {
  /**
   * The name of the fact.
   */
  readonly props: string;
  /**
   * The value of the fact.
   */
  readonly view: Value;
}

/**
 * Options of {@link FactTileMarked}.
 */
export interface FactTileMarkedOptions<Msg, Mark extends View.Children<Msg>> {
  /**
   * The words of the value.
   */
  readonly props: string;
  /**
   * The mark before the words.
   */
  readonly view: Mark;
}

/**
 * One fact as a tile, for a `FactTiles` section: its name over its value, which is cut short with an ellipsis rather
 * than wrapped.
 */
export const FactTile = <Msg, const Value extends View.Children<Msg>>(h: Html.H<Msg>, options: FactTileOptions<Msg, Value>) => {
  return h.div.class(styles.tile).children(h.dt.children(options.props), h.dd.children(options.view));
};

/**
 * The value of a {@link FactTile} led by a mark, such as a provider's glyph or a status dot: the mark keeps its size
 * and the words are cut short with an ellipsis.
 */
export const FactTileMarked = <Msg, const Mark extends View.Children<Msg>>(h: Html.H<Msg>, options: FactTileMarkedOptions<Msg, Mark>) => {
  return h.span.class(styles.marked).children(options.view, h.span.children(options.props));
};
