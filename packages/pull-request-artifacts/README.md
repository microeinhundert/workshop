# @microeinhundert/pull-request-artifacts

This package shows pictures in the "Artifacts" tab of a pull request on GitHub, without a commit. It makes one HTML page from the pictures and publishes it. The package is private.

## Usage

```ts
import { picturePage, publishArtifact, webPicture } from '@microeinhundert/pull-request-artifacts';
import { Effect, Option } from 'effect';

const publishMenu = Effect.gen(function* () {
  const menu = yield* webPicture('menu.png');
  const html = picturePage('Menu', [{ figures: [{ caption: 'After', picture: Option.some(menu) }], heading: 'The open menu' }]);

  yield* publishArtifact({ name: 'menu', pullRequest: 42, repository: 'octo-org/site' }, html);
});
```

To see the tab, turn on "Pull Request Artifacts" under "Feature preview" in the menu of your GitHub account.

## Reference

- `webPicture(file)` reads a PNG file and gives a smaller WebP picture in Base64. It refuses every other kind of file.
- `picturePage(title, sections)` gives the HTML page. Each section has a heading and its pictures side by side.
- `publishArtifact(artifact, html)` publishes the page. It replaces an earlier page that the same account published with the same name.
- `removeArtifact(artifact)` removes the page. It does nothing if there is none.

The last two run `gh`, which must be signed in or have `GH_TOKEN`. The token needs write access to pull requests.

## Limits

- The feature of GitHub is a preview, and it can change.
- GitHub limits the size of a page. In a cloud session, the limit is about 1.5 MB. Publish many large pictures as more than one artifact.

## Development

Contributors read [`AGENTS.md`](AGENTS.md).
