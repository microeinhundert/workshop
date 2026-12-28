import { Function, Schema, Struct } from 'effect';

import type { NamedVersion, Product } from '#src/features/version-list/model/product.ts';
import { InnerPath, Version } from '#src/features/version-list/model/version.ts';

/**
 * The number of a system of the Mac, such as `13.0`.
 */
export const SystemVersion = Schema.String.check(
  Schema.isPattern(/^\d+(?:\.\d+){0,2}$/u, {
    expected: 'the number of a macOS such as 13.0',
  }),
);

/**
 * One Version of an app of macOS that can be downloaded.
 */
export const MacAppVersion = Version.mapFields(
  Struct.assign({
    /**
     * The code hash of the app, by which a Mac knows an app without a certificate again.
     */
    cdhash: Schema.String.check(Schema.isPattern(/^[0-9a-f]{40}$/u)),
    /**
     * The oldest macOS the app runs on.
     */
    minimumSystem: SystemVersion,
  }),
);

/**
 * One Version of an app of macOS that can be downloaded.
 */
export type MacAppVersion = typeof MacAppVersion.Type;

/**
 * What a person says of an app of macOS that is to be signed. Its code hash is read off the app.
 */
export type NamedAppVersion = Omit<NamedVersion<MacAppVersion>, 'cdhash'>;

/**
 * A product that is an app of macOS, whose archive holds the app alone.
 */
export interface MacAppProduct extends Product<MacAppVersion> {
  /**
   * The name of the app's folder: `Viewer.app`.
   */
  readonly bundle: string;
  /**
   * The program inside the unpacked archive that the Mac starts as the app opens.
   */
  readonly executable: InnerPath;
}

/**
 * What is said of an app of macOS to make a product of it.
 */
interface MacApp {
  /**
   * The bundle identifier of the app, which never changes: a person's settings and permissions hang on it, and every
   * list names it.
   */
  readonly identifier: string;
  /**
   * What the app and its program are called.
   */
  readonly name: string;
}

/**
 * Describes an app of macOS as a product.
 */
export const macAppProduct = ({ identifier, name }: MacApp): MacAppProduct => {
  const bundle = `${name}.app`;
  const executable = InnerPath.make(`${bundle}/Contents/MacOS/${name}`);

  return {
    bundle,
    executable,
    executableOf: Function.constant(executable),
    identifier,
    version: MacAppVersion,
  };
};
