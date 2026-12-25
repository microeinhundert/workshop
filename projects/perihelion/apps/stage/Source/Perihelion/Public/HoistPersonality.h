#pragma once

#include "CoreMinimal.h"

#include "Mechanics.h"

namespace Perihelion::Personalities
{
	/**
	 * How fast the hoists of the rails, the flown battens and the baffles lift: a variable-speed chain hoist of a
	 * touring show, the CyberHoist II CH0500S (500 kg), at most 0.467 m/s and 0.933 m/s² by its product sheet (Ampco
	 * Flashlight).
	 */
	inline constexpr Mechanics::FLimits Hoist{.Speed = 0.467, .Acceleration = 0.933};

	/**
	 * How far out from the middle of its rail or flown batten each of the two hoists holds it, metres: its pins
	 * (`VenueLayout::Hoists`).
	 */
	inline constexpr double HoistReach = 4.0;
}
