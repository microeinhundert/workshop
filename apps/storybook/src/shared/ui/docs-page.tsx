import { ArgTypes, Description, Primary, Stories, Subtitle, Title } from '@storybook/addon-docs/blocks';
import type { ReactElement } from 'react';

/**
 * The docs page of a part: what it is, its main story, its props and its other stories. The props are a table and no
 * controls, since the stories stand in frames of their own here, which no control of this page reaches; the page of
 * each story has them.
 */
export const DocsPage = (): ReactElement => {
  return (
    <>
      <Title />
      <Subtitle />
      <Description />
      <Primary />
      <ArgTypes />
      <Stories includePrimary={false} />
    </>
  );
};
