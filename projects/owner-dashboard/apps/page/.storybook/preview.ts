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
    // A picture shows nothing below its window, so the page is taken in one that holds all of it.
    wholeLarge: {
      height: 1900,
      name: 'Desktop, whole page',
      width: 1280,
    },
    wholeSmall: {
      height: 2400,
      name: 'Phone, whole page',
      width: 390,
    },
  },
});
