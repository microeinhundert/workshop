import { Array, Struct } from 'effect';
import { Fragment, type ReactElement } from 'react';

import type { MapAttachment } from '#src/features/map/model/flow-map-description.ts';
import { keyed } from '#src/shared/model/keyed.ts';
import { Detail } from '#src/shared/ui/detail.tsx';
import { Folded } from '#src/shared/ui/folded.tsx';
import { TextLink } from '#src/shared/ui/text-link.tsx';

import '#src/features/map/ui/map-block.css';
import '#src/features/map/ui/attachment.css';

/**
 * Props of {@link Attachment}.
 */
interface AttachmentProps {
  readonly attachment: MapAttachment;
}

/**
 * What an attachment says at a press.
 */
const Behind = ({ attachment: { details, links } }: AttachmentProps) => {
  return (
    <>
      {Array.map(keyed(details, String), ({ item, key }) => {
        return <Detail key={key}>{item}</Detail>;
      })}
      {Array.isReadonlyArrayNonEmpty(links) && (
        <p className="attachment-links">
          {Array.map(keyed(links, Struct.get('url')), ({ item: { label, url }, key }, index) => {
            return (
              <Fragment key={key}>
                {index === 0 ? '' : ', '}
                <TextLink url={url}>{label}</TextLink>
              </Fragment>
            );
          })}
        </p>
      )}
    </>
  );
};

/**
 * What hangs on a block. One that has no more to say than its title offers no press.
 */
export const Attachment = ({ attachment }: AttachmentProps): ReactElement => {
  const { caption, details, isDue, links, title } = attachment;
  const hasMore = Array.isReadonlyArrayNonEmpty(details) || Array.isReadonlyArrayNonEmpty(links);

  return (
    <div className="map-block attachment" data-due={isDue}>
      <p className="attachment-caption">{caption}</p>
      {hasMore ? (
        <Folded label={title}>
          <Behind attachment={attachment} />
        </Folded>
      ) : (
        <p className="attachment-title">{title}</p>
      )}
    </div>
  );
};
