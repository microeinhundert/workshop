import { Array, Context, Function, Match, Option, Result, Schema, String } from 'effect';
import { NetAddress } from 'effect/net';

/**
 * The names by which a program reaches its own machine, where nobody else can listen in or answer.
 */
const LOOPBACK_HOSTS = ['localhost', '127.0.0.1', '[::1]'];

/**
 * Whether an address leads to this machine.
 */
const isLoopback = ({ hostname }: URL) => {
  return Array.contains(LOOPBACK_HOSTS, hostname);
};

/**
 * Whether the Launcher asks an address for anything: over HTTPS, or over HTTP on this machine alone.
 */
const isSafeAddress = (address: URL) => {
  return Match.value(address.protocol).pipe(
    Match.when('https:', Function.constTrue),
    Match.when('http:', () => {
      return isLoopback(address);
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * The names that stand for this machine by themselves: `localhost` and every name below it, with or without the dot
 * that ends a full name.
 */
const LOCAL_NAME = /(?:^|\.)localhost\.?$/u;

/**
 * An IPv4 address that is written as an IPv6 one, as itself, and every other address as it is.
 */
const plainAddress = (address: NetAddress.IpAddress) => {
  if (NetAddress.isIpv4Address(address)) {
    return address;
  }

  return Option.getOrElse(NetAddress.fromIpv4Mapped(address), Function.constant(address));
};

/**
 * Whether an address says in any way that it leads to this machine, more ways than those {@link isLoopback} trusts. A
 * name of the network that resolves to this machine does not say so.
 */
const pointsHome = ({ hostname }: URL) => {
  // A URL writes an IPv6 address in brackets.
  const host = String.replaceAll(hostname, /^\[|\]$/gu, '');

  return Result.match(NetAddress.ipFromString(host), {
    onFailure: () => {
      return LOCAL_NAME.test(host);
    },
    onSuccess: (written) => {
      const address = plainAddress(written);

      return NetAddress.isLoopback(address) || NetAddress.isUnspecified(address);
    },
  });
};

/**
 * Whether a source whose list is at an address may lead the Launcher on to another one: to a safe one, and from
 * another machine to none that points at a program on this one.
 */
export const mayLeadTo = (list: URL, address: URL) => {
  if (pointsHome(address) && !isLoopback(list)) {
    return false;
  }

  return isSafeAddress(address);
};

/**
 * An address a person names for the Launcher to download from.
 */
export const SourceAddress = Schema.URLFromString.check(
  Schema.makeFilter((address) => {
    return isSafeAddress(address) || 'an https address, or an http address of this machine';
  }),
);

/**
 * Where Versions are downloaded from: the address of the signed Version list, and the Ed25519 public key that has to
 * have signed it.
 */
export const VersionSource = Schema.Struct({
  list: SourceAddress,
  publicKey: Schema.Uint8ArrayFromBase64,
});

/**
 * Where Versions are downloaded from.
 */
export type VersionSource = typeof VersionSource.Type;

/**
 * The source this build of the Launcher downloads the Stage from, none where it was built without one.
 */
export const LauncherStageSource = Context.Reference<Option.Option<VersionSource>>('@microeinhundert/perihelion-launcher/features/install/model/version-source/LauncherStageSource', {
  defaultValue: Option.none,
});
