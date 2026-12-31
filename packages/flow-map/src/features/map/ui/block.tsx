import { Array, Option, Struct } from 'effect';
import type { ReactElement } from 'react';
import { Link } from 'react-aria-components/Link';

import type { MapBlock, MapLink } from '#src/features/map/model/flow-map-description.ts';
import { keyed } from '#src/shared/model/keyed.ts';
import { Detail } from '#src/shared/ui/detail.tsx';

import '#src/features/map/ui/map-block.css';
import '#src/features/map/ui/block.css';

/**
 * Props of {@link Block}.
 */
interface BlockProps {
  readonly block: MapBlock;
  /**
   * Whether every line that leaves it is drawn in one column too, so that nobody who sees the map needs them in words.
   */
  readonly isDrawn: boolean;
}

/**
 * The links of a block, each as its mark.
 */
const Marks = ({ links }: { readonly links: readonly MapLink[] }) => {
  if (Array.isReadonlyArrayEmpty(links)) {
    return null;
  }

  return (
    <p className="block-marks">
      {Array.map(keyed(links, Struct.get('url')), ({ item: { label, mark, url }, key }) => {
        return (
          <Link aria-label={label} className="block-mark" href={url} key={key}>
            {mark}
          </Link>
        );
      })}
    </p>
  );
};

/**
 * One piece of work.
 */
export const Block = ({ block, isDrawn }: BlockProps): ReactElement => {
  const { details, isActive, lead, links, next, status, title, warning } = block;

  return (
    <div className="map-block block" data-active={isActive}>
      {Option.isSome(status) && <p className="block-status">{status.value}</p>}
      <h4 className="map-block-name">{title}</h4>
      {Option.isSome(lead) && <p className="block-lead">{lead.value}</p>}
      {Array.map(keyed(details, String), ({ item, key }) => {
        return <Detail key={key}>{item}</Detail>;
      })}
      {Option.isSome(warning) && <p className="block-warning">{warning.value}</p>}
      {Option.isSome(next) && (
        <p className="block-next" data-drawn={isDrawn}>
          {next.value}
        </p>
      )}
      <Marks links={links} />
    </div>
  );
};
