import { definePreview } from '@microeinhundert/storybook/preview';

import styles from '#src/app/app.css?inline';

export default definePreview({
  ground: '#0a0a0b',
  styles,
  tags: ['autodocs'],
  windows: {
    large: {
      height: 900,
      name: 'Large window',
      width: 1440,
    },
    medium: {
      height: 720,
      name: 'Opening window',
      width: 1152,
    },
    small: {
      height: 600,
      name: 'Smallest window',
      width: 960,
    },
  },
});
