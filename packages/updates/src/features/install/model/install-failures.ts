import { ServerOnlyCause } from '@microeinhundert/effect-kit';
import { Schema } from 'effect';

import { VersionListUntrusted } from '#src/features/version-list/model/source-failures.ts';

/**
 * The app was built without a source to download from.
 */
export class SourceUnknown extends Schema.TaggedError<
  SourceUnknown,
  {
    readonly brand: unique symbol;
  }
>()('SourceUnknown', {}) {}

/**
 * The source did not answer, or stopped answering during the download. What has arrived is kept.
 */
export class SourceUnreachable extends Schema.TaggedError<
  SourceUnreachable,
  {
    readonly brand: unique symbol;
  }
>()('SourceUnreachable', {
  cause: ServerOnlyCause,
}) {}

/**
 * The list has no Version that fits.
 */
export class VersionMissing extends Schema.TaggedError<
  VersionMissing,
  {
    readonly brand: unique symbol;
  }
>()('VersionMissing', {}) {}

/**
 * The disk has less room than the download and the unpacked Version need.
 */
export class DiskFull extends Schema.TaggedError<
  DiskFull,
  {
    readonly brand: unique symbol;
  }
>()('DiskFull', {
  /**
   * How many bytes have to be freed.
   */
  missing: Schema.Int,
}) {}

/**
 * The archive that arrived is not the one the list names, or cannot be unpacked. It is thrown away.
 */
export class ArchiveDamaged extends Schema.TaggedError<
  ArchiveDamaged,
  {
    readonly brand: unique symbol;
  }
>()('ArchiveDamaged', {
  cause: ServerOnlyCause,
}) {}

/**
 * The folder the Versions are kept in cannot be read or written, or an attempt crashed.
 */
export class LibraryUnusable extends Schema.TaggedError<
  LibraryUnusable,
  {
    readonly brand: unique symbol;
  }
>()('LibraryUnusable', {
  cause: ServerOnlyCause,
}) {}

/**
 * Why no Version could be installed.
 */
export const InstallFailure = Schema.Union([SourceUnknown, SourceUnreachable, VersionListUntrusted, VersionMissing, DiskFull, ArchiveDamaged, LibraryUnusable]);

/**
 * Why no Version could be installed.
 */
export type InstallFailure = typeof InstallFailure.Type;
