import { type PlatformError, Stream } from 'effect';

/**
 * A file as it is sent: its bytes, which are read as they leave, and how many they are.
 */
export interface ServedFile {
  readonly bytes: Stream.Stream<Uint8Array, PlatformError.PlatformError>;
  readonly size: number;
}

/**
 * A file that is in memory already.
 */
export const servedBytes = (bytes: Uint8Array): ServedFile => {
  return {
    bytes: Stream.succeed(bytes),
    size: bytes.length,
  };
};
