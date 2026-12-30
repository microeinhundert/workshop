import type { Option } from 'effect';

/**
 * An artist as the Opening announces them.
 */
export interface AnnouncedArtist {
  /**
   * The name as it is written, on the wall too.
   */
  readonly name: string;
  /**
   * How the name is said, in a person's own words, none where nobody corrected it.
   */
  readonly sayAs: Option.Option<string>;
}
