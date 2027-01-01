#pragma once

#include "Clips/ClipMusic.h"
#include "Clips/PreparedPixelTubes.h"
#include "ShowFrame.h"

namespace Perihelion
{
	/**
	 * The tubes of the pixel lines, as a part of the rig that
	 * Clips play on. What each of these means is at `FHeadPart`.
	 */
	struct FPixelTubePart
	{
		/**
		 * What one shows.
		 */
		using FState = FPixelTubeState;

		/**
		 * What a Clip sets on one.
		 */
		using FHeld = FPerihelionPixelLineParameters;

		/**
		 * What a Clip sets on all of them.
		 */
		using FPrepared = FPreparedPixelTubes;

		/**
		 * How many there are.
		 */
		static constexpr int32 Count = PixelTubeCount;

		/**
		 * None waits for the next Clip.
		 */
		static constexpr bool bIsMarked = false;

		/**
		 * What one shows that no Clip sets.
		 */
		static FPixelTubeState AtRest(int32 Id);

		/**
		 * Whether one has light.
		 */
		static bool HasLight(const FPixelTubeState& Tube);

		/**
		 * Whether what a Clip sets lights one.
		 */
		static bool IsLighting(const FPerihelionPixelLineParameters& Held);

		/**
		 * Has the light of one, and nothing else of it, on its way from one state to another.
		 */
		static void BlendLight(const FPixelTubeState& From, const FPixelTubeState& To, double Share, FPixelTubeState& Tube);

		/**
		 * One on its way from one state to another.
		 */
		static FPixelTubeState Blended(const FPixelTubeState& From, const FPixelTubeState& To, double Share);

		/**
		 * Lays what a Clip sets on one over a state of it.
		 */
		static void LayOver(const FPerihelionPixelLineParameters& Held, const FColorPresets& Colors, const FClipReading& Reading, FPixelTubeState& Tube);
	};
}
