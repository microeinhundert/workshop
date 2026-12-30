import type { ByteSize } from 'effect';

/**
 * What the machine has for work that runs side by side: how many threads its processor
 * runs at once, those of a virtual machine or a container included, and its memory.
 */
export interface HostResources {
  readonly memory: ByteSize.ByteSize;
  readonly threads: number;
}
