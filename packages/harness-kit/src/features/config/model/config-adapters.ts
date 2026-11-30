import { Array, Duration, Effect, Function, Option, pipe, Record, Result, String } from 'effect';

import { type ConfigFile, invalidConfig } from '#src/features/config/model/config-file.ts';
import type { AdapterEntry } from '#src/features/config/model/harness-config.ts';

/**
 * How long one call of an adapter may take when its entry gives no `timeoutMillis`.
 */
const DEFAULT_ADAPTER_TIMEOUT = Duration.seconds(10);

/**
 * An adapter of a loaded configuration: its name, the executable it runs (resolved against the folder of the
 * configuration that names it) and how long one call may take.
 */
export interface ConfiguredAdapter {
  readonly executable: string;
  readonly name: string;
  readonly timeout: Duration.Duration;
}

/**
 * The adapters a configuration file names, with each executable path that starts with `.` resolved by the given
 * function against the file's folder.
 */
export const fileAdapters = (adapters: { readonly [Name in string]: AdapterEntry }, resolve: (executable: string) => string) => {
  return Array.map(Record.toEntries(adapters), ([name, entry]): ConfiguredAdapter => {
    return {
      executable: pipe(entry.executable, String.startsWith('.')) ? resolve(entry.executable) : entry.executable,
      name,
      timeout: Option.match(Option.fromUndefinedOr(entry.timeoutMillis), {
        onNone: Function.constant(DEFAULT_ADAPTER_TIMEOUT),
        onSome: Duration.millis,
      }),
    };
  });
};

/**
 * Whether two adapters run the same executable with the same timeout.
 */
const sameAdapter = (central: ConfiguredAdapter, local: ConfiguredAdapter) => {
  return central.executable === local.executable && Duration.equals(central.timeout, local.timeout);
};

/**
 * The adapters of a configuration that extends another: the extended configuration's, then the local ones with new
 * names. A local adapter with the name of an extended one must be the same adapter, since a different one could answer
 * the extended configuration's Policies otherwise.
 */
export const extendAdapters = (file: ConfigFile, adapters: { readonly central: readonly ConfiguredAdapter[]; readonly local: readonly ConfiguredAdapter[] }) => {
  const changed = Array.filterMap(adapters.local, (local) => {
    const central = Array.findFirst(adapters.central, (adapter) => {
      return adapter.name === local.name;
    });

    if (
      Option.exists(central, (adapter) => {
        return !sameAdapter(adapter, local);
      })
    ) {
      return Result.succeed(local.name);
    }

    return Result.failVoid;
  });

  if (Array.isReadonlyArrayNonEmpty(changed)) {
    return Effect.fail(invalidConfig(file, `it changes the adapters ${Array.join(changed, ', ')} of the configuration it extends; name a new adapter instead`));
  }

  return Effect.succeed(
    Array.unionWith(adapters.central, adapters.local, (central, local) => {
      return central.name === local.name;
    }),
  );
};
