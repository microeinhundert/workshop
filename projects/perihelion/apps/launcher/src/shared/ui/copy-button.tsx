import { LookupTable } from '@microeinhundert/effect-kit';
import type { ReactElement } from 'react';

import { ButtonCommand } from '#src/shared/ui/button.tsx';
import { type CopyOutcome, type CopyText, useCopy } from '#src/shared/ui/use-copy.ts';

import '#src/shared/ui/copy-button.css';

/**
 * Props of {@link CopyButton}: the text, and what puts it on the clipboard.
 */
interface CopyButtonProps {
  readonly copy: CopyText;
  readonly text: string;
}

/**
 * What a screen reader is told of a press.
 */
const NEWS = LookupTable.make<CopyOutcome, string>({
  copied: 'Copied',
  none: '',
  refused: 'Not copied',
});

/**
 * A small button that copies a text, and whose word then says for a while whether it has.
 *
 * What a screen reader is told is made by hand, as `Status` is: the library has no part for it.
 */
export const CopyButton = ({ copy, text }: CopyButtonProps): ReactElement => {
  const { copy: press, outcome } = useCopy(copy, text);
  const news = NEWS.get(outcome);

  return (
    <span className="copy-button">
      <ButtonCommand buttonRef={null} isBusy={false} label={news || 'Copy'} look="other" onPress={press} size="small" />
      <span className="copy-button-news" role="status">
        {news}
      </span>
    </span>
  );
};
