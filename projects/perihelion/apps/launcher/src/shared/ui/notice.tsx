import { Array } from 'effect';
import { type ReactElement, type ReactNode, useId } from 'react';

import { CopyButton } from '#src/shared/ui/copy-button.tsx';
import { Lines } from '#src/shared/ui/lines.tsx';
import { Rule } from '#src/shared/ui/rule.tsx';
import type { CopyText } from '#src/shared/ui/use-copy.ts';
import { useDetails } from '#src/shared/ui/use-details.ts';

import '#src/shared/ui/notice.css';

/**
 * How the light goes through the value of a notice: not at all, slowly through its colours while something of unknown
 * length goes on, or in all of them at once where it is there.
 */
export type NoticeLight = 'full' | 'none' | 'passing';

/**
 * Props of {@link NoticeWords}: the label and the one word or number beside it, and how the light goes through that.
 */
interface NoticeWordsProps {
  readonly label: string;
  readonly light: NoticeLight;
  readonly value: ReactNode;
}

/**
 * What there is to know beside a notice.
 */
interface NoticeKnowledge {
  /**
   * What puts the versions on the clipboard.
   */
  readonly copy: CopyText;
  /**
   * What follows from the notice, none where nothing does.
   */
  readonly details: readonly string[];
  /**
   * What is in use, each with its version.
   */
  readonly versions: readonly string[];
}

/**
 * Props of {@link NoticeDetails}: what they hold, the name their words are found by, and whether they are shown.
 */
interface NoticeDetailsProps extends NoticeKnowledge {
  readonly anchor: string;
  readonly isShown: boolean;
}

/**
 * Props of {@link Notice}: its words, and what there is to know beside them.
 */
interface NoticeProps extends NoticeKnowledge, NoticeWordsProps {
  /**
   * What a screen reader is told as it comes, empty where nothing new has happened.
   */
  readonly news: string;
  /**
   * What the notice says but for its numbers, so that words which take the place of others come anew.
   */
  readonly phase: string;
}

/**
 * What a notice says at a glance. The space is part of the label's text: Chromium leaves one that stands by itself out
 * of the button's name.
 */
const NoticeWords = ({ label, light, value }: NoticeWordsProps) => {
  return (
    <span className="notice-words">
      {`${label} `}
      <span className="notice-value" data-light={light}>
        {value}
      </span>
    </span>
  );
};

/**
 * What there is to know beside a notice: what follows from it, and the versions in use with what copies them. The panel
 * takes the focus of a press, so that the versions can be selected by hand while it stays.
 */
const NoticeDetails = ({ anchor, copy, details, isShown, versions }: NoticeDetailsProps) => {
  return (
    <div aria-label="Details" className="notice-details" data-shown={isShown} role="group">
      <div className="notice-panel" tabIndex={-1}>
        {Array.isReadonlyArrayNonEmpty(details) && (
          <>
            <p className="notice-next" id={`${anchor}-next`}>
              <Lines lines={details} />
            </p>
            <Rule />
          </>
        )}
        <div className="notice-versions">
          <p className="notice-versions-list" id={`${anchor}-versions`}>
            <Lines lines={versions} />
          </p>
          <CopyButton copy={copy} text={Array.join(versions, ', ')} />
        </div>
      </div>
    </div>
  );
};

/**
 * What stands in the header on every screen: a word or a number with a label, and what there is to know beside it under
 * the pointer, with the keyboard on it or on them, and after a tap.
 */
export const Notice = ({ copy, details, news, phase, versions, ...words }: NoticeProps): ReactElement => {
  const anchor = useId();
  const { buttonRef, hideAfterFocus, hideAfterPointer, isShown, meetPointer, show, showUnderPointer } = useDetails();

  return (
    <div className="notice" onBlur={hideAfterFocus} onFocus={show} onPointerEnter={meetPointer} onPointerLeave={hideAfterPointer} onPointerMove={showUnderPointer}>
      <button aria-describedby={`${anchor}-next ${anchor}-versions`} aria-expanded={isShown} className="notice-button" onClick={show} ref={buttonRef} type="button">
        <NoticeWords key={phase} {...words} />
      </button>
      <NoticeDetails anchor={anchor} copy={copy} details={details} isShown={isShown} versions={versions} />
      <span className="notice-news" role="status">
        {news}
      </span>
    </div>
  );
};
