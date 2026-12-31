import type { ReactElement } from 'react';
import { CheckboxButton, CheckboxField } from 'react-aria-components/Checkbox';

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
 * A box to tick, with room for a finger.
 */
export const Check = ({ isChecked, name, onPress }: CheckProps): ReactElement => {
  const input = useKeptFocus<HTMLInputElement>();

  return (
    <CheckboxField aria-label={name} className="check-field" inputRef={input} isSelected={isChecked} onChange={onPress}>
      <CheckboxButton className="check">
        <span className="check-box" />
      </CheckboxButton>
    </CheckboxField>
  );
};
