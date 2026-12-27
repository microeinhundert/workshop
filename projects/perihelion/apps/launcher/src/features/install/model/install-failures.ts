import { ServerOnlyCause } from '@microeinhundert/effect-kit';
import { Schema } from 'effect';

/**
 * This build of the Launcher does not say where the Stage is downloaded from.
 */
export class SourceUnknown extends Schema.TaggedError<
  SourceUnknown,
  {
    readonly brand: unique symbol;
  }
>()('SourceUnknown', {}) {}

/**
 * The source of the Stage did not answer, or stopped answering during the download. What has arrived is kept.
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
 * The Version list is not signed with the key this Launcher trusts, or is no list.
 */
export class VersionListUntrusted extends Schema.TaggedError<
  VersionListUntrusted,
  {
    readonly brand: unique symbol;
  }
>()('VersionListUntrusted', {
  cause: ServerOnlyCause,
}) {}

/**
 * The list has no Stage for this machine that speaks the Launcher's version of the Remote Control API.
 */
export class VersionMissing extends Schema.TaggedError<
  VersionMissing,
  {
    readonly brand: unique symbol;
  }
>()('VersionMissing', {}) {}

/**
 * The disk has less room than the download and the unpacked Stage need.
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
 * The Launcher cannot read or write its own folder.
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
 * Why the Stage could not be installed.
 */
export const InstallFailure = Schema.Union([SourceUnknown, SourceUnreachable, VersionListUntrusted, VersionMissing, DiskFull, ArchiveDamaged, LibraryUnusable]);

/**
 * Why the Stage could not be installed.
 */
export type InstallFailure = typeof InstallFailure.Type;
