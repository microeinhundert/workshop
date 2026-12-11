# @microeinhundert/studio-sites-checkout

Prepares a checkout of the `projects/studio/apps/site/` subtree for ChatGPT Sites, written with Effect. ChatGPT Sites builds the subtree on its own, without the other workspace packages or the root lockfile; the command vendors what the Site needs into the checkout's `vendor/` and writes its lockfile, so `npm ci && npm run build` works there. Private: it is not published.

## Usage

Run it from the repository with its dependencies installed:

```sh
node projects/studio/packages/sites-checkout/src/app/cli.ts <checkout of the projects/studio/apps/site/ subtree>
```

Do not commit the prepared checkout back into `projects/studio/apps/site/`.
