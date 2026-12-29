import { definePreview } from '@microeinhundert/storybook/preview';

import styles from '#src/app/app.css?inline';

export default definePreview({
  ground: '#0a0a0b',
  styles,
  tags: ['autodocs'],
  undecided: [
    {
      reason: 'The page Colour measures each colour of the light on the ground, and its test fails below 4.5 : 1.',
      rule: 'color-contrast',
      target: '.figure',
    },
    {
      reason: 'The notice has the colours of the same light on the same ground, which the page Colour measures one by one.',
      rule: 'color-contrast',
      target: '.notice-value',
    },
    {
      reason: 'The name is the sign of the app over a picture, which needs no contrast, and its light is said in words beside it.',
      rule: 'color-contrast',
      target: '.name-letters',
    },
    {
      reason: 'The name is a sign and no heading: the title of each screen is its heading, which the kept trees show.',
      rule: 'p-as-heading',
      target: '.name-letters',
    },
  ],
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
