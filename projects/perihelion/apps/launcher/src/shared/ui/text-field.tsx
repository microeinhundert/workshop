import { Equal, Option } from 'effect';
import { type KeyboardEvent, type ReactElement, type Ref, useId, useState } from 'react';

import { Field, type FieldWords } from '#src/shared/ui/field.tsx';
import { HiddenStatus } from '#src/shared/ui/hidden-status.tsx';

import '#src/shared/ui/text-field.css';

/**
 * Props of {@link TextField}: the words round it, what stands in it, whether it
 * can be filled in, what follows the person's typing, and what holds the element.
 */
interface TextFieldProps extends FieldWords {
  readonly fieldRef: Ref<HTMLInputElement>;
  readonly isDisabled: boolean;
  readonly onChange: (value: string) => void;
  /**
   * The person has pressed Enter, and not to choose from what an
   * input method offers. A key that is held down is one press.
   */
  readonly onEnter: () => void;
  readonly value: string;
}

/**
 * Keeps what a screen reader is told, and counts how often it was told something, so that the same is told once more.
 */
const useTelling = () => {
  const [told, setTold] = useState({
    telling: 0,
    words: Option.none<string>(),
  });

  return {
    ...told,
    tell: (words: Option.Option<string>) => {
      setTold({
        telling: told.telling + 1,
        words,
      });
    },
  };
};

/**
 * Keeps what a screen reader is to be told of a fault by itself: only what comes or changes
 * while the keyboard is in the field, or stands there still as the person presses Enter once
 * more. One that takes the keyboard to the field is read with it, and would be heard twice.
 */
const useToldFault = (fault: Option.Option<string>, onEnter: () => void) => {
  const [isFocused, setIsFocused] = useState(false);
  const [seen, setSeen] = useState(fault);
  const { tell, telling, words } = useTelling();

  // React renders again at once, before it shows anything of this render.
  if (!Equal.equals(seen, fault)) {
    setSeen(fault);
    tell(isFocused ? fault : Option.none());
  }

  return {
    onBlur: () => {
      setIsFocused(false);
      tell(Option.none());
    },
    onFocus: () => {
      setIsFocused(true);
    },
    onPress: () => {
      tell(fault);
      onEnter();
    },
    status: <HiddenStatus telling={telling} words={words} />,
  };
};

/**
 * Does something as Enter is pressed in the field, but for one that an input method takes, or that is held down.
 */
const onEnterDo = (goOn: () => void) => {
  return ({ key, nativeEvent: { isComposing }, repeat }: KeyboardEvent): void => {
    const isTaken = isComposing || repeat;

    if (key === 'Enter' && !isTaken) {
      goOn();
    }
  };
};

/**
 * One line to type in, in any script.
 */
export const TextField = ({ fault, fieldRef, help, isDisabled, label, onChange, onEnter, value }: TextFieldProps): ReactElement => {
  const controlAnchor = useId();
  const helpAnchor = useId();
  const { onBlur, onFocus, onPress, status } = useToldFault(fault, onEnter);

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
        onBlur={onBlur}
        onChange={({ currentTarget }) => {
          onChange(currentTarget.value);
        }}
        onFocus={onFocus}
        onKeyDown={onEnterDo(onPress)}
        ref={fieldRef}
        spellCheck={false}
        type="text"
        value={value}
      />
      {status}
    </Field>
  );
};
