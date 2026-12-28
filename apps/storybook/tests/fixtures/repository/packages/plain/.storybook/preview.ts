import { definePreview } from '@microeinhundert/storybook/preview';

import styles from '#src/app.css?inline';

export default definePreview({
  ground: '#fff',
  styles,
  tags: ['autodocs'],
  windows: {
    small: {
      height: 480,
      name: 'Small',
      width: 640,
    },
  },
});
