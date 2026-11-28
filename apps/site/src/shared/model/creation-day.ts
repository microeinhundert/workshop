import { DateTime } from 'effect';

/**
 * How a creation day reads: the day of the month, the short month and the year, told in UTC. The formatter is built
 * once, since building one resolves its locale and zone and costs far more than formatting with it.
 */
const DAY_FORMAT = new Intl.DateTimeFormat('en-US', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
  year: 'numeric',
});

/**
 * The day something was made, as an image's section, its viewer title and a group's page and folder read it.
 */
export const creationDay = (created: DateTime.Utc) => {
  return DateTime.formatIntl(created, DAY_FORMAT);
};
