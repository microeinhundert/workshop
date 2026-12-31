# @microeinhundert/owner-dashboard-page

This app is the Dashboard's page, built with Effect and React. It is a static page: its build is a folder of files that need no server of their own and reach no other host. It reads its documents from the database that Claude gives an artifact.

![The page in a wide window: a yellow top with how much waits for the owner and the next thing to do, then the merges, the steps, the decisions, the map of the work and the log.](tests/pictures/owner-dashboard-page-page-main.png)

The app is private.

## Usage

Run `npm ci` at the repository root. Then run these commands in this folder:

```sh
npm run storybook   # open the page and its parts, with invented documents
npm run test        # test the page, its parts and their pictures
npm run build       # build the page, into dist/
```

The build alone says that the dashboard did not load: only Claude gives it a database.
