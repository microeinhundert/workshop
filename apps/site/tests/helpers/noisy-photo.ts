import { png } from '@studio/test-kit/features/images/lib/png-images.ts';

import { IMAGE_WORK_TIMEOUT } from '#tests/helpers/image-work-timeout.ts';

/**
 * A 1700×1700 PNG of RGB noise, about 8.3 MiB as stored and about 3.3 MiB as the upright JPEG 95 Studio sends: six fit
 * within the 20 MiB image set limit, seven do not.
 */
export const NOISY_PHOTO = png({
  height: 1700,
  noise: true,
  width: 1700,
});

/**
 * How long a case that stores and re-encodes several noisy photos may take: the suites' shared image-work timeout.
 * Encoding them takes about 2.5 seconds alone, and far longer under coverage while the other suites load the machine.
 */
export const NOISY_PHOTO_TIMEOUT = IMAGE_WORK_TIMEOUT;
