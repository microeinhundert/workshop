import type { TimeSpan } from '@microeinhundert/owner-dashboard-documents';
import { Array, DateTime, type Option } from 'effect';

/**
 * When the owner is likely to be needed, and for what.
 */
export interface Appointment {
  readonly expected: TimeSpan;
  /**
   * What stands still until then.
   */
  readonly holds: Option.Option<string>;
  readonly title: string;
}

/**
 * The one that comes first.
 */
export const nextAppointment = (appointments: readonly Appointment[]): Option.Option<Appointment> => {
  return Array.head(
    Array.sortWith(
      appointments,
      ({ expected }) => {
        return expected.from;
      },
      DateTime.Order,
    ),
  );
};
