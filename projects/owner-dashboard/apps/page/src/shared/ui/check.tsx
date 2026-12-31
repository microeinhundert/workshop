import type { ReactElement } from 'react';

import { useKeptFocus } from '#src/shared/ui/use-kept-focus.ts';

import '#src/shared/ui/check.css';

/**
 * Props of {@link Check}: whether it is ticked, and what a press does.
 */
interface CheckProps {
  readonly isChecked: boolean;
  /**
   * What a screen reader calls it: what the press does, and to what.
   */
  readonly name: string;
  readonly onPress: () => void;
}

/**
 * A box to tick, with room for a finger. It is the browser's own: the one of React Aria has its focus on a hidden
 * element of one pixel, where a screen reader's touch does not find it.
 */
export const Check = ({ isChecked, name, onPress }: CheckProps): ReactElement => {
  const box = useKeptFocus<HTMLInputElement>();

  return (
    <label className="check">
      <input aria-label={name} checked={isChecked} className="check-box" onChange={onPress} ref={box} type="checkbox" />
    </label>
  );
};
