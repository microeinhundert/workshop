import { NodeHttpClient } from '@effect/platform-node';
import { Effect, Function, Layer } from 'effect';
import { SecureRandom, Signature } from 'effect/crypto';
import { HttpClient } from 'effect/http';

/**
 * The network, as a download uses it. A request makes no span and carries no trace: the address of a download may hold
 * a token, and whoever serves it is told nothing of the Launcher.
 */
const downloadClientLayer = Layer.effect(HttpClient.HttpClient, Effect.map(HttpClient.HttpClient, HttpClient.transformResponse(Effect.provideService(HttpClient.TracerDisabledWhen, Function.constTrue)))).pipe(Layer.provide(NodeHttpClient.layerUndici));

/**
 * What reads a signed Version list off its source, and downloads from there: the network, and signatures.
 */
export const sourceAccessLayer = Layer.merge(downloadClientLayer, Signature.layerWebCrypto.pipe(Layer.provide(SecureRandom.layerWebCrypto)));
