import { ArgTypes, Markdown, Primary, Stories, Subtitle, Title, useOf } from '@storybook/addon-docs/blocks';
import { Option } from 'effect';
import type { ReactElement } from 'react';

import { partDescription } from '#src/shared/model/part-description.ts';

/**
 * What a part is, in the words of the comment over its `meta`. Storybook's own block would show the comment's tags,
 * too.
 */
const DocsPageDescription = () => {
  const { preparedMeta } = useOf('meta', ['meta']);
  const description = partDescription(preparedMeta.parameters);

  return Option.isSome(description) && <Markdown>{description.value}</Markdown>;
};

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
      <DocsPageDescription />
      <Primary />
      <ArgTypes />
      <Stories includePrimary={false} />
    </>
  );
};
