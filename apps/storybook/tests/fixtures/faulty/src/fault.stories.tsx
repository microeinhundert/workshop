import { pressKeys } from '@microeinhundert/storybook/keys';
import { type ReactElement, useEffect, useState } from 'react';
import { expect, waitFor } from 'storybook/test';

import preview from '#.storybook/preview.ts';

/**
 * Two buttons in a row.
 */
const Pair = ({ className }: { readonly className?: string }): ReactElement => {
  return (
    <div className={className}>
      <button type="button">First</button>
      <button type="button">Second</button>
    </div>
  );
};

/**
 * Says the same words each time it is pressed.
 */
const Repeating = (): ReactElement => {
  const [presses, setPresses] = useState(0);

  return (
    <>
      <button
        onClick={() => {
          setPresses(presses + 1);
        }}
        type="button"
      >
        Save
      </button>
      <p role="status">{presses % 2 === 0 ? '' : 'Saved'}</p>
    </>
  );
};

/**
 * What {@link Echoing} says at each stage after a press: the words, nothing, and the words again.
 */
const ECHO = ['', 'Saved', '', 'Saved'];

/**
 * Says its words once it is pressed, takes them away and says them again by itself, a frame apart each.
 */
const Echoing = (): ReactElement => {
  const [stage, setStage] = useState(0);

  useEffect(() => {
    if (stage === 0 || stage === ECHO.length - 1) {
      return;
    }

    const frame = requestAnimationFrame(() => {
      setStage(stage + 1);
    });

    return () => {
      cancelAnimationFrame(frame);
    };
  }, [stage]);

  return (
    <>
      <button
        onClick={() => {
          setStage(1);
        }}
        type="button"
      >
        Save
      </button>
      <p data-stage={stage} role="status">
        {ECHO[stage]}
      </p>
    </>
  );
};

/**
 * One story per fault the shell finds, and those it has to let pass.
 */
const meta = preview.meta({
  title: 'Fault',
});

/**
 * Nothing is wrong.
 */
export const None = meta.story({
  render: () => {
    return <Pair />;
  },
});

/**
 * axe cannot tell the contrast on a gradient.
 */
export const Undecided = meta.story({
  render: () => {
    return <p className="over-light">Over light</p>;
  },
});

/**
 * The same, looked into.
 */
export const LookedInto = Undecided.extend({
  parameters: {
    undecided: [
      {
        reason: 'Black on the darkest colour of the gradient has a contrast of 18 : 1.',
        rule: 'color-contrast',
        target: '.over-light',
      },
    ],
  },
});

/**
 * An answer to what axe does not ask.
 */
export const Idle = None.extend({
  parameters: LookedInto.composed.parameters,
});

/**
 * Its words fade in higher contrast.
 */
export const Faded = meta.story({
  render: () => {
    return <p className="fades">Fades</p>;
  },
});

/**
 * Its words follow the reader's scheme, and the ground of its contributor does not.
 */
export const Unlit = meta.story({
  render: () => {
    return <p className="follows">Follows</p>;
  },
});

/**
 * Two buttons no finger tells apart.
 */
export const Small = meta.story({
  render: () => {
    return (
      <>
        <button aria-label="Back" className="small" type="button" />
        <button aria-label="On" className="small" type="button" />
      </>
    );
  },
});

/**
 * The focus goes from right to left.
 */
export const Turned = meta.story({
  render: () => {
    return <Pair className="turned" />;
  },
});

/**
 * Nothing shows that it has the focus.
 */
export const Bare = meta.story({
  render: () => {
    return (
      <button className="bare" type="button">
        Bare
      </button>
    );
  },
});

/**
 * It shows the focus with a shadow, which the reader's own palette leaves out.
 */
export const Shadowed = meta.story({
  render: () => {
    return (
      <button className="shadowed" type="button">
        Shadowed
      </button>
    );
  },
});

/**
 * Tab does not get out of it.
 */
export const Caught = meta.story({
  render: () => {
    return (
      <button
        onKeyDown={(event) => {
          event.preventDefault();
        }}
        type="button"
      >
        Caught
      </button>
    );
  },
});

/**
 * It says the same twice after one press.
 */
export const Repeated = meta.story({
  play: async ({ canvas, step }) => {
    const status = canvas.getByRole('status');

    await step('a press says it, and it says it once more by itself', async () => {
      await pressKeys('{Tab}{Enter}');
      await waitFor(async () => {
        await expect(status).toHaveAttribute('data-stage', '3');
      });
      await expect(status).toHaveTextContent('Saved');
    });
  },
  render: () => {
    return <Echoing />;
  },
});

/**
 * It answers a later press with the words of an earlier one, which is no fault.
 */
export const Answered = meta.story({
  play: async ({ canvas, step }) => {
    const status = canvas.getByRole('status');

    await step('a press says it', async () => {
      await pressKeys('{Tab}{Enter}');
      await expect(status).toHaveTextContent('Saved');
    });

    await step('the next one is silent', async () => {
      await pressKeys('{Enter}');
      await expect(status).toBeEmptyDOMElement();
    });

    await step('the one after says it again', async () => {
      await pressKeys('{Enter}');
      await expect(status).toHaveTextContent('Saved');
    });
  },
  render: () => {
    return <Repeating />;
  },
});

/**
 * It is called something else than what is kept of it.
 */
export const Renamed = meta.story({
  render: () => {
    return <button type="button">New name</button>;
  },
});

/**
 * The focus goes from right to left, and what is kept of it names other buttons.
 */
export const TurnedAndRenamed = meta.story({
  render: () => {
    return <Pair className="turned" />;
  },
});

/**
 * What is kept of it names another button, and its picture shows another one.
 */
export const RedrawnAndRenamed = meta.story({
  render: () => {
    return <button type="button">New name</button>;
  },
  tags: ['picture'],
});

/**
 * Presses the button with the focus, and compares what is said then.
 */
const says = async (status: HTMLElement, words: string) => {
  await pressKeys('{Enter}');
  await expect(status).toHaveTextContent(words);
};

/**
 * Its last stage does not come to what is expected.
 */
export const Stopped = meta.story({
  play: async ({ canvas, step }) => {
    const status = canvas.getByRole('status');

    await step('Tab goes to the button', async () => {
      await pressKeys('{Tab}');
    });

    await step('a press says that it is saved', async () => {
      await says(status, 'Saved');
    });

    await step('the next one says it, too', async () => {
      await says(status, 'Saved');
    });
  },
  render: () => {
    return <Repeating />;
  },
});

/**
 * A stage of it fails with an error of the browser's own.
 */
export const Refused = meta.story({
  play: async ({ canvas, step }) => {
    await step('a button is looked for by a name CSS cannot read', () => {
      canvas.getByRole('button').querySelector('[');
    });
  },
  render: () => {
    return <button type="button">Go</button>;
  },
});

/**
 * It is read out as it comes.
 */
export const Told = meta.story({
  render: () => {
    return <p role="alert">Told once</p>;
  },
});

/**
 * It says what the story before says, whose words are still there as it begins.
 */
export const ToldAgain = meta.story({
  render: () => {
    return <p role="alert">Told once</p>;
  },
});
