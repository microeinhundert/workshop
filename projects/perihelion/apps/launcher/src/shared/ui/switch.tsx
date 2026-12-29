import { Option } from 'effect';
import { type ReactElement, useId } from 'react';

import { Field, type FieldWords } from '#src/shared/ui/field.tsx';

import '#src/shared/ui/switch.css';

/**
 * Props of {@link Switch}: the words round it, whether it is on, and what follows the person's choice.
 */
interface SwitchProps extends Omit<FieldWords, 'fault'> {
  readonly isOn: boolean;
  readonly onTurn: (isOn: boolean) => void;
}

/**
 * Something that is on or off and holds at once, with no button to confirm it. A word
 * beside it says which, so that neither its colour nor the side its knob is on has to.
 */
export const Switch = ({ help, isOn, label, onTurn }: SwitchProps): ReactElement => {
  const controlAnchor = useId();
  const helpAnchor = useId();

  return (
    <Field controlAnchor={controlAnchor} fault={Option.none()} help={help} helpAnchor={helpAnchor} isDisabled={false} label={label}>
      <div className="switch">
        <input
          aria-describedby={helpAnchor}
          checked={isOn}
          className="switch-input"
          id={controlAnchor}
          onChange={({ currentTarget }) => {
            onTurn(currentTarget.checked);
          }}
          role="switch"
          type="checkbox"
        />
        <span aria-hidden="true" className="switch-track" />
        <span aria-hidden="true" className="switch-word">
          {isOn ? 'On' : 'Off'}
        </span>
      </div>
    </Field>
  );
};
