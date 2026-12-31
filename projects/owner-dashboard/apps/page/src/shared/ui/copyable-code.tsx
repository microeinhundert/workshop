import { LookupTable } from '@microeinhundert/effect-kit';
import type { ReactElement } from 'react';
import { Button } from 'react-aria-components/Button';

import { type CopyOutcome, useCopy } from '#src/shared/ui/use-copy.ts';

import '#src/shared/ui/copyable-code.css';

/**
 * Props of {@link CopyableCode}: a command, or several lines of them.
 */
interface CopyableCodeProps {
  readonly code: string;
}

/**
 * What the button says. Where nothing was copied, the owner can still do it by hand.
 */
const LABELS = LookupTable.make<CopyOutcome, string>({
  copied: 'Copied',
  none: 'Copy',
  refused: 'Select it',
});

/**
 * What a screen reader is told of a press.
 */
const NEWS = LookupTable.make<CopyOutcome, string>({
  copied: 'Copied',
  none: '',
  refused: 'Not copied. Select it',
});

/**
 * A command with a button that copies it, and whose word then says for a while whether it has.
 */
export const CopyableCode = ({ code }: CopyableCodeProps): ReactElement => {
  const { copy, outcome } = useCopy(code);
  const label = LABELS.get(outcome);

  return (
    <div className="copyable-code">
      <pre className="copyable-code-text">{code}</pre>
      <Button aria-label={`${label}: ${code}`} className="copyable-code-button" onPress={copy}>
        {label}
      </Button>
      <span className="copyable-code-news" role="status">
        {NEWS.get(outcome)}
      </span>
    </div>
  );
};
