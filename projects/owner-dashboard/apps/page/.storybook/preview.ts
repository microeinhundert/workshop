import { definePreview } from '@microeinhundert/storybook/preview';

import styles from '#src/app/app.css?inline';

export default definePreview({
  ground: 'var(--color-ground)',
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
    // A picture shows nothing below its window, so the page is taken in one that holds all of it.
    wholeLarge: {
      height: 3160,
      name: 'Desktop, whole page',
      width: 1280,
    },
    wholeNarrow: {
      height: 5000,
      name: 'Narrowest phone, whole page',
      width: 320,
    },
    wholeSmall: {
      height: 5000,
      name: 'Phone, whole page',
      width: 390,
    },
  },
});
