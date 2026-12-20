#pragma once

#include "Containers/StaticArray.h"
#include "CoreMinimal.h"

/**
 * One frame of the show as the original's `show(t)` computes it (lines 2335–2542), in the original's units and axes: metres, radians, beats, linear colours. The score (package D) fills it, the
 * director (package G) chooses where it comes from, and every stage part reads its share of it. Plain C++: nothing here is reflected.
 */
namespace Perihelion
{
	/** The fixtures of the rig, all groups together. */
	inline constexpr int32 FixtureCount = 384;

	/** The fixture groups: 0 apron, 1 high rear row, 2 rails, 3 side ladders, 4 back row, 5–8 the four banks of flown battens. */
	inline constexpr int32 FixtureGroupCount = 9;

	/** The fixtures in each group: 65 apron slots minus the 10 on pyro positions, 65, 7 rails of 7, 2 ladders of 13, 29, and 8 per flown batten on 6, 4, 6 and 4 battens. */
	inline constexpr int32 FixtureGroupSizes[FixtureGroupCount] = {55, 65, 49, 26, 29, 48, 32, 48, 32};

	/** The rails over the stage, each a truss with seven fixtures and an LED strip. */
	inline constexpr int32 RailCount = 7;

	/** The flown battens: four banks of 6, 4, 6 and 4. */
	inline constexpr int32 FlownBattenCount = 20;

	/** The flown battens' banks. */
	inline constexpr int32 FlownBankCount = 4;

	/** The laser projector banks, each a mirrored pair. */
	inline constexpr int32 LaserBankCount = 3;

	/** The laser apertures: each bank's pair. */
	inline constexpr int32 ApertureCount = LaserBankCount * 2;

	/** The laser rays: 26, 9 and 9 per projector of the three banks, mirrored. */
	inline constexpr int32 LaserRayCount = 2 * (26 + 9 + 9);

	/** The acts of the score, 32 beats each. */
	inline constexpr int32 ActCount = 6;

	/** The CO2 jets, whose vapor clouds show in the last two acts. */
	inline constexpr int32 CloudCount = 6;

	static_assert(FixtureGroupSizes[0] + FixtureGroupSizes[1] + FixtureGroupSizes[2] + FixtureGroupSizes[3] + FixtureGroupSizes[4] + FixtureGroupSizes[5] + FixtureGroupSizes[6] + FixtureGroupSizes[7] + FixtureGroupSizes[8] == FixtureCount,
		"The groups hold every fixture.");

	/** The show's global state at one moment: what the original keeps in its shared uniforms and module variables. */
	struct FShowState
	{
		/** The show time in seconds, looping at 90 s. */
		double Seconds = 0.0;

		/** The beat, `Seconds · 128 / 60`. */
		double Beat = 0.0;

		/** The act, 0 to 5: `floor(Beat / 32) % 6`. */
		int32 Act = 0;

		/** The kick, `exp(-5 · (Beat % 1))`: 1 on each beat, decaying until the next. */
		double Hit = 0.0;

		/** The pyro's fireball level, 0 to 1. */
		double Fire = 0.0;

		/** How far the phrase's cue has taken over from the main look, 0 to 1. */
		double CueMix = 0.0;

		/** The cue's LED motif, 1 to 6. */
		int32 CueLook = 0;

		/** The cue's backdrop gain. */
		double CueDim = 1.0;

		/** The act's first palette colour (`ice`), linear. */
		FLinearColor Ice = FLinearColor::Black;

		/** The act's second palette colour (`vio`), linear. */
		FLinearColor Violet = FLinearColor::Black;

		/** The cue's gel colour, linear. */
		FLinearColor Gel = FLinearColor::Black;

		/** The phrase's row of the cue answers, 0 to 11: `floor(Beat / 16)`. */
		int32 Answer = 0;

		/** The seconds since the phrase began, which time the pyro. */
		double PyroAge = 0.0;

		/** Whether the pyro's fire boxes burn. */
		bool bIsPyroBurning = false;

		/** Whether the pyro's sparks fly. */
		bool bAreSparksVisible = false;

		/** Whether the wing screens show (acts 4 and 5). */
		bool bAreWingsVisible = false;

		/** Which of the six CO2 clouds show: bit j for the cloud of jet j. */
		uint8 CloudMask = 0;

		/** Whether the solo view shows its own set, which also mutes the main show's act, cue and fire. */
		bool bIsIsolated = false;
	};

	/** One fixture's light: where it sits, where it aims and how its beam looks. */
	struct FFixtureState
	{
		/** The lamp's position in the original's world, metres. */
		FVector Origin = FVector::ZeroVector;

		/** The beam's direction in the original's world, of unit length. */
		FVector Aim = FVector::UpVector;

		/** The beam's length, metres. */
		double Length = 0.0;

		/** The beam's width at its far end, metres. */
		double Width = 0.0;

		/** The beam's colour, linear. */
		FLinearColor Color = FLinearColor::Black;

		/** The beam's power after every factor of the score, the shutter included; 0 is dark. */
		double Power = 0.0;

		/** How much of the lens's glow is lost as the power falls, `1 - smoothstep(Power, .002, .22)`. */
		double LensLoss = 1.0;

		/** Whether the fixture hangs upside down (every group but the apron and the back row). */
		bool bIsInverted = false;

		/** The roll of the batten or rail it hangs from, radians about the original's z axis. */
		double Roll = 0.0;
	};

	/** One laser ray. */
	struct FLaserRay
	{
		/** The aperture the ray leaves, in the original's world, metres. */
		FVector Origin = FVector::ZeroVector;

		/** The ray's direction in the original's world, of unit length. */
		FVector Direction = FVector::ForwardVector;

		/** How far the ray reaches before the hall stops it, metres. */
		double Reach = 0.0;

		/** The ray's width parameter, as the original passes it (.49). */
		double Width = 0.0;

		/** The ray's colour, linear. */
		FLinearColor Color = FLinearColor::Black;

		/** The ray's power; 0 is dark. */
		double Power = 0.0;
	};

	/** One laser projector's aperture glow. */
	struct FLaserAperture
	{
		/** The aperture's colour, linear. */
		FLinearColor Color = FLinearColor::Black;

		/** The aperture's level; 0 is dark. */
		double Level = 0.0;
	};

	/** Where a moving batten or rail hangs. */
	struct FBattenPose
	{
		/** The batten's centre in the original's world, metres. */
		FVector Position = FVector::ZeroVector;

		/** Its roll, radians about the original's z axis. */
		double Roll = 0.0;

		/** How far a flown batten has dropped toward the audience, 0 to 1; 0 for a rail. */
		double Drop = 0.0;
	};

	/** Everything the stage shows at one moment, indexed as `RigLayout` orders the slots. */
	struct FShowFrame
	{
		/** The global state. */
		FShowState Show;

		/** The rails, from stage left (x = -30) to stage right. */
		TStaticArray<FBattenPose, RailCount> Rails;

		/** The flown battens, in `RigLayout::FlownBattens()` order. */
		TStaticArray<FBattenPose, FlownBattenCount> Flown;

		/** The fixtures, in `RigLayout::FixtureSlots()` order. */
		TStaticArray<FFixtureState, FixtureCount> Fixtures;

		/** The laser rays, bank by bank, side -1 before side +1, ray by ray. */
		TStaticArray<FLaserRay, LaserRayCount> Lasers;

		/** The apertures, bank by bank, side -1 before side +1. */
		TStaticArray<FLaserAperture, ApertureCount> Apertures;
	};
}
