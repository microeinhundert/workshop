import { Context, Duration, Layer } from 'effect';

import { fairPermitLine } from '#src/shared/lib/fair-permit-line.ts';

/**
 * How long a request waits for the codec work of other requests before it gives up.
 */
const MAX_PERMIT_WAIT = Duration.seconds(10);

/**
 * How often a waiting request checks whether the permit is free again.
 */
const PERMIT_CHECK_INTERVAL = Duration.millis(50);

/**
 * The longest a request spends under the permit on I/O: the cache check and the read of the whole original, which the
 * caller bounds with this duration. The largest original is 48 MiB, so five seconds allows a read at about 10 MiB/s,
 * far below what R2 serves within a data center, while a stalled read still frees the permit within the wait of the
 * requests behind it.
 */
export const MAX_PERMIT_IO = Duration.seconds(5);

/**
 * The longest codec work a request runs once it holds the permit: the default CPU time a Workers request may use, past
 * which the platform ends the request and its work with it. After the timed I/O step ({@link MAX_PERMIT_IO}) only CPU
 * work runs under the permit (decode, transform and encode of bytes already in memory); every write of storage
 * happens outside it. CPU time is not wall time, since awaits interleave the CPU work of other requests, so the
 * ticket age below assumes that the wall time of the work stays within this bound.
 */
const MAX_CODEC_WORK = Duration.seconds(30);

/**
 * The age past which a ticket no longer holds its place in line. A request that is still running has given up waiting
 * or finished its work by then: it waits {@link MAX_PERMIT_WAIT} and at most one more {@link PERMIT_CHECK_INTERVAL},
 * then spends at most {@link MAX_PERMIT_IO} on I/O and works at most {@link MAX_CODEC_WORK}. A ticket that old belongs
 * to a request whose fiber stopped running without leaving the line, such as one workerd dropped, and would otherwise
 * block every later request.
 */
export const STALE_TICKET_AGE = Duration.sum(Duration.sum(Duration.sum(MAX_PERMIT_WAIT, PERMIT_CHECK_INTERVAL), MAX_PERMIT_IO), MAX_CODEC_WORK);

/**
 * Builds the codec permit: a fair line of one permit with the codec's wait, check interval and stale age.
 */
const make = fairPermitLine({
  checkInterval: PERMIT_CHECK_INTERVAL,
  maxWait: MAX_PERMIT_WAIT,
  permits: 1,
  staleAge: STALE_TICKET_AGE,
});

/**
 * The permit that admits one image decoder or renderer at a time. Codecs hold whole bitmaps in memory, so running them
 * one by one keeps the aggregate within the Worker limit; the application layer builds the permit once per isolate,
 * and every request shares it through the application's memo map.
 *
 * It is a one-permit {@link fairPermitLine}; `withPermit(busy)` runs codec work under it. Under it runs a timed
 * cache check and read of the original ({@link MAX_PERMIT_IO}, which the caller bounds), then CPU-only work bounded by
 * the Workers CPU limit ({@link MAX_CODEC_WORK}); a caller writes storage outside it, and a request that waited checks
 * the cache again once it holds the permit, so it does not render what another request cached meanwhile. A request
 * that waits {@link MAX_PERMIT_WAIT} without reaching the head of the line fails with the caller's `busy` failure.
 */
export class CodecPermit extends Context.Service<CodecPermit>()('@microeinhundert/studio-site/shared/api/image-codec-permit/CodecPermit', {
  make,
}) {
  static readonly layer = Layer.effect(this, this.make);
}
