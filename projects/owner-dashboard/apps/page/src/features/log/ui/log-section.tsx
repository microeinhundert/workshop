import { Array, type DateTime, Function, Option, Struct } from 'effect';
import type { ReactElement } from 'react';

import type { LogEntry } from '#src/features/log/model/log-entry.ts';
import { momentWords } from '#src/shared/model/moment-words.ts';
import { newestFirst } from '#src/shared/model/newest-first.ts';
import { ReferenceList } from '#src/shared/ui/reference-list.tsx';
import { Section } from '#src/shared/ui/section.tsx';
import { ShortenedList } from '#src/shared/ui/shortened-list.tsx';

import '#src/features/log/ui/log-section.css';

/**
 * Props of {@link LogSection}: what happened, and the time where the reader is.
 */
interface LogSectionProps {
  readonly entries: readonly LogEntry[];
  readonly now: DateTime.Zoned;
}

/**
 * Something that happened, with its time.
 */
const logItem = ({ at, id, links, text }: LogEntry, now: DateTime.Zoned) => {
  return (
    <li className="log-entry" key={id}>
      <span className="log-entry-moment">
        {Option.match(at, {
          onNone: Function.constant(''),
          onSome: (time) => {
            return momentWords(time, now);
          },
        })}
      </span>
      <div className="log-entry-content">
        <p className="log-entry-text">{Option.getOrElse(text, Function.constant(''))}</p>
        {Array.isReadonlyArrayNonEmpty(links) && <ReferenceList references={links} />}
      </div>
    </li>
  );
};

/**
 * What happened, the newest first.
 */
export const LogSection = ({ entries, now }: LogSectionProps): ReactElement => {
  return (
    <Section anchor="log" title="Log">
      <ShortenedList
        entries={Array.map(newestFirst(entries, Struct.get('at')), (entry) => {
          return logItem(entry, now);
        })}
      />
    </Section>
  );
};
