import type { ImageGenerator } from '@/features/generations/model/image-generator';
import { measureProviderCall } from '@/shared/lib/observability';

/**
 * The image provider with every generation call measured on the provider metrics.
 */
export const measuredGenerator = (generator: ImageGenerator): ImageGenerator => {
  return {
    download: (url) => {
      return measureProviderCall('download', generator.download(url));
    },
    poll: (url, key, timeout) => {
      return measureProviderCall('poll', generator.poll(url, key, timeout));
    },
    submit: (input, key) => {
      return measureProviderCall('submit', generator.submit(input, key));
    },
  };
};
