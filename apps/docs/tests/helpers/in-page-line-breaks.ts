// The functions in this module run inside the browser page, which is sent only the source text of each: it references
// no import, constant or other function of the module and defines its helpers in its own body. The override for the
// `in-page-*.ts` modules in `vite.config.ts` says what else that changes.

/**
 * The code in the page's tables that breaks inside a word, as it stands with a `⏎` where it
 * does: between two letters or digits, or between one and the quote beside it. A name may break
 * before a capital, as `setColour⏎Presets` does. A column of a table is narrow, so its names
 * may break where a reader breaks them, but a word in one never does, however wide it is.
 */
export const measureSplitTableWords = (): readonly string[] => {
  /**
   * The characters below a node, each with the top of the line it stands on.
   */
  const charactersOf = (
    node: Node,
  ): readonly {
    readonly text: string;
    readonly top: number;
  }[] => {
    if (!(node instanceof Text)) {
      return [...node.childNodes].flatMap(charactersOf);
    }

    return node.data.split('').map((text, index) => {
      const range = document.createRange();

      range.setStart(node, index);
      range.setEnd(node, index + 1);

      return {
        text,
        top: range.getBoundingClientRect().top,
      };
    });
  };

  /**
   * Whether two characters stand inside one word, where a reader breaks nothing.
   */
  const isInWord = (pair: string): boolean => {
    return /[\p{L}\p{N}]["'\p{L}\p{N}]|["'][\p{L}\p{N}]/u.test(pair) && !/[\p{Ll}\p{N}]\p{Lu}/u.test(pair);
  };

  return [...document.querySelectorAll('.prose table code')].flatMap((code) => {
    const characters = charactersOf(code);

    const shown = characters
      .map(({ text, top }, index) => {
        const previous = characters[index - 1];

        if (previous === undefined || top <= previous.top || !isInWord(previous.text + text)) {
          return text;
        }

        return `⏎${text}`;
      })
      .join('');

    if (!shown.includes('⏎')) {
      return [];
    }

    return [shown];
  });
};

/**
 * A character of some code: where it stands, in CSS pixels, and the box whose lines it stands on.
 */
interface Letter {
  readonly box: Element;
  readonly place: DOMRect;
}

/**
 * Every name in the landing page's code, the command it starts with and the lines of its demo, that breaks although a
 * line holds it whole: a stretch without a space that ends at an equals sign, or, where that is wider than its line,
 * its pieces up to each slash. A line has the width of the page, so a name on it stays whole at its hyphens too, and a
 * piece that no line holds may break anywhere. The code a caption quotes is part of a sentence and left out. A page
 * that shows no code is named too, since nothing would be measured on it.
 */
export const measureSplitLandingNames = (): readonly string[] => {
  /**
   * The texts inside a node, in their order.
   */
  const textsIn = (node: Node): readonly Text[] => {
    if (node instanceof Text) {
      return [node];
    }

    return [...node.childNodes].flatMap(textsIn);
  };

  /**
   * The nearest box around an element's text that is no part of a line itself, whose room its lines have.
   */
  const lineBox = (element: Element): Element => {
    if (!getComputedStyle(element).display.startsWith('inline') || element.parentElement === null) {
      return element;
    }

    return lineBox(element.parentElement);
  };

  /**
   * How wide the lines in a box are, in CSS pixels.
   */
  const lineWidth = (box: Element): number => {
    const { paddingLeft, paddingRight } = getComputedStyle(box);

    return box.clientWidth - Number(paddingLeft.replace('px', '')) - Number(paddingRight.replace('px', ''));
  };

  /**
   * The characters of some code: where each stands, and the box whose lines it stands on.
   */
  const lettersOf = (code: Element): readonly Letter[] => {
    return textsIn(code).flatMap((text) => {
      const box = lineBox(text.parentElement ?? code);

      return text.data.split('').map((_, index) => {
        const range = document.createRange();

        range.setStart(text, index);
        range.setEnd(text, index + 1);

        return {
          box,
          place: range.getBoundingClientRect(),
        };
      });
    });
  };

  /**
   * The stretches of a text that a pattern finds, each with the characters it stands in.
   */
  const stretches = (text: string, letters: readonly Letter[], pattern: RegExp) => {
    return [...text.matchAll(pattern)].map(({ 0: stretch, index }) => {
      return {
        letters: letters.slice(index, index + stretch.length),
        stretch,
      };
    });
  };

  /**
   * How wide a stretch is, how wide the line it stands on is, and whether it breaks. Text that runs on in another box
   * without a space is another stretch, so what lies in two boxes does not break.
   */
  const measure = (letters: readonly Letter[]) => {
    const [first] = letters;

    if (first === undefined) {
      return {
        breaks: false,
        line: 0,
        width: 0,
      };
    }

    return {
      breaks:
        letters.every(({ box }) => {
          return box === first.box;
        }) &&
        letters.some(({ place }) => {
          return Math.abs(place.top - first.place.top) > first.place.height / 2;
        }),
      line: lineWidth(first.box),
      width: letters.reduce((sum, { place }) => {
        return sum + place.width;
      }, 0),
    };
  };

  const codes = [...document.querySelectorAll('header code, figure code:not(figcaption code)')];

  if (codes.length === 0) {
    return ['the page shows no code in its header or in a figure'];
  }

  return codes.flatMap((code) => {
    return (
      stretches(code.textContent, lettersOf(code), /[^\s=]*=|[^\s=]+/gu)
        // A name wider than its line may break after a slash, so its pieces are what must stay whole.
        .flatMap((name) => {
          const { line, width } = measure(name.letters);

          if (width <= line) {
            return [name];
          }

          return stretches(name.stretch, name.letters, /[^/]*\/|[^/]+/gu);
        })
        .flatMap(({ letters, stretch }) => {
          const { breaks, line, width } = measure(letters);

          if (!breaks || width > line) {
            return [];
          }

          return [`"${stretch}" breaks, though it is ${Math.round(width)} px wide on a line of ${Math.round(line)} px`];
        })
    );
  });
};
