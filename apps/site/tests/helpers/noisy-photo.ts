import { png } from '@microeinhundert/test-kit/features/images/lib/png-images.ts';

/**
 * A 1700×1700 PNG of RGB noise, about 8.3 MiB as stored and about 3.3 MiB as the upright JPEG 95 Studio sends: six fit
 * within the 20 MiB image set limit, seven do not.
 */
export const NOISY_PHOTO = png({
  height: 1700,
  noise: true,
  width: 1700,
});
