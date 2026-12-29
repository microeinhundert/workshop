#pragma once

#include "CoreMinimal.h"

#include "OpeningSound.h"

/**
 * The bed of sound under the opening, computed: a drone that is barely there while the heart
 * beats, rises with the fall toward the star, holds and leaves the voice its room, rises once
 * more and is cut for a beat of silence. And the hit that follows it, which is the show's
 * first beat. Nothing of them is recorded, and the same moments give the same samples.
 */
namespace Perihelion::OpeningBedSynth
{
	/**
	 * How many frames a second they are computed at: the rate the stage's sound is rendered at.
	 */
	inline constexpr int32 SampleRate = 48000;

	/**
	 * How loud the bed's loudest sample is, a share of full scale: where its last rise ends.
	 */
	inline constexpr double BedPeak = 0.4;

	/**
	 * How loud the hit's loudest sample is, a share of full scale: the loudest thing the opening plays.
	 */
	inline constexpr double HitPeak = 0.85;

	/**
	 * The lowest tone the voice's words are told by, Hz: from here up the bed keeps clear while it is spoken.
	 */
	inline constexpr double VoiceLowest = 300.0;

	/**
	 * The highest such tone, Hz.
	 */
	inline constexpr double VoiceHighest = 3400.0;

	/**
	 * The bed's samples, one channel, -1 to 1, from the opening's
	 * start to the hit: silent on the first, and from the dark on.
	 */
	TArray<float> Bed(const OpeningSound::FMarks& Marks);

	/**
	 * The hit's samples, one channel, -1 to 1: silent on the first
	 * and the last, and no longer than it rings on in the show.
	 */
	TArray<float> Hit(const OpeningSound::FMarks& Marks);
}
