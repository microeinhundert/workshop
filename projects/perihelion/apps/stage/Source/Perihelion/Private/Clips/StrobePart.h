#pragma once

#include "Clips/ClipMusic.h"
#include "Clips/PreparedStrobes.h"
#include "ShowFrame.h"

namespace Perihelion
{
	/**
	 * The strobes under the roof, as a part of the rig that Clips play on. What each of these means is at `FHeadPart`.
	 */
	struct FStrobePart
	{
		/**
		 * What one shows.
		 */
		using FState = FStrobeState;

		/**
		 * What a Clip sets on one.
		 */
		using FHeld = FPerihelionStrobeParameters;

		/**
		 * What a Clip sets on all of them.
		 */
		using FPrepared = FPreparedStrobes;

		/**
		 * How many there are.
		 */
		static constexpr int32 Count = StrobeCount;

		/**
		 * None waits for the next Clip.
		 */
		static constexpr bool bIsMarked = false;

		/**
		 * What one shows that no Clip sets.
		 */
		static FStrobeState AtRest(int32 Id);

		/**
		 * Whether one has light.
		 */
		static bool HasLight(const FStrobeState& Strobe);

		/**
		 * Whether what a Clip sets lights one.
		 */
		static bool IsLighting(const FPerihelionStrobeParameters& Held);

		/**
		 * Has the light of one, and nothing else of it, on its way from one state to another.
		 */
		static void BlendLight(const FStrobeState& From, const FStrobeState& To, double Share, FStrobeState& Strobe);

		/**
		 * One on its way from one state to another.
		 */
		static FStrobeState Blended(const FStrobeState& From, const FStrobeState& To, double Share);

		/**
		 * Lays what a Clip sets on one over a state of it.
		 */
		static void LayOver(const FPerihelionStrobeParameters& Held, const FColorPresets& Colors, const FClipReading& Reading, FStrobeState& Strobe);
	};
}
