import { Config, Function, Option, pipe, String } from 'effect';

/**
 * Where `vp dev` keeps its local R2 bucket and D1 database (`persistState` of the Cloudflare plugin): the folder the
 * `STUDIO_STATE_FOLDER` environment variable names (browser testing gives every run one of its own, so two dev servers
 * at once never open the same database), and `.cloudflare/state` of the Site (`true`) when it is unset or empty, as a
 * variable cleared in a shell (`STUDIO_STATE_FOLDER=`) is, since an empty path would put the state in the Site's root.
 */
export const PERSIST_STATE = Config.String('STUDIO_STATE_FOLDER').pipe(
  Config.option,
  Config.map((folder) => {
    return pipe(
      folder,
      Option.filter(String.isNonEmpty),
      Option.match({
        onNone: Function.constTrue,
        onSome: (path) => {
          return {
            path,
          };
        },
      }),
    );
  }),
);
