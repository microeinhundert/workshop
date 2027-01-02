#pragma once

#include <atomic>

#include "CoreMinimal.h"

#include "PerihelionFlashesLeftOut.h"

#include "Score/LoadedScore.h"
#include "Stage/FlashWitness.h"
#include "Stage/RoomLights.h"

namespace Perihelion
{
	/**
	 * Which flashes of a Score the limit on flicker leaves out, found by playing every light that can flash through
	 * that limit, step by step from the Score's start as the desk plays it, without the Programmer and with flashes
	 * that flash. It has all it reads for itself, so any thread may run it, and it shows and holds back nothing.
	 *
	 * A later version of the same Score takes over what the change does not reach: all before it, and what comes after
	 * it from where the limit goes on as it did before, which is five seconds later at the soonest.
	 */
	class FFlashReview : public FNoncopyable
	{
	public:
		/**
		 * A flash that is left out, or several of one moment together.
		 */
		struct FLeftOut
		{
			/**
			 * The step of the show it was left out at.
			 */
			int32 Step = 0;

			/**
			 * The beat it would have begun on, to a thousandth; for a light that is
			 * switched on rather than flashed the step's, up to 1/44 s after that.
			 */
			double Beat = 0.0;

			/**
			 * The IDs of the Clips whose light was held back, the one with the most of it first. They
			 * hold in a later version of the Score too, where a Clip may have another place.
			 */
			TArray<FString> Clips;

			/**
			 * The IDs of the other Clips whose flashes it came too soon after.
			 */
			TArray<FString> TooSoonAfter;
		};

		/**
		 * Gets ready to play through a Score.
		 */
		explicit FFlashReview(TSharedRef<const FLoadedScore> InScore);

		/**
		 * Plays through it, taking over what it can from a review that was finished; null for none. Says whether it
		 * came to the end. Told to stop, it does so within a step, and goes on from there when it is run again.
		 */
		bool Run(const FFlashReview* Before, const std::atomic<bool>& bIsStopped);

		/**
		 * The Score.
		 */
		const TSharedRef<const FLoadedScore>& Score() const;

		/**
		 * What is left out of it, in the order of time.
		 */
		TConstArrayView<FLeftOut> LeftOut() const;

		/**
		 * The same as the stage answers it: those of the same Clips after the same others together.
		 */
		TArray<FPerihelionFlashesOfClips> ByClips() const;

		/**
		 * How many steps it had to play.
		 */
		int32 StepsPlayed() const;

	private:
		/**
		 * A step in which a flash began that was let pass.
		 */
		struct FPassedStep
		{
			/**
			 * The step.
			 */
			int32 Step = 0;

			/**
			 * The flashes that began in it.
			 */
			TArray<FFlashWitness::FCountedFlash> Begun;

			/**
			 * What brightened in it. Whose light that was is only asked once another flash comes too soon after it.
			 */
			TArray<FFlashWitness::FRise> Rises;
		};

		/**
		 * How things stand before a step.
		 */
		struct FStanding
		{
			/**
			 * The step.
			 */
			int32 Step = 0;

			/**
			 * The room's lights.
			 */
			FRoomLights Lights;

			/**
			 * The last steps in which a flash began, as far back as any counts.
			 */
			TArray<FPassedStep> Passed;
		};

		/**
		 * Gets ready to play from the Score's start, before which all is dark.
		 */
		void StartOver();

		/**
		 * Gets ready to play from a change on, and takes over from a review all before it.
		 */
		void TakeOver(const FFlashReview& Before, int32 FirstChanged);

		/**
		 * Gets ready for its first run. Says whether there is anything to play.
		 */
		bool Begin(const FFlashReview* Before);

		/**
		 * Takes over the rest from a review where the limit goes on as it did in that. Says whether it does.
		 */
		bool TakeRest(const FFlashReview& Before);

		/**
		 * Asks for some steps in a row, by threads that share them out. Told to
		 * stop, they leave the rest unasked. Says whether all were asked for.
		 */
		bool Ask(int32 First, TArrayView<FShowFrame> Frames, const std::atomic<bool>& bIsStopped) const;

		/**
		 * Plays a step.
		 */
		void Play(const FShowFrame& Frame);

		/**
		 * When some lights that brighten at the step began to,
		 * seconds: those of some Clips, or all where there is none.
		 */
		double BeganAt(TConstArrayView<FFlashWitness::FRise> Rises, TConstArrayView<FString> Clips) const;

		/**
		 * The IDs of the Clips whose flashes some others came too soon after, without some Clips.
		 */
		TArray<FString> ClipsBefore(TConstArrayView<FFlashWitness::FCountedFlash> Flashes, TConstArrayView<FPassedStep> Passed, TConstArrayView<FString> Without) const;

		/**
		 * The IDs of the Clips whose light brightens in a step
		 * where some sources do, the one with the most of it first.
		 */
		TArray<FString> ClipsOf(TConstArrayView<FFlashWitness::FRise> Rises, int32 Step) const;

		/**
		 * The Score.
		 */
		TSharedRef<const FLoadedScore> Reviewed;

		/**
		 * How many steps it has.
		 */
		int32 StepCount;

		/**
		 * What is left out.
		 */
		TArray<FLeftOut> Found;

		/**
		 * How things stood every ten seconds.
		 */
		TArray<FStanding> Standings;

		/**
		 * How things stand before the next step, on the heap since the room's lights are large and
		 * a worker's stack is not; null before the first run and once it came to the end.
		 */
		TUniquePtr<FStanding> Now;

		/**
		 * The first step from which the rest may be as it was in the review before.
		 */
		int32 LastChanged = 0;

		/**
		 * How many steps were played.
		 */
		int32 Played = 0;
	};
}
