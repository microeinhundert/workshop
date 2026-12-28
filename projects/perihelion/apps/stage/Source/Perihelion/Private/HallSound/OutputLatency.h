#pragma once

#include "CoreMinimal.h"

class FAudioDevice;

/**
 * How long a sound takes from the engine to the ear, which the light waits for.
 */
namespace Perihelion::OutputLatency
{
	/**
	 * The longest the Mac's own word on its output is believed, seconds: more than any wireless headphones take.
	 */
	inline constexpr double LongestSeconds = 0.4;

	/**
	 * What the engine keeps rendered ahead of the output, seconds: every buffer it queues, and the one that plays.
	 * Nothing on a device that renders without hardware, whose sound is heard as it is rendered.
	 */
	double OfEngine(const FAudioDevice& Device);

	/**
	 * What the Mac's default output takes from there, seconds, as Core Audio tells it: 0 where it tells nothing.
	 * Loudspeakers of the Mac take some milliseconds, and wireless headphones far more than a frame.
	 */
	double OfHardware();
}
