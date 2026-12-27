import { type ReactElement, type ReactNode, useId } from 'react';

import { Lines } from '#src/shared/ui/lines.tsx';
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
 * Props of {@link Notice}: its words, and what there is to know beside them.
 */
interface NoticeProps extends NoticeWordsProps {
  readonly details: readonly string[];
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
 * What stands in the header on every screen: a word or a number with a label, and what there is to know beside it under
 * the pointer, with the keyboard on it and after a tap.
 */
export const Notice = ({ details, news, phase, ...words }: NoticeProps): ReactElement => {
  const detailsAnchor = useId();
  const { hide, hideAfterPointer, isShown, meetPointer, show, showUnderPointer } = useDetails();

  return (
    <div className="notice" onBlur={hide} onFocus={show} onPointerEnter={meetPointer} onPointerLeave={hideAfterPointer} onPointerMove={showUnderPointer}>
      <button aria-describedby={detailsAnchor} className="notice-button" onClick={show} type="button">
        <NoticeWords key={phase} {...words} />
      </button>
      <span className="notice-details" data-shown={isShown} id={detailsAnchor} role="tooltip">
        <span className="notice-panel">
          <Lines lines={details} />
        </span>
      </span>
      <span className="notice-news" role="status">
        {news}
      </span>
    </div>
  );
};
