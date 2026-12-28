import { Option } from 'effect';
import { type ReactElement, type Ref, useId } from 'react';

import { Field, type FieldWords } from '#src/shared/ui/field.tsx';

import '#src/shared/ui/text-field.css';

/**
 * Props of {@link TextField}: the words round it, what stands in it, whether it can be filled in, what follows the
 * person's typing, and what holds the element.
 */
interface TextFieldProps extends FieldWords {
  readonly fieldRef: Ref<HTMLInputElement>;
  readonly isDisabled: boolean;
  readonly onChange: (value: string) => void;
  /**
   * The person has pressed Enter, and not to choose from what an input method offers.
   */
  readonly onEnter: () => void;
  readonly value: string;
}

/**
 * One line to type in, in any script.
 */
export const TextField = ({ fault, fieldRef, help, isDisabled, label, onChange, onEnter, value }: TextFieldProps): ReactElement => {
  const controlAnchor = useId();
  const helpAnchor = useId();

  return (
    <Field controlAnchor={controlAnchor} fault={fault} help={help} helpAnchor={helpAnchor} isDisabled={isDisabled} label={label}>
      <input
        aria-describedby={helpAnchor}
        aria-invalid={Option.isSome(fault)}
        autoComplete="off"
        className="text-field"
        dir="auto"
        disabled={isDisabled}
        id={controlAnchor}
        onChange={({ currentTarget }) => {
          onChange(currentTarget.value);
        }}
        onKeyDown={({ key, nativeEvent: { isComposing } }) => {
          if (key === 'Enter' && !isComposing) {
            onEnter();
          }
        }}
        ref={fieldRef}
        spellCheck={false}
        type="text"
        value={value}
      />
    </Field>
  );
};
