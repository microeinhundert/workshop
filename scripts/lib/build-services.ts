import { NodeCrypto, NodeServices } from '@effect/platform-node';
import { Layer } from 'effect';

/**
 * Node implementations of the services the build scripts use: file system, paths and the SHA-256 digest.
 */
export const BUILD_SERVICES = Layer.mergeAll(NodeServices.layer, NodeCrypto.layerDigest);
