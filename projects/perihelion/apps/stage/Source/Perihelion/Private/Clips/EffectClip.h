#pragma once

#include "Containers/Array.h"
#include "Containers/StaticArray.h"
#include "Misc/Optional.h"

#include "Clips/ClipPlace.h"
#include "ShowFrame.h"

namespace Perihelion
{
	/**
	 * One firing of an effect from a beat on, for some beats.
	 */
	struct FEffectClip
	{
		/**
		 * The beat it fires on.
		 */
		double StartBeat = 0.0;

		/**
		 * How long it lasts, beats.
		 */
		double LengthBeats = 0.0;

		/**
		 * The brightness its fireballs keep; none where they rise and fall with the burst. The flames' alone.
		 */
		TOptional<double> FlameLevel;

		/**
		 * Which jets blast, bit j for jet j. The jets' alone.
		 */
		uint8 JetMask = AllJets;

		/**
		 * How many pieces the cannons throw together; none where they throw
		 * as many as the built-in show's. The confetti's alone.
		 */
		TOptional<int32> ConfettiPieces;

		/**
		 * Which Clip of the Score it is.
		 */
		FClipPlace Place;
	};

	/**
	 * The firings of every effect, by `EEffect`, each in the order of time.
	 */
	using FEffectClips = TStaticArray<TArray<FEffectClip>, static_cast<int32>(EEffect::Count)>;
}
