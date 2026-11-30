import { Array, Function, Option, String } from 'effect';
import { Headers, HttpMethod } from 'effect/http';
import type { Connect } from 'vite-plus';

import type { HeaderEdit } from '#src/features/sign-in/model/sign-in-outcome.ts';
import type { SiteRequest } from '#src/features/sign-in/model/site-request.ts';

/**
 * The Node request Vite's development server hands each middleware.
 */
type IncomingMessage = Connect.IncomingMessage;

/**
 * The part of a Node response that answers without a body: the status line and headers, then the end.
 */
interface BareResponse {
  readonly writeHead: (
    status: number,
    headers: { readonly [key: string]: string },
  ) => {
    readonly end: () => void;
  };
}

/**
 * The view of a Node request that the sign-in emulation reads.
 */
export const siteRequest = (request: IncomingMessage): SiteRequest => {
  return {
    headers: Headers.fromInput(request.headers),
    method: Option.filter(Option.fromUndefinedOr(request.method), HttpMethod.isHttpMethod),
    remoteAddress: Option.fromUndefinedOr(request.socket.remoteAddress),
    url: Option.getOrElse(Option.fromUndefinedOr(request.url), Function.constant('/')),
  };
};

/**
 * Removes a header from a Node request, from both its parsed `headers` and its `rawHeaders` name-value list.
 */
const removeHeader = (request: IncomingMessage, name: string) => {
  const pairs = Array.chunksOf(request.rawHeaders, 2);

  const kept = Array.filter(pairs, ([rawName]) => {
    return String.toLowerCase(rawName) !== name;
  });

  delete request.headers[name];
  request.rawHeaders.splice(0, request.rawHeaders.length, ...Array.flatten(kept));
};

/**
 * Applies one header edit to a Node request: removes the header, then appends it with its new value if there is one.
 */
const editHeader = (request: IncomingMessage, [name, value]: HeaderEdit) => {
  removeHeader(request, name);

  if (Option.isNone(value)) {
    return;
  }

  request.headers[name] = value.value;
  request.rawHeaders.push(name, value.value);
};

/**
 * Edits the headers of the Node request that Vite forwards to the next middleware.
 */
export const editHeaders = (request: IncomingMessage, edits: readonly HeaderEdit[]) => {
  Array.forEach(edits, (edit) => {
    editHeader(request, edit);
  });
};

/**
 * Answers a Node request with a status and headers and no body.
 */
export const answer = (response: BareResponse, status: number, headers: { readonly [key: string]: string }) => {
  response.writeHead(status, headers).end();
};
