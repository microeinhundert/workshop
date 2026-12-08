import type { ImageGenerator } from '#src/features/generations/model/image-generator.ts';
import { measureProviderCall } from '#src/shared/lib/call-metrics.ts';

/**
 * The image provider with every generation call measured on the provider metrics.
 */
export const measuredGenerator = (generator: ImageGenerator): ImageGenerator => {
  return {
    download: (url, age) => {
      return measureProviderCall('download', generator.download(url, age));
    },
    poll: (url, key, timeout) => {
      return measureProviderCall('poll', generator.poll(url, key, timeout));
    },
    submit: (input, key) => {
      return measureProviderCall('submit', generator.submit(input, key));
    },
  };
};
