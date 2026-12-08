import { DateTime, Option } from 'effect';

/**
 * The time zone named `name`, which must be a zone of the IANA database.
 */
const named = (name: string) => {
  return Option.getOrThrowWith(DateTime.zoneMakeNamed(name), () => {
    return new Error(`Unknown time zone ${name}`);
  });
};

/**
 * The time zone of a viewer in New York, whose evening is the next day in UTC.
 */
export const NEW_YORK = named('America/New_York');

/**
 * The time zone of a viewer in Tokyo, whose morning is the next day in New York.
 */
export const TOKYO = named('Asia/Tokyo');

/**
 * The `DateTime.CurrentTimeZone` the browser entry provides from the browser's own clock, here a viewer in UTC, which is
 * how the server tells dates, so a test that is not about the zone reads the same dates before and after the page
 * learns it.
 */
export const viewerInUtc = DateTime.layerCurrentZone(named('UTC'));
