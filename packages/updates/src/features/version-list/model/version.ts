import { Result, Schema, SemVer } from 'effect';

/**
 * A path inside a folder: names joined by `/`, none of which leaves the folder.
 */
export const InnerPath = Schema.String.check(Schema.isPattern(/^(?!\.{1,2}(?:\/|$))[^/\\]+(?:\/(?!\.{1,2}(?:\/|$))[^/\\]+)*$/u)).pipe(Schema.brand('InnerPath'));

/**
 * A path inside a folder.
 */
export type InnerPath = typeof InnerPath.Type;

/**
 * The number that names a Version, by the rules of Semantic Versioning, which name a folder safely too.
 */
export const VersionNumber = Schema.String.check(
  Schema.makeFilter((text) => {
    return Result.isSuccess(SemVer.parse(text)) || 'a version such as 1.4.0';
  }),
).pipe(Schema.brand('VersionNumber'));

/**
 * The number that names a Version.
 */
export type VersionNumber = typeof VersionNumber.Type;

/**
 * A number of bytes.
 */
const ByteCount = Schema.Int.check(Schema.isGreaterThan(0));

/**
 * The kind of machine a Version runs on, as Node names its platform and processor.
 */
export const Platform = Schema.String.pipe(Schema.brand('Platform'));

/**
 * The kind of machine a Version runs on.
 */
export type Platform = typeof Platform.Type;

/**
 * One Version that can be downloaded, with what the Version list says of it whatever the product is. A product adds
 * fields of its own with `Version.mapFields(Struct.assign({ … }))`.
 */
export const Version = Schema.Struct({
  /**
   * The address of the archive: a full one, or one from the address of the list.
   */
  archive: Schema.NonEmptyString,
  platform: Platform,
  /**
   * The SHA-256 of the archive, in hexadecimal digits.
   */
  sha256: Schema.String.check(Schema.isPattern(/^[0-9a-f]{64}$/u)),
  /**
   * The size of the archive.
   */
  size: ByteCount,
  /**
   * The size of what the archive holds.
   */
  unpackedSize: ByteCount,
  version: VersionNumber,
});

/**
 * One Version that can be downloaded.
 */
export type Version = typeof Version.Type;
