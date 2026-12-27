import { Option } from 'effect';
import type { ReactElement } from 'react';

import '#src/shared/ui/hidden-progress.css';

/**
 * Props of {@link HiddenProgress}: what goes on, and how far it is, from 0 to 1, where that is known.
 */
interface HiddenProgressProps {
  readonly label: string;
  readonly part: Option.Option<number>;
}

/**
 * What a screen reader reads of the work that the light in the name shows.
 */
export const HiddenProgress = ({ label, part }: HiddenProgressProps): ReactElement => {
  return <progress aria-label={label} className="hidden-progress" max={1} value={Option.getOrUndefined(part)} />;
};
