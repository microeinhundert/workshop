#pragma once

#include "ShowFrame.h"

/**
 * The opening's hit in the show it leads into (`projects/perihelion/docs/design-sheet/opening.md`): everything comes
 * with its front, from the LED wall outward, strikes once and stands back until the fire on the screens has burnt down.
 */
namespace Perihelion::Opening
{
	/**
	 * The beats after the hit for which the rig stands back
	 * behind the fire: until the act's own picture starts to take its place.
	 */
	inline constexpr double StandingBackBeats = 5.0;

	/**
	 * Lays what the opening struck over the first beats of the show it led into.
	 */
	void RingOn(FShowFrame& Frame);
}
