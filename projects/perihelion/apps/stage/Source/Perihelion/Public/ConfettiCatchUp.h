#pragma once

#include "CoreMinimal.h"

/**
 * How the confetti's fall catches up with a moment that lies many steps ahead, as where the show starts late or jumps:
 * a frame works a bounded number of steps out and leaves the rest to the next ones, so no frame hands the graphics card
 * one job as long as the whole fall.
 */
namespace Perihelion::ConfettiCatchUp
{
	/**
	 * How many steps of single pieces one frame works out at most: sixteen steps of the show's half a million, 1.3 ms
	 * on the M2 Max. The show itself asks for one step of each shot in a frame.
	 */
	inline constexpr int64 MostWork = 8'000'000;

	/**
	 * What a frame has left to work out, shared by the shots in the air.
	 */
	class PERIHELION_API FFrameWork
	{
	public:
		/**
		 * The work of a frame, bounded, or as much as is asked for.
		 */
		explicit FFrameWork(bool bIsBounded);

		/**
		 * How many of the steps a shot of so many pieces lies behind this frame works out.
		 */
		int32 Take(int32 Pieces, int32 Behind);

	private:
		/**
		 * The steps of single pieces that are left.
		 */
		int64 Left;
	};

	/**
	 * Holds a capture back until the confetti has caught up and the picture has settled on it.
	 */
	class PERIHELION_API FCaptureWait
	{
	public:
		/**
		 * How many frames a picture settles for once the confetti is in it: its history over time, and a fifth of the
		 * frames the engine's capture waits for its file.
		 */
		static constexpr int32 SettlingFrames = 60;

		/**
		 * Whether a capture still waits in this frame. Asked once a frame.
		 */
		bool Waits(bool bHasCaughtUp);

	private:
		/**
		 * How many frames ago the confetti caught up.
		 */
		int32 Settled = SettlingFrames;
	};
}
