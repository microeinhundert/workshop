#pragma once

#include "CoreMinimal.h"

#include "OpeningSound.h"

/**
 * The bed of sound under the opening, computed, as its picture has it: the room's air and a drone under the heart, a
 * blow and brass at each cut, a roar on the star's skin, a black that comes in from the left, a tone at the edge of
 * hearing for the ring, blades that ring outward with the name, and a rise that is cut for a beat of silence. And the
 * hit that follows it, the show's first beat. Nothing of them is recorded, and the same moments give the same samples.
 */
namespace Perihelion::OpeningBedSynth
{
	/**
	 * How many frames a second they are computed at: the rate the stage's sound is rendered at.
	 */
	inline constexpr int32 SampleRate = 48000;

	/**
	 * The bed's channels: a left and a right one.
	 */
	inline constexpr int32 Channels = 2;

	/**
	 * How loud the bed's loudest sample is, a share of full scale: where the sun is cut to.
	 */
	inline constexpr double BedPeak = 0.55;

	/**
	 * How loud the hit's loudest sample is, a share of full scale: the loudest thing the opening plays.
	 */
	inline constexpr double HitPeak = 0.95;

	/**
	 * The bed's samples, those of a frame's two channels side by side, -1 to 1, from
	 * the opening's start to the hit: silent on the first, and from the dark on.
	 */
	TArray<float> Bed(const OpeningSound::FMarks& Marks);

	/**
	 * The hit's samples, one channel, -1 to 1: silent on the first
	 * and the last, and no longer than it rings on in the show.
	 */
	TArray<float> Hit(const OpeningSound::FMarks& Marks);
}
