---
'@microeinhundert/harness-kit': minor
---

`protected-paths` matches its globs ignoring case on macOS and Windows, whose file systems do: `.ENV` or `x.PEM` is refused for `.env*` or `*.pem`, in shell writes, in the plain names of raw command text and in the code an interpreter runs (the text a refusal names is then in lower case). On Linux the match stays exact. The reading of interpreter code also costs the same for a glob of twenty wildcards as for one (a lazily built automaton instead of a scan over every live state), so a glob such as `*a*a*a…b` over a 4 MiB script no longer takes seconds.
