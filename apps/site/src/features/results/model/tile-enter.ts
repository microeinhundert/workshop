/**
 * How a tile enters: as its grid says an image that joins the listing does, unless the page is scrolling, when the
 * tile is drawn only because the scroll brought it into range, and is simply there.
 */
export const tileEnter = <Entering extends string>(enter: Entering, isScrolling: boolean): 'none' | Entering => {
  if (isScrolling) {
    return 'none';
  }

  return enter;
};
