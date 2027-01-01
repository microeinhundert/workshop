#pragma once

#include "Clips/ClipMusic.h"
#include "Clips/PreparedHeads.h"
#include "ShowFrame.h"
#include "Stage/HeldHead.h"

namespace Perihelion
{
	/**
	 * The heads, as a part of the rig that Clips play on (`TRigLanes`).
	 */
	struct FHeadPart
	{
		/**
		 * What one shows.
		 */
		using FState = FFixtureState;

		/**
		 * What a Clip sets on one.
		 */
		using FHeld = FHeldHead;

		/**
		 * What a Clip sets on all of them.
		 */
		using FPrepared = FPreparedHeads;

		/**
		 * How many there are.
		 */
		static constexpr int32 Count = FixtureCount;

		/**
		 * Whether a dark one waits where the next Clip that lights it needs it (**mark**).
		 */
		static constexpr bool bIsMarked = true;

		/**
		 * What one shows that no Clip sets (**rest**), by its place in the rig.
		 */
		static FFixtureState AtRest(int32 Id);

		/**
		 * Whether one has light (**light**).
		 */
		static bool HasLight(const FFixtureState& Head);

		/**
		 * Whether what a Clip sets lights one (**light**).
		 */
		static bool IsLighting(const FHeldHead& Held);

		/**
		 * Has the light of one, and nothing else of it, on its way from one state to another.
		 */
		static void BlendLight(const FFixtureState& From, const FFixtureState& To, double Share, FFixtureState& Head);

		/**
		 * One on its way from one state to another (**fade**). What does not
		 * blend is as it goes to (**steps-in-a-fade**).
		 */
		static FFixtureState Blended(const FFixtureState& From, const FFixtureState& To, double Share);

		/**
		 * Lays what a Clip sets on one over a state of it.
		 */
		static void LayOver(const FHeldHead& Held, const FColorPresets& Colors, const FClipReading& Reading, FFixtureState& Head);

		/**
		 * Has a dark one wait as it stands at its Mark.
		 */
		static void WaitAt(const FFixtureState& Mark, FFixtureState& Head);
	};
}
