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
   * Whether a line shows everything it leads to, so that nobody who sees the map needs that in words.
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
 * Props of {@link Heading}: the block, and what it says of itself beside its title.
 */
interface HeadingProps {
  readonly block: MapBlock;
  readonly facts: readonly string[];
}

/**
 * What a block says of itself beside its title, one line each.
 */
const Facts = ({ facts }: { readonly facts: readonly string[] }) => {
  return Array.map(keyed(facts, String), ({ item, key }) => {
    return <Detail key={key}>{item}</Detail>;
  });
};

/**
 * The title of a block, and under it what belongs to it: what is done now, or the note of what waits.
 */
const Heading = ({ block: { isActive, lead, title }, facts }: HeadingProps) => {
  return (
    <div className="block-heading">
      <h4 className="map-block-name">{title}</h4>
      {Option.isSome(lead) && <p className="block-lead">{lead.value}</p>}
      {!isActive && <Facts facts={facts} />}
    </div>
  );
};

/**
 * One piece of work. What belongs together stands in one element, so that the block has one distance between all of
 * them: what goes on has its facts in a group of their own, what waits has them under its title.
 */
export const Block = ({ block, isDrawn }: BlockProps): ReactElement => {
  const { details, isActive, links, next, status, warning } = block;
  const [shown, unseen] = isDrawn ? [Option.none<string>(), next] : [next, Option.none<string>()];
  const facts = [...details, ...Option.toArray(shown)];
  const isApart = isActive && Array.isReadonlyArrayNonEmpty(facts);

  return (
    <div className="map-block block" data-active={isActive}>
      {Option.isSome(status) && <p className="block-status">{status.value}</p>}
      <Heading block={block} facts={facts} />
      {isApart && (
        <div className="block-facts">
          <Facts facts={facts} />
        </div>
      )}
      {Option.isSome(unseen) && <p className="block-next">{unseen.value}</p>}
      {Option.isSome(warning) && <p className="block-warning">{warning.value}</p>}
      <Marks links={links} />
    </div>
  );
};
