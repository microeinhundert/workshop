import formatter from '@wasm-fmt/clang-format/package.json' with { type: 'json' };
import { Array, Duration, String } from 'effect';

/**
 * The major version of the LLVM the workspace pins: the pinned clang-format's (`@wasm-fmt/clang-format`, whose version
 * is LLVM's), so the formatter and the lint parse the C++ alike and one pin moves both.
 */
export const PINNED_MAJOR = Array.headNonEmpty(String.split(formatter.version, '.'));

/**
 * How long `brew --prefix` and `clang-tidy --version` may take
 * before they are stopped: each answers in well under a second.
 */
export const QUERY_DEADLINE = Duration.seconds(30);
