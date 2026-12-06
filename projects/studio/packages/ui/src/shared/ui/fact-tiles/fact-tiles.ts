import type { View } from '@effect/ui';
import type { Html } from '@effect/ui/html';
import { Schema } from 'effect';

import styles from '#src/shared/ui/fact-tiles/fact-tiles.module.css';

/**
 * The id of a section's title, which names the section.
 */
export const FactTilesIdSchema = Schema.NonEmptyString.pipe(Schema.brand('FactTilesId'));

/**
 * Props of {@link FactTiles}: the id of its title, which names the section, and the title's words.
 */
export interface FactTilesProps {
  readonly id: typeof FactTilesIdSchema.Type;
  readonly title: string;
}

/**
 * Options of {@link FactTiles}.
 */
export interface FactTilesOptions<Msg, Tiles extends View.Children<Msg>> {
  /**
   * The props of the section.
   */
  readonly props: FactTilesProps;
  /**
   * The tiles the section holds.
   */
  readonly view: Tiles;
}

/**
 * The section of facts under its title, as tiles two across: each a `FactTile`, so the facts of a sheet read at a
 * glance.
 */
export const FactTiles = <Msg, const Tiles extends View.Children<Msg>>(h: Html.H<Msg>, options: FactTilesOptions<Msg, Tiles>) => {
  const { id, title } = options.props;

  return h.section.attr('aria-labelledby', id).class(styles.facts).children(h.h2.attr('id', id).class(styles.label).children(title), h.dl.class(styles.list).children(options.view));
};
