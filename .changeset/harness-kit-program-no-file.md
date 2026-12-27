---
'@microeinhundert/harness-kit': patch
---

The Policies that judge the files a `Bash` call writes, such as `new-file` and those that protect files, name the right files of an edit in place:

- The program of `perl -pi -e '<program>' file` and `ruby -i -pe '<program>' file`, and the script of `perl -pi fix.pl file`, are no edited files. Only `file` is.
- `awk -i inplace '<program>' file` and its `gawk` form edit `file`, which these Policies did not see before.
