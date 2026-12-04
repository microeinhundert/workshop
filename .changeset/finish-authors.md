---
'@microeinhundert/harness-kit': minor
---

The `pull-request` Policy's `currency` section gains `finishAuthors` (logins whose finish comment counts, with the token `author` for the pull request's author; default `["author"]`) and `finishPattern` (a regular expression with a named group `sha` that replaces the marker's line rule; `config check` refuses one without the group), so a finish step that runs as a bot account can mark a pull request ready.
