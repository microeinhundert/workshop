import { Array, Option, pipe, Predicate, Record, String } from 'effect';
import { UrlParams } from 'effect/http';

/**
 * The HTTP methods the Studio's own routes use; `GET` routes also answer `HEAD`.
 */
export type RouteMethod = 'GET' | 'POST';

/**
 * A route pattern without its optional trailing slash, `/rpc(/)` read as `/rpc`.
 */
type PatternBody<Pattern extends string> = Pattern extends `${infer Body}(/)` ? Body : Pattern;

/**
 * The parameter a path segment captures, if it captures one: `:name` is a variable and `*name` the wildcard.
 */
type SegmentParameter<Segment extends string> = Segment extends `:${infer Name}` ? Name : Segment extends `*${infer Name}` ? Name : never;

/**
 * The names of the parameters a path captures, segment by segment.
 */
type PathParameters<Path extends string> = Path extends `${infer Head}/${infer Tail}` ? PathParameters<Tail> | SegmentParameter<Head> : SegmentParameter<Path>;

/**
 * The names of the parameters a route pattern captures.
 */
export type RouteParameters<Pattern extends string> = PathParameters<PatternBody<Pattern>>;

/**
 * The values a query string is printed from: absent (`null` or `undefined`) values are left out and an array repeats
 * its key.
 */
type SearchValue = null | number | string | undefined;

/**
 * The query parameters of a link.
 */
export interface HrefOptions {
  readonly searchParams?: Readonly<Record<string, readonly SearchValue[] | SearchValue>>;
}

/**
 * The arguments of a route's `href`: the values of its parameters, if it has any (more keys than it names are
 * ignored), then the query parameters.
 */
type HrefArguments<Pattern extends string> = readonly [RouteParameters<Pattern>] extends readonly [never]
  ? readonly [params?: null | undefined, options?: HrefOptions]
  : readonly [params: Readonly<Record<RouteParameters<Pattern>, number | string>> & Readonly<Record<string, unknown>>, options?: HrefOptions];

/**
 * An absolute path a router registers a route under.
 */
export type RoutePath = `/${string}`;

/**
 * One route of the Studio: its method, its pattern, the paths a router registers it under and the link that prints it.
 */
export interface Route<Pattern extends string> {
  readonly href: (...args: HrefArguments<Pattern>) => string;
  readonly method: RouteMethod;
  readonly paths: readonly RoutePath[];
  readonly source: Pattern;
}

/**
 * What a router and the logs need of any route: its method, the paths it is registered under and its pattern.
 */
export type RouteDescription = Pick<Route<string>, 'method' | 'paths' | 'source'>;

/**
 * A variable captures one segment, which holds no `/` and no `.`.
 */
const VARIABLE_PATTERN = '([^./]+)';

/**
 * The values a link's parameters hold, by name.
 */
type ParameterValues = Readonly<Record<string, unknown>>;

/**
 * The text of a pattern without its optional trailing slash, `/rpc(/)` read as `/rpc`.
 */
const withoutOptionalSlash = (source: string) => {
  if (pipe(source, String.endsWith('(/)'))) {
    return pipe(source, String.slice(0, -3));
  }

  return source;
};

/**
 * A segment's pattern as the router registers it: a variable only matches a run without `/` or `.` and the wildcard
 * is the router's own.
 */
const routerSegment = (segment: string) => {
  if (pipe(segment, String.startsWith(':'))) {
    return String.concat(segment, VARIABLE_PATTERN);
  }

  if (pipe(segment, String.startsWith('*'))) {
    return '*';
  }

  return segment;
};

/**
 * Whether a path is absolute, as every pattern of the Studio is.
 */
const isRoutePath = (path: string): path is RoutePath => {
  return pipe(path, String.startsWith('/'));
};

/**
 * The paths a router registers a pattern under: an optional trailing slash, `/rpc(/)`, is registered with and without.
 */
const routerPaths = (source: string) => {
  const segments = Array.map(String.split(withoutOptionalSlash(source), '/'), routerSegment);
  const path = Array.join(segments, '/');

  if (pipe(source, String.endsWith('(/)'))) {
    return Array.filter([path, String.concat(path, '/')], isRoutePath);
  }

  return Array.filter([path], isRoutePath);
};

/**
 * Percent-encodes the dots of a segment, so that a value of dots cannot read as a dot segment or end a variable.
 */
const encodeDots = String.replaceAll('.', '%2E');

/**
 * A path variable's value as it is printed: every character a segment could not hold is percent-encoded, dots too.
 */
const variableHref = (value: string) => {
  return pipe(encodeURIComponent(value), encodeDots);
};

/**
 * A wildcard's value as it is printed: its segments percent-encoded, with a lone `.` or `..` kept from reading as a
 * dot segment.
 */
const wildcardHref = (value: string) => {
  const segments = Array.map(String.split(value, '/'), (segment) => {
    if (segment === '.' || segment === '..') {
      return encodeDots(segment);
    }

    return encodeURIComponent(segment);
  });

  return Array.join(segments, '/');
};

/**
 * The text a parameter's value prints as; a missing value prints as nothing.
 */
const parameterText = (params: ParameterValues, name: string) => {
  const value = Record.get(params, name);

  if (Option.isSome(value) && (Predicate.isString(value.value) || Predicate.isNumber(value.value))) {
    return `${value.value}`;
  }

  return '';
};

/**
 * A pattern segment as it is printed from the parameters' values.
 */
const segmentHref = (params: ParameterValues) => {
  return (segment: string) => {
    const name = pipe(segment, String.slice(1));

    if (pipe(segment, String.startsWith(':'))) {
      return variableHref(parameterText(params, name));
    }

    if (pipe(segment, String.startsWith('*'))) {
      return wildcardHref(parameterText(params, name));
    }

    return segment;
  };
};

/**
 * The query string of a link, without its `?`: absent values left out, an array's items under one key.
 */
const searchOf = (searchParams: NonNullable<HrefOptions['searchParams']>) => {
  const entries = Array.flatMap(Record.toEntries(searchParams), ([key, value]) => {
    const present = Array.filter(Array.ensure(value), Predicate.isNotNullish);

    return Array.map(present, (item): readonly [string, string] => {
      return [key, `${item}`];
    });
  });

  return UrlParams.toString(entries);
};

/**
 * Prints a pattern as the path of a link, with the given query parameters.
 */
const hrefOf = (source: string, params: null | ParameterValues | undefined, options: HrefOptions | undefined) => {
  const path = pipe(withoutOptionalSlash(source), String.split('/'), Array.map(segmentHref(params ?? {})), Array.join('/'));
  const search = searchOf(options?.searchParams ?? {});

  if (String.isEmpty(search)) {
    return path;
  }

  return `${path}?${search}`;
};

/**
 * A route of the given method and pattern.
 */
const route = <Pattern extends string>(method: RouteMethod, source: Pattern): Route<Pattern> => {
  return {
    href: (...args: HrefArguments<Pattern>) => {
      const [params, options] = args;

      return hrefOf(source, params, options);
    },
    method,
    paths: routerPaths(source),
    source,
  };
};

/**
 * A route answering `GET` and `HEAD`, for a pattern with `:variables` (which hold no `/` or `.`), a final `*wildcard`
 * (which holds the rest of the path) or an optional trailing `(/)`.
 */
export const get = <Pattern extends string>(source: Pattern) => {
  return route('GET', source);
};

/**
 * A route answering `POST`.
 */
export const post = <Pattern extends string>(source: Pattern) => {
  return route('POST', source);
};
