import { Context } from 'effect';
import type { HttpClient } from 'effect/http';

/**
 * The HTTP client files are uploaded with, one that sends a stream under the `content-length` it is given: `fetch`
 * sends every stream chunked, without its length. It follows no redirect, so that the token it
 * sends reaches no other host. The command line gives it Node's own HTTP client.
 */
export class UploadClient extends Context.Service<UploadClient, HttpClient.HttpClient>()('@microeinhundert/release-kit/shared/api/github-upload-client/UploadClient') {}
