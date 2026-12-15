import { LookupTable } from '@microeinhundert/effect-kit';
import { DateTime, Function, MutableHashMap, Option } from 'effect';

/**
 * The zone a moment is told in until the viewer's own is known: the one the server renders the page in.
 */
const SERVER_ZONE = 'UTC';

/**
 * Which format a formatter is for: the day alone, or the moment.
 */
type FormatName = 'day' | 'moment';

/**
 * The formats a day and a moment are told in: the day alone, or the day with the time of day and the zone's name.
 */
const FORMATS = LookupTable.make<FormatName, Intl.DateTimeFormatOptions>({
  day: {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  },
  moment: {
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    month: 'short',
    timeZoneName: 'short',
    year: 'numeric',
  },
});

/**
 * The formatters built so far by the format and the zone they are for, since building one costs far more than
 * formatting with it and a page formats every image it lists.
 */
const formatters = MutableHashMap.empty<string, Intl.DateTimeFormat>();

/**
 * The formatter of a format in a zone (UTC while none is known), built the first time it is asked for.
 */
const formatterOf = (name: FormatName, zone: Option.Option<DateTime.TimeZone>) => {
  const zoneId = Option.match(zone, {
    onNone: Function.constant(SERVER_ZONE),
    onSome: DateTime.zoneToString,
  });

  const key = `${name}|${zoneId}`;

  return Option.getOrElse(MutableHashMap.get(formatters, key), () => {
    const built = new Intl.DateTimeFormat('en-US', {
      ...FORMATS.get(name),
      timeZone: zoneId,
    });

    MutableHashMap.set(formatters, key, built);

    return built;
  });
};

/**
 * The day something was made in the viewer's zone, or in UTC while that zone is not known, which is how the server
 * renders it.
 */
export const localDay = (created: DateTime.Utc, zone: Option.Option<DateTime.TimeZone>) => {
  return DateTime.formatIntl(created, formatterOf('day', zone));
};

/**
 * The day something was made, as an image's section, its viewer title and a group's page and folder read it.
 */
export const creationDay = (created: DateTime.Utc) => {
  return localDay(created, Option.none());
};

/**
 * The moment something was made, its day and time of day, in the viewer's zone, naming the zone; in UTC while that zone
 * is not known.
 */
export const localMoment = (created: DateTime.Utc, zone: Option.Option<DateTime.TimeZone>) => {
  return DateTime.formatIntl(created, formatterOf('moment', zone));
};
