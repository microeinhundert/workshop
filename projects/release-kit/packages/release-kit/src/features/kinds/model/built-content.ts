import type { ByteSize, DateTime, Option } from 'effect';

/**
 * A file or link a release file is made of: its absolute path on disk, reached through
 * no link, and when it was last written, none where the disk keeps no such time.
 */
export interface BuiltPlace {
  readonly source: string;
  readonly written: Option.Option<DateTime.Utc>;
}

/**
 * A path of the configuration a release file is made of, the version filled in, with the files and links it holds.
 */
export interface BuiltEntry {
  readonly places: readonly BuiltPlace[];
  readonly shown: string;
}

/**
 * What a release file is made of as it lies in the workspace: its entries, and its bytes in all.
 */
export interface BuiltContent {
  readonly entries: readonly BuiltEntry[];
  readonly size: ByteSize.ByteSize;
}
