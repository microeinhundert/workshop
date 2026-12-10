import { argumentGrammar, type ParsedOption, readArguments } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Function, Option, pipe, String } from 'effect';

/**
 * A `gh api` command line as its words read: the endpoint (`graphql` or a REST path), the method it was given, the
 * values of its fields (`-f`, `-F`, `--raw-field`, `--field`, as `name=value`) and whether it sends a body from a file
 * (`--input`).
 */
export interface GhApiCall {
  readonly endpoint: Option.Option<string>;
  readonly fields: readonly string[];
  readonly input: boolean;
  readonly method: Option.Option<string>;
}

/**
 * How the words of `gh api` read: its options that take a value, which a short one may carry in the same word
 * (`-XPATCH`, `-fbody=x`) and a cluster of flags may end in (`-iX PUT`), and a long one after `=`.
 */
const API_GRAMMAR = argumentGrammar(['-F', '-H', '-X', '-f', '-p', '-q', '-t', '--cache', '--field', '--header', '--hostname', '--input', '--jq', '--method', '--preview', '--raw-field', '--template'], {
  attached: true,
  clusters: true,
});

/**
 * The options that give a field.
 */
const FIELD_OPTIONS = ['-F', '-f', '--field', '--raw-field'];

/**
 * The options that give the method.
 */
const METHOD_OPTIONS = ['-X', '--method'];

/**
 * The call with the given option noted: a field, the method or the input.
 */
const withOption = (call: GhApiCall, option: ParsedOption): GhApiCall => {
  const value = Option.getOrElse(option.value, Function.constant(''));

  if (Array.contains(FIELD_OPTIONS, option.name)) {
    return {
      ...call,
      fields: Array.append(call.fields, value),
    };
  }

  if (Array.contains(METHOD_OPTIONS, option.name)) {
    return {
      ...call,
      method: Option.some(value),
    };
  }

  return {
    ...call,
    input: call.input || option.name === '--input',
  };
};

/**
 * The path a call's endpoint names, as the kind of the call is read from: without a leading or trailing `/` and
 * without its query, so `/graphql` is `graphql` and `repos/o/r/pulls/1/merge/?x=1` ends in `/merge`.
 */
export const endpointPath = (call: GhApiCall) => {
  return pipe(Option.getOrElse(call.endpoint, Function.constant('')), String.replace(/\?.*$/u, ''), String.replaceAll(/^\/+|\/+$/gu, ''));
};

/**
 * Reads the words of a `gh api` command line after `api`: the first operand is the endpoint.
 */
export const readGhApiCall = (words: readonly string[]): GhApiCall => {
  const { operands, options } = readArguments(words, API_GRAMMAR);

  return Array.reduce(
    options,
    {
      endpoint: Array.head(operands),
      fields: [],
      input: false,
      method: Option.none(),
    },
    withOption,
  );
};
