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
 * What hangs on a block.
 */
export const Attachment = ({ attachment: { caption, details, isDue, links, title } }: AttachmentProps): ReactElement => {
  return (
    <div className="map-block attachment" data-due={isDue}>
      <p className="attachment-caption">{caption}</p>
      <Folded label={title}>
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
      </Folded>
    </div>
  );
};
