import type { ReactElement, ReactNode } from 'react';

import '#src/shared/ui/form-row.css';

/**
 * Props of {@link FormRow}: what is filled in, three things in the order they are read.
 */
interface FormRowProps {
  readonly children: ReactNode;
  /**
   * What the row is about, which a screen reader says as it comes to it.
   */
  readonly label: string;
}

/**
 * What a page asks for, beside each other on the columns of its facts:
 * the first has the room of two, since it is what the page is about.
 */
export const FormRow = ({ children, label }: FormRowProps): ReactElement => {
  return (
    <div aria-label={label} className="form-row" role="group">
      {children}
    </div>
  );
};
