import { Function, Option } from 'effect';
import type { ReactElement, ReactNode } from 'react';

import '#src/shared/ui/field.css';

/**
 * What a control has round it: its label, and below it what helps with it or, in its place, what is wrong with it.
 */
export interface FieldWords {
  readonly fault: Option.Option<string>;
  readonly help: string;
  readonly label: string;
}

/**
 * Props of {@link Field}: the control, what it is called in the document, whether it takes anything just now, and the
 * words round it.
 */
interface FieldProps extends FieldWords {
  readonly children: ReactNode;
  readonly controlAnchor: string;
  /**
   * What the words below the control are called in the document, by which the control is described.
   */
  readonly helpAnchor: string;
  readonly isDisabled: boolean;
}

/**
 * A control with its label over it and one line below it. What is wrong takes the place of what helps, so nothing
 * moves.
 */
export const Field = ({ children, controlAnchor, fault, help, helpAnchor, isDisabled, label }: FieldProps): ReactElement => {
  return (
    <div className="field" data-disabled={isDisabled}>
      <label className="field-label" htmlFor={controlAnchor}>
        {label}
      </label>
      {children}
      <p className="field-help" data-faulty={Option.isSome(fault)} id={helpAnchor}>
        {Option.getOrElse(fault, Function.constant(help))}
      </p>
    </div>
  );
};
