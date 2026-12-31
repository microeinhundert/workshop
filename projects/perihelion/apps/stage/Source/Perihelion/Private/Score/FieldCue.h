#pragma once

#include "CoreMinimal.h"

#include "Score.h"
#include "ShowFrame.h"

namespace Perihelion::Score
{
	/**
	 * How the strobe field plays one of its cues.
	 */
	enum class EFieldCue : uint8
	{
		/**
		 * Every strobe at once, or row after row from the stage where the hit runs down the hall.
		 */
		Hit,

		/**
		 * Row after row, from the stage to the back of the hall.
		 */
		AlongTheHall,

		/**
		 * Column after column, from both sides to the middle.
		 */
		ToTheMiddle,

		/**
		 * A few strobes at a time, all over the field.
		 */
		Sparkle
	};

	/**
	 * One cue of the strobe field.
	 */
	struct FFieldCue
	{
		/**
		 * The beat it is struck on.
		 */
		double Beat = 0.0;

		/**
		 * What it does.
		 */
		EFieldCue Kind = EFieldCue::Hit;

		/**
		 * Its light: a hit's a share of the light hits have (`Perihelion.Strobes.HitLight`),
		 * another's of the field's full light as it is trimmed.
		 */
		double Light = 1.0;

		/**
		 * How long the light takes to die away, seconds.
		 */
		double TailSeconds = 0.0;

		/**
		 * How long a chase, a sparkle or a hit that runs down the hall takes, beats.
		 */
		double Beats = 0.0;
	};

	/**
	 * The beat a cue is over on, its last flash and its tail played out.
	 */
	constexpr double EndOf(const FFieldCue& Cue)
	{
		constexpr double FlashSeconds = 0.05;

		return Cue.Kind == EFieldCue::Sparkle ? Cue.Beat + Cue.Beats : Cue.Beat + Cue.Beats + (FlashSeconds + Cue.TailSeconds) * Tempo / 60.0 + 0.1;
	}

	/**
	 * What a strobe plays in a cue at a beat of it.
	 */
	FStrobeState StrobeIn(const FFieldCue& Cue, double Beat, int32 Strobe);
}
