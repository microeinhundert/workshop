#pragma once

#include "CoreMinimal.h"

/**
 * The luminance of the stage's light sources at full content, in nits (candela per square metre), which their materials emit and Lumen spreads through the hall. The stage's camera exposes
 * manually at EV100 0 with a bias of -3 stops, so one nit reaches the tone curve as 0.125: a source at 8 nits sits at the curve's white, and the brightest parts of the content, up to twice
 * full, roll off in its shoulder instead of clipping.
 */
namespace Perihelion::ScreenLuminance
{
	/** The LED wall and its wings, seen from afar: each diode shines brighter by the share of its pitch it covers. Its content runs from a dark field to filaments many times full, so full sits just past the curve's white. */
	inline constexpr float LedWall = 14.0f;

	/** The ribbons along the flown pods, at their full level: the wash a few nits, the rims' lamps past the curve's white. */
	inline constexpr float Ribbon = 10.0f;

	/** The edge lights along the platform's lips. */
	inline constexpr float EdgeLight = 60.0f;

	/** The LED strips. */
	inline constexpr float Strip = 60.0f;

	/** The spine's lenses. */
	inline constexpr float SpineLed = 60.0f;

	/** The canopy's dots over the hall. */
	inline constexpr float Canopy = 12.0f;

	/** The wash curtains' fans of light. */
	inline constexpr float WashCurtain = 40.0f;

	/** A lit control on a console or a player. */
	inline constexpr float LitControl = 40.0f;

	/** The small screens among the finishes: a waveform, meter bars. */
	inline constexpr float SmallScreen = 24.0f;

	/** The markers tinted with the act's colours. */
	inline constexpr float Marker = 16.0f;
}
