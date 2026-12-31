import { Array, type DateTime, Number, Option, String } from 'effect';
import type { PropsWithChildren, ReactElement } from 'react';

import type { Appointment } from '#src/features/overview/model/appointment.ts';
import type { Status } from '#src/features/overview/model/status.ts';
import { spanWords } from '#src/shared/model/time-span.ts';
import { holdsWords } from '#src/shared/model/wording.ts';

import '#src/features/overview/ui/glance.css';

/**
 * Props of {@link Fact}.
 */
interface FactProps extends PropsWithChildren {
  readonly figure: string;
  readonly label: string;
}

/**
 * Props of {@link Glance}: what is known, and the time where the reader is.
 */
interface GlanceProps {
  readonly appointment: Option.Option<Appointment>;
  readonly now: DateTime.Zoned;
  readonly status: Option.Option<Status>;
}

/**
 * One figure under its label, and what explains it.
 */
const Fact = ({ children, figure, label }: FactProps) => {
  return (
    <div>
      <dt className="glance-label">{label}</dt>
      <dd className="glance-figure">{figure}</dd>
      {children}
    </div>
  );
};

/**
 * What explains a figure.
 */
const Explanation = ({ children }: PropsWithChildren) => {
  return <dd className="glance-explanation">{children}</dd>;
};

/**
 * What the owner is needed for next, and when.
 */
const NextAppointment = ({ appointment: { expected, holds, title }, now }: { readonly appointment: Appointment; readonly now: DateTime.Zoned }) => {
  return (
    <Fact figure={String.capitalize(spanWords(expected, now))} label="You are needed next">
      <Explanation>
        {title}.{Option.isSome(holds) && ` ${holdsWords(holds.value)}`}
      </Explanation>
    </Fact>
  );
};

/**
 * Props of {@link Budget}.
 */
interface BudgetProps {
  /**
   * How much is used, and what there is to say about it.
   */
  readonly usage: Option.Option.Value<Status['usage']>;
}

/**
 * How much of the weekly budget is used, in words and as a bar, which says nothing more.
 */
const Budget = ({ usage: { note, percent } }: BudgetProps) => {
  return (
    <Fact figure={`${percent}% used`} label="Weekly budget">
      <Explanation>
        <span aria-hidden="true" className="glance-meter">
          <span
            className="glance-meter-filling"
            style={{
              inlineSize: `${Number.min(100, percent)}%`,
            }}
          />
        </span>
        {Option.getOrNull(note)}
      </Explanation>
    </Fact>
  );
};

/**
 * The figures below the header, each where it is known.
 */
export const Glance = ({ appointment, now, status }: GlanceProps): null | ReactElement => {
  const line = Option.flatMap(status, ({ line: planned }) => {
    return planned;
  });

  const usage = Option.flatMap(status, ({ usage: used }) => {
    return used;
  });

  if (!Array.some<Option.Option<unknown>>([appointment, line, usage], Option.isSome)) {
    return null;
  }

  return (
    <section aria-label="At a glance" className="glance">
      <dl className="glance-facts">
        {Option.isSome(appointment) && <NextAppointment appointment={appointment.value} now={now} />}
        {Option.isSome(line) && (
          <Fact figure={String.capitalize(spanWords(line.value, now))} label="The whole line is done">
            {Option.isSome(line.value.note) && <Explanation>{line.value.note.value}</Explanation>}
          </Fact>
        )}
        {Option.isSome(usage) && <Budget usage={usage.value} />}
      </dl>
    </section>
  );
};
