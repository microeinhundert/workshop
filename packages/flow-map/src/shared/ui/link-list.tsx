import { Array, Struct } from 'effect';
import { Fragment, type ReactElement } from 'react';

import { keyed } from '#src/shared/model/keyed.ts';
import { TextLink } from '#src/shared/ui/text-link.tsx';

/**
 * Props of {@link LinkList}: where each link leads, and what it says.
 */
interface LinkListProps {
  readonly links: readonly {
    readonly label: string;
    readonly url: string;
  }[];
}

/**
 * Links one after another in a line of text, with commas between them.
 */
export const LinkList = ({ links }: LinkListProps): ReactElement => {
  return (
    <>
      {Array.map(keyed(links, Struct.get('url')), ({ item: { label, url }, key }, index) => {
        return (
          <Fragment key={key}>
            {index === 0 ? '' : ', '}
            <TextLink url={url}>{label}</TextLink>
          </Fragment>
        );
      })}
    </>
  );
};
