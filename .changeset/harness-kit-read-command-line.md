---
'@microeinhundert/harness-kit': minor
---

`readCommandLine(input)` reads the command line of a Bash call for a Policy of your own. It gives the commands the line runs, each with its program, its arguments, the folder it runs in and the programs it stands behind (`sudo`, `sh -c`), and the files the line's redirections write. What the line does not tell, such as a folder after `cd "$DIR"`, is an `Option.none`, never a guess, and `isComplete` is false for a line that could not be read whole. The page on writing a custom Policy has a worked example.
