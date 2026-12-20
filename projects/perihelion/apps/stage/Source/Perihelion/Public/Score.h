#pragma once

#include "CoreMinimal.h"

#include "RigLayout.h"
#include "ShowFrame.h"

/**
 * The original's lighting score, `show(t)` and its helpers (lines 679–714, 2306–2542, without the camera and the rendering): a pure function of the show time, so the same second always gives the
 * same frame. Values are the original's units and axes. Implemented by package D (`Private/Score/`).
 */
namespace Perihelion
{
	/** Where a phrase's cue aims the stage's fixtures: the first column of the original's `answers` (line 2320). */
	enum class ECueAim : uint8
	{
		Open,
		Cross,
		Halo,
		Relay,
		Blade,
		Iris,
	};

	/** Which laser bank a phrase's cue selects: the fourth column of the original's `answers`. */
	enum class EScannerCue : uint8
	{
		Sheet,
		Split,
		Off,
		Orbit,
	};

	/** One row of the original's `answers`: the eight-beat cue that answers a phrase's main look. */
	struct FCueAnswer
	{
		/** Where the cue aims the fixtures. */
		ECueAim Aim = ECueAim::Open;

		/** The LED wall's motif, 1 to 6. */
		int32 LedMotif = 1;

		/** The backdrop's gain. */
		double BackdropGain = 1.0;

		/** The laser bank the cue selects. */
		EScannerCue Scanner = EScannerCue::Off;

		/** The cue's gel, linear. */
		FLinearColor Gel = FLinearColor::White;
	};

	namespace Score
	{
		/** The beats per minute of the score. */
		inline constexpr double BeatsPerMinute = 128.0;

		/** The length of the score before it loops, seconds: 192 beats. */
		inline constexpr double LoopSeconds = 90.0;

		/** The original's twelve cue answers, one per 16-beat phrase. */
		PERIHELION_API TConstArrayView<FCueAnswer> CueAnswers();

		/** The show's global state at a time of the score; an isolated show is the solo view's, with its own palette and no act, cue or fire. */
		PERIHELION_API FShowState StateAt(double Seconds, bool bIsIsolated);

		/** Every part's state for a global state, which may come from the score or from remote control: the per-fixture logic always applies. */
		PERIHELION_API FShowFrame FrameFrom(const FShowState& State);

		/** The whole frame at a time of the score: `FrameFrom(StateAt(Seconds, bIsIsolated))`. */
		PERIHELION_API FShowFrame FrameAt(double Seconds, bool bIsIsolated);

		/** The original's `shutter(b, group, x, i)` (line 2306): which of four interleaved circuits of a row is lit, 0 to 1. */
		PERIHELION_API double Shutter(double Beat, int32 Group, double X, double Index);

		/** The original's `dropCue(b, bank)` (line 681): how far a bank of flown battens has dropped, 0 to 1. */
		PERIHELION_API double DropAt(double Beat, int32 Bank);

		/** The original's `fly(b)` (line 696) for one flown batten: its height, roll and drop. */
		PERIHELION_API FBattenPose FlownPoseAt(double Beat, const FFlownBatten& Batten);

		/** A rail's height and roll (line 2355). */
		PERIHELION_API FBattenPose RailPoseAt(double Beat, const FRail& Rail);

		/** One fixture's light for a global state; the pose of the rail or flown batten it hangs from, or nullptr on the stage. */
		PERIHELION_API FFixtureState FixtureAt(const FShowState& State, const FFixtureSlot& Slot, const FBattenPose* Parent);

		/** One laser ray for a global state: the bank, its side (-1 or +1) and the ray's index within the projector. */
		PERIHELION_API FLaserRay LaserRayAt(const FShowState& State, const FLaserBank& Bank, int32 Side, int32 Ray);
	}
}
