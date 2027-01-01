#pragma once

#include "ShowFrame.h"

/**
 * The cues of the special effects, as whatever plays gives them to the devices (`EffectDevices::Program`).
 */
namespace Perihelion::EffectCues
{
	/**
	 * The effects with none fired. Each cue has the length and the valve's time of the built-in
	 * show's, and the confetti its pieces, for a desk that fires one where what plays does not.
	 */
	FEffectsState Unfired();

	/**
	 * A cue as it stands at a show time where it was fired at another, seconds.
	 */
	FEffectCue FiredAt(FEffectCue Cue, double Seconds, double StartSeconds);

	/**
	 * The fireballs' brightness, 0 to 1, as the flames' cue stands: up within .19 s of the burst, and out from the
	 * moment the valve closes to half a second after it. Fireballs that keep a level have that while the valve is open.
	 */
	double FlameLevelOf(const FEffectsState& Effects);
}
