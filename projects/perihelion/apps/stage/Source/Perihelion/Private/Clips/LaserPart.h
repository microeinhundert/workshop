#pragma once

#include "Clips/ClipMusic.h"
#include "Clips/PreparedLasers.h"
#include "ShowFrame.h"

namespace Perihelion
{
	/**
	 * The laser projectors, as a part of the rig that Clips play on. What each of these means is at `FHeadPart`.
	 */
	struct FLaserPart
	{
		/**
		 * What one shows.
		 */
		using FState = FLaserState;

		/**
		 * What a Clip sets on one.
		 */
		using FHeld = FHeldLaser;

		/**
		 * What a Clip sets on all of them.
		 */
		using FPrepared = FPreparedLasers;

		/**
		 * How many there are.
		 */
		static constexpr int32 Count = LaserProjectorCount;

		/**
		 * None waits for the next Clip.
		 */
		static constexpr bool bIsMarked = false;

		/**
		 * What one shows that no Clip sets.
		 */
		static FLaserState AtRest(int32 Id);

		/**
		 * Whether one has light.
		 */
		static bool HasLight(const FLaserState& Laser);

		/**
		 * Whether what a Clip sets lights one.
		 */
		static bool IsLighting(const FHeldLaser& Held);

		/**
		 * Has the light of one, and nothing else of it, on its way from one state to another.
		 */
		static void BlendLight(const FLaserState& From, const FLaserState& To, double Share, FLaserState& Laser);

		/**
		 * One on its way from one state to another.
		 */
		static FLaserState Blended(const FLaserState& From, const FLaserState& To, double Share);

		/**
		 * Lays what a Clip sets on one over a state of it.
		 */
		static void LayOver(const FHeldLaser& Held, const FColorPresets& Colors, const FClipReading& Reading, FLaserState& Laser);
	};
}
