import { definePreview } from '@microeinhundert/storybook/preview';

import styles from '#.storybook/ground.css?inline';

export default definePreview({
  ground: '#f5f5f1',
  styles,
  tags: ['autodocs'],
  windows: {
    large: {
      height: 900,
      name: 'Desktop',
      width: 1280,
    },
    small: {
      height: 1100,
      name: 'Phone',
      width: 390,
    },
  },
});
