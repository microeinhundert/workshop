import { Detail } from '@microeinhundert/flow-map/parts';
import type { ReactElement } from 'react';

import { Collection, documentsOf } from '#src/shared/model/collection.ts';

import '#src/shared/ui/empty-notice.css';

/**
 * Drawn on a square of 40.
 */
const CHECK_MARK = 'M9 21L17 29L32 12';

/**
 * Drawn on a square of 40.
 */
const EXCLAMATION_MARK = 'M20 8V23M20 29V33';

/**
 * Props of {@link Notice}: what an empty list means.
 */
interface NoticeProps {
  readonly text: string;
  readonly title: string;
}

/**
 * Props of {@link EmptyNotice}: what it means that the list is empty, where its documents are there.
 */
interface EmptyNoticeProps extends NoticeProps {
  readonly collection: Collection<unknown>;
}

/**
 * A mark, and what the empty list means.
 */
const Notice = ({
  isMissing,
  text,
  title,
}: NoticeProps & {
  readonly isMissing: boolean;
}) => {
  return (
    <div className="empty-notice" data-missing={isMissing}>
      <svg aria-hidden="true" className="empty-notice-mark" viewBox="0 0 40 40">
        <path d={isMissing ? EXCLAMATION_MARK : CHECK_MARK} />
      </svg>
      <div>
        <h3 className="empty-notice-title">{title}</h3>
        <Detail>{text}</Detail>
      </div>
    </div>
  );
};

/**
 * Stands where a list is empty. That is good news only when its collection holds something: the sessions never leave
 * one bare, so a bare one is lost, and must not look as if all is done.
 */
export const EmptyNotice = ({ collection, text, title }: EmptyNoticeProps): null | ReactElement => {
  if (Collection.$is('Loading')(collection)) {
    return null;
  }

  if (documentsOf(collection).length === 0) {
    return <Notice isMissing text="So there may be something for you. Reload the page, or tell me if it stays like this." title="This list is missing" />;
  }

  return <Notice isMissing={false} text={text} title={title} />;
};
