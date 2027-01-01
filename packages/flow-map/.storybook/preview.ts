import { definePreview } from '@microeinhundert/storybook/preview';

import styles from '#.storybook/ground.css?inline';

export default definePreview({
  ground: 'var(--color-ground-tinted)',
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
