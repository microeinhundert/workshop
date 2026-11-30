import { bannedMembersRule } from '../../shared/lib/banned-members.ts';

/**
 * Bans transferring or keeping open the request scope by hand (`HttpEffect.scopeTransferToStream` and
 * `HttpEffect.scopeDisableClose`). `toWebHandlerWith` transfers the scope to every stream body it sends and leaves a
 * body it omits (a `HEAD` answer, a `204`, a `304`) alone, so a handler that transfers it itself leaves the request
 * scope open whenever its body is never started, and never aborts the provider fetch the scope holds. A handler
 * returns its `HttpServerResponse.stream` as it is.
 */
export const noManualScopeTransfer = bannedMembersRule({
  description: 'Disallow HttpEffect.scopeTransferToStream and HttpEffect.scopeDisableClose, which the web handler applies to the bodies it sends.',
  members: ['HttpEffect.scopeDisableClose', 'HttpEffect.scopeTransferToStream', 'http.HttpEffect.scopeDisableClose', 'http.HttpEffect.scopeTransferToStream'],
  message:
    'The web handler transfers the request scope to every stream body it sends and skips the bodies it omits, such as a `HEAD` answer; a manual transfer leaves the scope open when the body is never started. Return the `HttpServerResponse.stream` as it is.',
  messageId: 'manualScopeTransfer',
});
