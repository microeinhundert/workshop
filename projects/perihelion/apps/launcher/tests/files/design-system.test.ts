import { designSystemSuite } from '@microeinhundert/storybook/testing';

designSystemSuite({
  directory: `${import.meta.dirname}/../..`,
  parts: 'src/shared/ui',
  tokens: 'src/shared/ui/tokens.css',
});
