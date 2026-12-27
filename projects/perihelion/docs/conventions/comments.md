# Comments

The comments of the C++, C# and HLSL follow the rules of the repository's TypeScript. `npm run comments -- --since <commit>` holds the lines changed since a commit to what a tool can see of them, `npm run comments -- <files>` whole files, `--fix` lays the comments of C++ and HLSL out (those of C# are written by hand), and [What checks which rule](checks.md) names the rule each finding carries:

- **A doc comment on every declaration**, in headers, `.cpp` files, shaders and build files alike: every type, function, method, member, constant, enumerator, alias and macro, a private or file-local one, an argument of a Slate widget (`SLATE_ATTRIBUTE`, `SLATE_EVENT`), a specification with its helpers and a lambda held in a named variable included. It stands right above the declaration, above its `UPROPERTY`, `UCLASS` or `template` line where it has one, and the editor shows it as the tooltip. A definition of what a header declares (`FDesk::Advance`, a function of a named namespace in a `.cpp`), a type declared ahead and a friend carry none, since their declaration does.
- **Always the block form**, with each comment line within 120 columns, a tab of its indentation counted as four:

  ```cpp
  /**
   * The LED wall, 26 by 17 m.
   */
  ```

- **A member is documented on the member**: the comment of a class, struct, enum or specification says what the type is as a whole and names none of its own members in backticks.
- **A comment says what the thing is now**, never what it was or is yet to be, and is not labelled with an issue's number.
- **A section is cited as a path with its anchor** (`projects/perihelion/docs/conventions/hlsl.md#names-constants-and-parameters`), the path from the repository's root and in one piece; a document cited as a whole is written the same way, without an anchor.

## What a reader holds

No tool can judge what a comment says, so a reader holds these:

- **The design's words.** A doc comment says what the thing is or does as the design sheet would (`the LED wall, 26 by 17 m`), and does not repeat its name; where a measurement comes from is written once, in the design sheet.
- **An inline `//` comment gives a reason the code cannot show**: a trap in the engine, a measured figure's source. The tool finds the plain cases of any other (a label such as `// The booth set.`, a comment that only spells the names of the line below, a comment that heads a group of declarations); one that tells in its own words what the next lines do also goes, and a function that needs one to say what it does needs a better name.
- **History in plain words.** `now`, `new`, `was` and `no longer` also tell of the show as it is (the new prism swings in, a file a run no longer writes), so the tool leaves them; a comment that means the code by them is rewritten, and an issue's number stands only behind a reason that comes from it.
- **A comment shared by several declarations**, which documents the first alone: each of the others gets its own.
