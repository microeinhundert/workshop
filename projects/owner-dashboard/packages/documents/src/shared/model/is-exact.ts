import { Context, Function } from 'effect';

/**
 * Whether a document is refused for what is wrong in it, as a writer is held to. The page takes that for absent.
 */
export const IsExact = Context.Reference<boolean>('@microeinhundert/owner-dashboard-documents/shared/model/is-exact/IsExact', {
  defaultValue: Function.constFalse,
});
