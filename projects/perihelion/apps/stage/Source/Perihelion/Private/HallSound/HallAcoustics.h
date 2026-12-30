#pragma once

#include "CoreMinimal.h"

/**
 * How the hall sounds (`projects/perihelion/docs/design-sheet.md`, section 1(i)): where the PA plays from, how its
 * sound falls off on the way to a View, and what the hall adds to it. Lengths in metres.
 */
namespace Perihelion::HallAcoustics
{
	/**
	 * How much of every sound is sent to the hall's reverberation, a share of its
	 * level: what the hall adds to a sound, and the one setting to change it by.
	 */
	inline constexpr double HallShare = 0.24;

	/**
	 * How long the hall takes to fall by 60 dB, seconds: a full arena's, whose roof and walls are steel.
	 */
	inline constexpr double DecaySeconds = 3.4;

	/**
	 * How fast its heights fall, a share of the decay: air and people take them first.
	 */
	inline constexpr double HeightsDecay = 0.6;

	/**
	 * How long after a sound the hall answers, seconds: the way to the nearest wall and back.
	 */
	inline constexpr double AnswerSeconds = 0.06;

	/**
	 * How far from the PA its sound is at its full level.
	 */
	inline constexpr double FullWithin = 20.0;

	/**
	 * How far beyond that it falls by `FarDecibels`, and no further from there on.
	 */
	inline constexpr double FallsOver = 80.0;

	/**
	 * What it has lost by then, dB. An array throws its sound far, and a
	 * hall's walls hold it, so the back row hears half of what the front does.
	 */
	inline constexpr double FarDecibels = -6.0;

	/**
	 * The middle of the PA's cabinets, in the stage plan's frame.
	 */
	FVector PaCentre();

	/**
	 * How far the left and the right channel stand apart: the two inner arrays.
	 */
	double PaWidth();
}
