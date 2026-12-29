import { Array } from 'effect';
import { Fragment, type ReactElement, type ReactNode, useId } from 'react';
import { Button } from 'react-aria-components/Button';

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
 * What there is to know of one thing the notice is about, in its lines, and
 * the button that takes the next step, none where nothing is to be done.
 */
interface NoticePart {
  readonly action: ReactNode;
  readonly details: readonly string[];
  /**
   * What the lines say but for their numbers, so that lines which take the place of others come anew.
   */
  readonly key: string;
  /**
   * What became of the last press on the button where it was refused, in its lines,
   * which take the place of the others: none where there is nothing to say of it.
   */
  readonly refusal: readonly string[];
}

/**
 * Props of {@link NoticePartView}: the part, and the name its lines are found by.
 */
interface NoticePartViewProps extends Omit<NoticePart, 'key'> {
  readonly anchor: string;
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
   * What follows from the notice, a part for each thing it is about.
   */
  readonly parts: readonly NoticePart[];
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
   * What a screen reader is told as it comes, of each thing the notice can be about at a place of its own, so that
   * neither takes the other's: empty where nothing new has happened to it.
   */
  readonly news: readonly string[];
  /**
   * What the notice says but for its numbers, so that words which take the place of others come anew.
   */
  readonly phase: string;
}

/**
 * What a notice says at a glance. The space is part of the label's text:
 * Chromium leaves one that stands by itself out of the button's name.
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
 * The name the lines of the part at this place are found by.
 */
const partIdIn = (anchor: string, place: number) => {
  return `${anchor}-part-${place}`;
};

/**
 * What there is to know of one thing. Its lines name the group, so a screen reader says them with the button. Lines
 * that a refusal takes the place of keep their room, so that the button stays where it was pressed.
 */
const NoticePartView = ({ action, anchor, details, refusal }: NoticePartViewProps) => {
  const isRefused = Array.isReadonlyArrayNonEmpty(refusal);

  return (
    <div aria-labelledby={anchor} className="notice-part" role="group">
      <div className="notice-lines">
        <p aria-hidden={isRefused} className="notice-next" id={isRefused ? undefined : anchor}>
          <Lines lines={details} />
        </p>
        <p className="notice-refusal" id={isRefused ? anchor : undefined} role="status">
          <Lines lines={refusal} />
        </p>
      </div>
      {action}
    </div>
  );
};

/**
 * What there is to know beside a notice: what follows from it, and the versions in use with what copies them. The panel
 * takes the focus of a press, so that the versions can be selected by hand while it stays.
 */
const NoticeDetails = ({ anchor, copy, isShown, parts, versions }: NoticeDetailsProps) => {
  return (
    <div aria-label="Details" className="notice-details" data-shown={isShown} role="group">
      <div className="notice-panel" tabIndex={-1}>
        {Array.map(parts, ({ action, details, key, refusal }, place) => {
          return (
            <Fragment key={key}>
              <NoticePartView action={action} anchor={partIdIn(anchor, place)} details={details} refusal={refusal} />
              <Rule />
            </Fragment>
          );
        })}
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
 * What stands in the header on every screen: a word or a number with a label, and what there is
 * to know beside it under the pointer, with the keyboard on it or on them, and after a tap. What
 * became of a press on a button in them is shown also to a person who has gone on meanwhile.
 *
 * What a screen reader is told is made by hand, as `Status` is: the library has no part for it.
 */
export const Notice = ({ copy, label, light, news, parts, phase, value, versions }: NoticeProps): ReactElement => {
  const anchor = useId();

  const isRefused = Array.some(parts, ({ refusal }) => {
    return Array.isReadonlyArrayNonEmpty(refusal);
  });

  const { aroundProps, aroundRef, buttonRef, isShown, show } = useDetails(isRefused);

  const partIds = Array.map(parts, (_, place) => {
    return partIdIn(anchor, place);
  });

  return (
    <div {...aroundProps} className="notice" ref={aroundRef}>
      <Button aria-describedby={Array.join([...partIds, `${anchor}-versions`], ' ')} aria-expanded={isShown} className="notice-button" onFocus={show} onPress={show} ref={buttonRef}>
        <NoticeWords key={phase} label={label} light={light} value={value} />
      </Button>
      <NoticeDetails anchor={anchor} copy={copy} isShown={isShown} parts={parts} versions={versions} />
      {Array.map(news, (text, place) => {
        return (
          <span className="notice-news" key={place} role="status">
            {text}
          </span>
        );
      })}
    </div>
  );
};
