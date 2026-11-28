import { Subscription } from '@effect/ui';
import { HtmlLocator } from '@effect/ui/html/testing';
import { Locator, TestHost } from '@effect/ui/testing';
import { Layer } from 'effect';

import { studioClientLayer } from '#tests/helpers/studio-client-layer.ts';

import topbar from '#src/shared/ui/page-header/page-header.module.css';

/**
 * The heading of the given name.
 */
export const heading = (name: string) => {
  return HtmlLocator.role('heading', {
    name,
  });
};

/**
 * The link of the given name.
 */
export const link = (name: string) => {
  return HtmlLocator.role('link', {
    name,
  });
};

/**
 * The listing's loading announcement.
 */
export const STATUS = HtmlLocator.role('status');

/**
 * The page header's facts: the image count.
 */
export const FACTS = Locator.attr('class', topbar.facts);

/**
 * The tile of a ready image.
 */
export const READY_TILE = Locator.attr('data-state', 'ready');

/**
 * The test host, with the Studio RPC client the viewer's commands issue through.
 */
export const pageLayer = studioClientLayer.pipe(Layer.provideMerge(TestHost.layer()));

/**
 * The key of the Subscription that replaces the image `named` in the address by `follower`, or by none.
 */
export const replacing = (named: string, follower: null | string) => {
  return Subscription.keyOf('replaced-image', [named, follower]);
};
