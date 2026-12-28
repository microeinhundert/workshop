import { Array, Option } from 'effect';
import { type ReactElement, useId } from 'react';

import { Fact } from '#src/shared/ui/fact.tsx';

import '#src/shared/ui/fact-list.css';

/**
 * Props of {@link FactList}: what the facts are about, where they do not say so themselves, and the facts in their
 * lines.
 */
interface FactListProps {
  readonly caption: Option.Option<string>;
  readonly facts: readonly (readonly string[])[];
}

/**
 * The facts of a page, up to four beside each other in even steps.
 *
 * It is a plain list: those of the library are for choosing from, and nobody chooses a fact.
 */
export const FactList = ({ caption, facts }: FactListProps): ReactElement => {
  const captionId = useId();

  return (
    <div className="facts">
      {Option.isSome(caption) && (
        <p className="facts-caption" id={captionId}>
          {caption.value}
        </p>
      )}
      <ul aria-labelledby={Option.isSome(caption) ? captionId : undefined} className="facts-items">
        {Array.map(facts, (lines) => {
          // The first line says what it is about: a number that counts below it is no new fact.
          return <Fact key={lines[0]} lines={lines} />;
        })}
      </ul>
    </div>
  );
};
