#pragma once

#include "Clips/ClipMusic.h"
#include "Clips/PreparedTrusses.h"
#include "ShowFrame.h"

namespace Perihelion
{
	/**
	 * The rails and the flown battens, as a part of the rig that
	 * Clips play on. What each of these means is at `FHeadPart`.
	 */
	struct FTrussPart
	{
		/**
		 * What one shows.
		 */
		using FState = FTrussState;

		/**
		 * What a Clip sets on one.
		 */
		using FHeld = FPerihelionTrussParameters;

		/**
		 * What a Clip sets on all of them.
		 */
		using FPrepared = FPreparedTrusses;

		/**
		 * How many there are.
		 */
		static constexpr int32 Count = MovingCarrierCount;

		/**
		 * None waits for the next Clip.
		 */
		static constexpr bool bIsMarked = false;

		/**
		 * What one shows that no Clip sets.
		 */
		static FTrussState AtRest(int32 Id);

		/**
		 * Whether one has light.
		 */
		static bool HasLight(const FTrussState& Truss);

		/**
		 * Whether what a Clip sets lights one.
		 */
		static bool IsLighting(const FPerihelionTrussParameters& Held);

		/**
		 * Has the light of one, and nothing else of it, on its way from one state to another.
		 */
		static void BlendLight(const FTrussState& From, const FTrussState& To, double Share, FTrussState& Truss);

		/**
		 * One on its way from one state to another.
		 */
		static FTrussState Blended(const FTrussState& From, const FTrussState& To, double Share);

		/**
		 * Lays what a Clip sets on one over a state of it.
		 */
		static void LayOver(const FPerihelionTrussParameters& Held, const FColorPresets& Colors, const FClipReading& Reading, FTrussState& Truss);
	};
}
