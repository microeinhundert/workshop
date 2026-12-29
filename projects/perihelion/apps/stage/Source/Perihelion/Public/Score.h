#pragma once

#include "CoreMinimal.h"

#include "RigLayout.h"
#include "ShowFrame.h"

/**
 * The built-in score: a 90 s show at 128 BPM in six acts of 32 beats, programmed on the show
 * model. Each act has its look (focus, colour and level per group), each 16-beat phrase ends in an
 * answer cue, chases run over the rows, the rails and flown battens move, the lasers fan and the
 * effects fire. A pure function of the show time: the same second always gives the same frame.
 */
namespace Perihelion::Score
{
	/**
	 * The tempo, beats per minute.
	 */
	inline constexpr double Tempo = 128.0;

	/**
	 * The beats of a bar.
	 */
	inline constexpr int32 BeatsPerBar = 4;

	/**
	 * The beats of a phrase: the act's look for 8, then the answer cue for 8.
	 */
	inline constexpr int32 BeatsPerPhrase = 16;

	/**
	 * The beats of an act.
	 */
	inline constexpr int32 BeatsPerAct = 32;

	/**
	 * The length of the score before it loops, seconds: 192 beats.
	 */
	inline constexpr double LoopSeconds = 90.0;

	/**
	 * The fireballs' brightness, 0 to 1, the seconds after their burst; 0 before it.
	 */
	PERIHELION_API double FlameLevelAt(double Elapsed);

	/**
	 * The show's state at a time of the score.
	 */
	PERIHELION_API FShowState StateAt(double Seconds);

	/**
	 * The rig's frame for a show state, which may come from the score or from
	 * Remote Control: the looks, cues and chases of the score always apply to it.
	 */
	PERIHELION_API FShowFrame FrameFrom(const FShowState& State);

	/**
	 * The whole frame at a time of the score: `FrameFrom(StateAt(Seconds))`.
	 */
	PERIHELION_API FShowFrame FrameAt(double Seconds);
}
