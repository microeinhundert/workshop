import { type DateTime, Option } from 'effect';
import type { ReactElement } from 'react';

import { gateBlock } from '#src/features/map/model/connection.ts';
import type { Gate } from '#src/features/map/model/gate.ts';
import { spanWords } from '#src/shared/model/time-span.ts';
import { Detail } from '#src/shared/ui/detail.tsx';
import { Folded } from '#src/shared/ui/folded.tsx';
import { ReferenceList } from '#src/shared/ui/reference-list.tsx';

import '#src/features/map/ui/map-block.css';
import '#src/features/map/ui/gate-block.css';

/**
 * Props of {@link GateBlock}.
 */
interface GateBlockProps {
  readonly gate: Gate;
  readonly now: DateTime.Zoned;
}

/**
 * A merge or a task of the owner on the map. It says its name alone, until it is opened.
 */
export const GateBlock = ({ gate, now }: GateBlockProps): ReactElement => {
  const { expected, holds, isDue, references, title, waits, why } = gate;

  return (
    <div className="map-block gate-block" data-block={gateBlock(gate)} data-due={isDue}>
      <p className="gate-turn">{isDue ? 'Your turn' : 'Your turn later'}</p>
      <Folded label={title}>
        {Option.isSome(expected) && <Detail>Expected {spanWords(expected.value, now)}.</Detail>}
        {Option.isSome(why) && <Detail>{why.value}</Detail>}
        {Option.isSome(holds) && <Detail>Until you do it, this stands still: {holds.value}.</Detail>}
        {Option.isSome(waits) && <Detail>Waits for: {waits.value}.</Detail>}
        <ReferenceList lead={Option.none()} references={references} />
      </Folded>
    </div>
  );
};
