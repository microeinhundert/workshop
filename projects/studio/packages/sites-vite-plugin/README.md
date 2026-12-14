# @microeinhundert/studio-sites-vite-plugin

The ChatGPT Sites Vite plugin, rebuilt on Effect: emulated ChatGPT sign-in for loopback requests during development, and the hosting manifest in the build output. Private: it is not published.

## Usage

```ts
import { sitesVitePlugin } from '@microeinhundert/studio-sites-vite-plugin';

export default defineConfig({
  plugins: [...sitesVitePlugin()],
});
```

## Reference

`sitesVitePlugin()` returns two plugins:

- The hosting manifest: after every `vp build` it copies the project's `.openai/hosting.json` into `dist/.openai/hosting.json`.
- The local sign-in, below, which runs in `vp dev` only.

### Local sign-in

A middleware emulates the sign-in the Sites platform provides in production:

- Identity headers a client sends (`oai-authenticated-user-*`) are always dropped.
- Only a request from this machine to a loopback host that addresses that host may sign in; any other request to a sign-in path gets `403`, and any other request reaches the application signed out.
- `GET /signin-with-chatgpt` signs in and `GET` or `POST /signout-with-chatgpt` signs out; both redirect to `return_to` when it stays on this origin.
- From this machine, `/callback` gets `501`: only the Sites platform completes a real sign-in.
- The application never sees the sign-in cookie; while the browser is signed in, it receives the local account's identity headers instead.

`LOCAL_SIGN_IN_COOKIE` is the name and value of the sign-in cookie, and `signInPathTo(returnTo)` the path that signs in and returns to a page: a tool that drives the dev server signs a browser in with them instead of restating either.

## Development

What to do when the original changes is in [`AGENTS.md`](AGENTS.md).

## License

MIT, copyright OpenAI: the behaviour follows the official ChatGPT Sites plugin, and [`LICENSE`](LICENSE) keeps its notice.
