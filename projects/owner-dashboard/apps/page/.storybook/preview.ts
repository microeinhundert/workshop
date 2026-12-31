import { definePreview } from '@microeinhundert/storybook/preview';

import styles from '#src/app/app.css?inline';

export default definePreview({
  ground: '#ffffff',
  styles,
  tags: ['autodocs'],
  windows: {
    large: {
      height: 900,
      name: 'Desktop',
      width: 1280,
    },
    small: {
      height: 780,
      name: 'Phone',
      width: 390,
    },
  },
});
