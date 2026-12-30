#pragma once

#include "CoreMinimal.h"

class FAudioDevice;

/**
 * How long a sound takes from the engine to the ear, which the light waits for.
 */
namespace Perihelion::OutputLatency
{
	/**
	 * The longest the machine's own word on its output is believed, seconds: more than any wireless headphones take.
	 */
	inline constexpr double LongestSeconds = 0.4;

	/**
	 * What buffers of so many frames keep rendered ahead of an output,
	 * seconds: every one that is queued, and the one that plays.
	 */
	double OfBuffers(int32 Queued, int32 Frames, double SampleRate);

	/**
	 * What the engine keeps rendered ahead of the output, seconds (`OfBuffers`). Nothing on a device that renders
	 * without hardware, whose sound is heard as it is rendered.
	 */
	double OfEngine(const FAudioDevice& Device);

	/**
	 * What the machine's default output takes from there, seconds: as Core Audio tells it on a Mac, and 0 where it
	 * tells nothing and on Linux, where neither SDL nor the engine passes on what the sound server knows of it.
	 * Built-in loudspeakers take some milliseconds, and wireless headphones far more than a frame.
	 */
	double OfHardware();

	/**
	 * How long a sound a device has rendered takes to be heard, seconds:
	 * the engine's share and, where the device has hardware, the machine's.
	 */
	double Of(const FAudioDevice& Device);
}
