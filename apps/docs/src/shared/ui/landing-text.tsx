import { Array, String } from 'effect';
import type { ReactElement } from 'react';

import { inlineCodeParts } from '#src/shared/model/inline-code.ts';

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
 * Props of {@link LandingText}: a sentence of the project, with what it quotes as code between backticks.
 */
interface LandingTextProps {
  readonly text: string;
}

/**
 * A sentence of the landing page, what it quotes as code set as code.
 */
export const LandingText = ({ text }: LandingTextProps): ReactElement => {
  return (
    <>
      {Array.map(inlineCodeParts(text), ({ isCode, text: part }, index) => {
        if (isCode) {
          return (
            <code className="font-mono text-[0.9em] text-fd-foreground" key={index}>
              {part}
            </code>
          );
        }

        return part;
      })}
    </>
  );
};

/**
 * Where a word of a command parts from its value: after an equals sign.
 */
const VALUE_STARTS = /(?<=[=])/u;

/**
 * Where a name in a command may break when a line does not hold it: after a slash.
 */
const NAME_BREAKS = /(?<=[/])/u;

/**
 * Props of {@link CommandName}: a stretch of a command without a space.
 */
interface CommandNameProps {
  readonly name: string;
}

/**
 * A stretch of a command that goes to the next line whole, and breaks after a slash only where no line holds it.
 */
const CommandName = ({ name }: CommandNameProps): ReactElement => {
  return (
    <span className="inline-block max-w-full">
      {Array.map(String.split(name, NAME_BREAKS), (piece, index) => {
        return (
          <span key={index}>
            {index === 0 ? null : <wbr />}
            <span className="whitespace-nowrap">{piece}</span>
          </span>
        );
      })}
    </span>
  );
};

/**
 * Props of {@link CommandText}: the command.
 */
interface CommandTextProps {
  readonly command: string;
}

/**
 * A command that wraps where a reader would break it, so that all of it shows on a phone. It holds no line break, so
 * what is copied is the command as it is.
 */
export const CommandText = ({ command }: CommandTextProps): ReactElement => {
  return (
    <>
      {Array.map(String.split(command, ' '), (word, place) => {
        return (
          <span key={place}>
            {place === 0 ? '' : ' '}
            {Array.map(String.split(word, VALUE_STARTS), (name) => {
              return <CommandName key={name} name={name} />;
            })}
          </span>
        );
      })}
    </>
  );
};
