import type { Schema } from 'effect';

import type { InnerPath, Version } from '#src/features/version-list/model/version.ts';

/**
 * What a product's Version says beside what every {@link Version} does.
 */
type ProductFields<Listed extends Version> = Omit<Listed, keyof Version>;

/**
 * What is known of a Version before its archive is looked at.
 */
export type NamedVersion<Listed extends Version> = Pick<Version, 'platform' | 'version'> & ProductFields<Listed>;

/**
 * A product that has Versions, as its owner describes it: everything this package has to know of it.
 */
export interface Product<Listed extends Version> {
  /**
   * The program inside the unpacked archive that starts a Version. An archive without it is refused.
   */
  readonly executableOf: (version: NamedVersion<Listed>) => InnerPath;
  /**
   * What tells the product from every other one, in the way of a bundle identifier: `com.example.viewer`. Every list
   * names it, and an app refuses a list that names another, so it never changes.
   */
  readonly identifier: string;
  /**
   * What the Version list says of a Version: {@link Version}, with the product's own fields where it has any.
   */
  readonly version: Schema.Codec<Listed, unknown>;
}
