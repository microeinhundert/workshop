#pragma once

#include "CoreMinimal.h"

#include "HallSound/SynthParts.h"
#include "OpeningSound.h"

/**
 * The sound under the opening, computed, as its picture has it: the room's air and a drone under the heart, brass and a
 * roar that rise as the star's skin catches fire, a stutter where the skin breaks into the sun, a black that comes in
 * from the left, a tone at the edge of hearing for the ring, blades that ring outward with the name, the brass that
 * answers it, a rise that is cut for a beat of silence, and the hit that follows it, the show's first beat. Nothing of
 * it is recorded, and the same moments give the same samples.
 *
 * All of it is one mix, whose levels hold beside each other and beside the heart's and the voice's; how
 * loud the whole is played is `OpeningSound::Level`. Every sound here is in two channels, a left and a
 * right one, those of a frame side by side (`SynthParts::SampleRate`), silent on its first sample.
 */
namespace Perihelion::OpeningBedSynth
{
	/**
	 * The bed's samples, -1 to 1, from the opening's start to the hit: silent from the dark on.
	 */
	TArray<float> Bed(const OpeningSound::FMarks& Marks);

	/**
	 * Those of the brass that answers the name, which swells and dies away (`OpeningSound::AnswerAt`).
	 */
	TArray<float> Answer();

	/**
	 * The hit's samples: the loudest sound of the mix, no longer than it rings on in the show.
	 */
	TArray<float> Hit(const OpeningSound::FMarks& Marks);
}
