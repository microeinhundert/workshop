import { bannedMembersRule } from '../../shared/lib/banned-members.ts';

/**
 * Bans `Stream.mkUint8Array`, `Stream.mkArrayBuffer` and `Stream.mkString`, which hold a whole stream in memory whatever
 * its length; a Worker reads a body into memory only through the bounded readers of `src/shared/api/byte-stream.ts`,
 * which cut the transfer off at a size limit. The Site enables the rule; the bounded readers themselves are exempt.
 */
export const noUnboundedByteBuffer = bannedMembersRule({
  description: 'Disallow buffering a whole stream without a size limit; read it with a bounded reader.',
  members: ['Stream.mkUint8Array', 'Stream.mkArrayBuffer', 'Stream.mkString'],
  message: 'Read a body into memory with `readBounded` or `readDownload` of `#src/shared/api/byte-stream.ts` and `#src/shared/api/bounded-download.ts`, which cut the transfer off at a size limit, not with an unbounded `Stream.mk…` buffer.',
  messageId: 'unboundedByteBuffer',
});
