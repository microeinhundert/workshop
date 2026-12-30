import { Option } from 'effect';
import type { ReactElement } from 'react';

import '#src/shared/ui/unseen.css';

/**
 * Props of {@link HiddenStatus}: what a screen reader is told, none where there is nothing to say, and which telling of
 * it this is. The same words are read again where that is another one.
 */
interface HiddenStatusProps {
  readonly telling: number;
  readonly words: Option.Option<string>;
}

/**
 * What a screen reader is told of a change it would not read by itself, whose words stand in sight elsewhere. It is
 * there also while it says nothing, since a screen reader has to know of it before it hears a change.
 */
export const HiddenStatus = ({ telling, words }: HiddenStatusProps): ReactElement => {
  return (
    <span className="unseen" role="status">
      {Option.isSome(words) && <span key={telling}>{words.value}</span>}
    </span>
  );
};
