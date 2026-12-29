---
'@microeinhundert/workspace-checks': minor
---

`broken-link` reads the `href` and `src` of HTML tags and reports a link `[text][label]` whose label the file does not define. Two new options widen it: `extensions` names the endings of the files it reads (`['.md']` by default), and `repositoryUrls` the web addresses of your repository's own files, whose links it checks like relative ones.
