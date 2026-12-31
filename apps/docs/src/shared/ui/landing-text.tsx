import { Array, String } from 'effect';
import type { ReactElement } from 'react';

import { inOrder } from '#src/shared/ui/sentence-text.tsx';

/**
 * An arrow drawn in the text colour, pointing to where a link leads.
 */
export const ForwardArrow = (): ReactElement => {
  return (
    <svg aria-hidden="true" className="inline-block size-5 shrink-0 text-fd-primary transition-transform duration-300 ease-out group-hover:translate-x-1 group-focus-visible:translate-x-1 motion-reduce:transition-none" focusable="false" viewBox="0 0 20 20">
      <path d="M4 10h11.5M11 5l5 5-5 5" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" />
    </svg>
  );
};

/**
 * Where a word of a line of code parts from its value: after an equals sign.
 */
const VALUE_STARTS = /(?<=[=])/u;

/**
 * Where a name in a line of code may break when a line does not hold it: after a slash.
 */
const NAME_BREAKS = /(?<=[/])/u;

/**
 * Props of {@link CodeName}: a stretch of a line of code without a space.
 */
interface CodeNameProps {
  readonly name: string;
}

/**
 * A stretch of a line of code that goes to the next line whole. Where no line holds it, it breaks after a slash, and
 * inside a piece between two slashes only where no line holds that piece either.
 */
const CodeName = ({ name }: CodeNameProps): ReactElement => {
  return (
    <span className="inline-block max-w-full">
      {inOrder(
        Array.map(String.split(name, NAME_BREAKS), (piece, index) => {
          return (
            <span>
              {index === 0 ? null : <wbr />}
              <span className="inline-block max-w-full wrap-anywhere">{piece}</span>
            </span>
          );
        }),
      )}
    </span>
  );
};

/**
 * Props of {@link CodeText}: the line of code.
 */
interface CodeTextProps {
  readonly text: string;
}

/**
 * A line of code, a command or what one prints, that wraps where a reader would break it, so that all of it shows on a
 * phone. It holds no line break, so what is copied is the line as it is.
 */
export const CodeText = ({ text }: CodeTextProps): ReactElement => {
  return inOrder(
    Array.map(String.split(text, ' '), (word, place) => {
      return (
        <span>
          {place === 0 ? '' : ' '}
          {inOrder(
            Array.map(String.split(word, VALUE_STARTS), (name) => {
              return <CodeName name={name} />;
            }),
          )}
        </span>
      );
    }),
  );
};
