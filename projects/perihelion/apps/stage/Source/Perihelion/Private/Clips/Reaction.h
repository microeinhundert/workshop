#pragma once

#include "Misc/TVariant.h"

#include "Score/MeasuredMusic.h"

namespace Perihelion
{
	/**
	 * A reaction in which each sound of a kind strikes the light of a Clip, which rings out from there.
	 */
	struct FStrikeReaction
	{
		/**
		 * The kind of sound.
		 */
		EOnset Onset = EOnset::Kick;

		/**
		 * How long the light of each rings, beats.
		 */
		double RingBeats = 1.0;
	};

	/**
	 * A reaction in which each sound of a kind steps the phasers and swings of a Clip on, in place of the beat.
	 */
	struct FStepReaction
	{
		/**
		 * The kind of sound.
		 */
		EOnset Onset = EOnset::Kick;
	};

	/**
	 * A reaction in which the light of a Clip follows the energy of the music.
	 */
	struct FEnergyReaction
	{
		/**
		 * The share of its light it has where the music is quietest.
		 */
		double QuietLevel = 0.0;

		/**
		 * The share where it is loudest.
		 */
		double LoudLevel = 1.0;
	};

	/**
	 * How a Clip answers the music; empty where it does not.
	 */
	using FReaction = TVariant<FEmptyVariantState, FStrikeReaction, FStepReaction, FEnergyReaction>;
}
