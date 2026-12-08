import { Subscription } from '@effect/ui';
import { DateTime, Effect, Option, Schema, Stream } from 'effect';

/**
 * The name of the Subscription through which a page learns the viewer's time zone.
 */
export const VIEWER_ZONE_SUBSCRIPTION = 'ViewerZone';

/**
 * The viewer's time zone as a page's Model holds it: none until the browser told it, so the server and the browser's
 * first render tell every date the same way, in UTC, and the dates move to the viewer's zone once it is known.
 */
export const ViewerZoneSchema = Schema.Option(Schema.TimeZone);

/**
 * The viewer's time zone as one message, once, read from the `DateTime.CurrentTimeZone` service: the browser entry
 * provides the browser's own zone (`DateTime.layerCurrentZoneLocal`) and a test the zone it names. Subscriptions never
 * run on the server, so the zone is known in the browser only, after the page was hydrated.
 */
export const viewerZone = <Msg>(resolved: (zone: DateTime.TimeZone) => Msg) => {
  return Subscription.make(VIEWER_ZONE_SUBSCRIPTION, Stream.fromEffect(Effect.map(DateTime.CurrentTimeZone, resolved)));
};

/**
 * The change of a page's Model once the browser told the viewer's time zone.
 */
export const knownZone = (zone: DateTime.TimeZone) => {
  return {
    zone: Option.some(zone),
  };
};
