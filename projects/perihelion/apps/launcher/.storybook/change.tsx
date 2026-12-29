import { Array, Number } from 'effect';
import { type ReactElement, useState } from 'react';

import { millisecondsOf } from '#.storybook/milliseconds.ts';
import { SheetPart } from '#.storybook/sheet.tsx';
import { Row } from '#.storybook/surroundings.tsx';
import { ButtonCommand } from '#src/shared/ui/button.tsx';

/**
 * One thing that moves while a screen changes: the tokens of how
 * long it waits, if it does, how long it takes, and how it moves.
 */
export interface Movement {
  readonly ease: string;
  readonly name: string;
  readonly takes: string;
  readonly waits?: string;
}

/**
 * Props of {@link Change}.
 */
interface ChangeProps {
  readonly explanation: string;
  readonly movements: readonly Movement[];
  readonly name: string;
}

/**
 * How long the picture of a change is, in milliseconds.
 */
const LONGEST_CHANGE = 700;

/**
 * How long a time is in the picture of a change.
 */
const lengthOf = (token: string): string => {
  return `${(millisecondsOf(token) / LONGEST_CHANGE) * 100}%`;
};

/**
 * One thing that moves, as a bar on the line of time.
 */
const Run = ({ ease, name, takes, waits = '--no-wait' }: Movement): ReactElement => {
  return (
    <div className="sheet-token">
      <div className="sheet-token-words">{name}</div>
      <div className="sheet-track">
        <div
          className="sheet-run"
          style={{
            animationDelay: `var(${waits}, 0s)`,
            animationDuration: `var(${takes})`,
            animationTimingFunction: `var(${ease})`,
            inlineSize: lengthOf(takes),
            marginInlineStart: lengthOf(waits),
          }}
        />
      </div>
    </div>
  );
};

/**
 * What moves in one change, all on the same line of time and at its real pace.
 */
export const Change = ({ explanation, movements, name }: ChangeProps): ReactElement => {
  const [round, setRound] = useState(0);

  return (
    <SheetPart explanation={[explanation]} name={name} place="beside">
      <div className="sheet-times" key={round}>
        {Array.map(movements, (movement) => {
          return <Run key={movement.name} {...movement} />;
        })}
      </div>
      <Row>
        <ButtonCommand
          buttonRef={null}
          isBusy={false}
          label="Move again"
          look="other"
          onPress={() => {
            setRound(Number.increment);
          }}
          size="normal"
        />
      </Row>
    </SheetPart>
  );
};
