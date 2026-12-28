#pragma once

#include "CoreMinimal.h"

/**
 * The beat of a heart, computed: a skin struck once, whose tone falls as it dies away.
 */
namespace Perihelion::HeartSynth
{
	/**
	 * How many frames a second it is computed at: the rate the stage's sound is rendered at.
	 */
	inline constexpr int32 SampleRate = 48000;

	/**
	 * How long it lasts, seconds.
	 */
	inline constexpr double Seconds = 0.7;

	/**
	 * How loud its loudest sample is, a share of full scale. Two strokes that overlap stay below it, as the second
	 * comes when little of the first is left.
	 */
	inline constexpr double Peak = 0.7;

	/**
	 * Its samples, one channel, -1 to 1: silent on the first and the last.
	 */
	TArray<float> Samples();
}
