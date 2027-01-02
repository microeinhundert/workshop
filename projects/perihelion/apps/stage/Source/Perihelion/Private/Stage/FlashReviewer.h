#pragma once

#include <atomic>

#include "Tasks/Task.h"

#include "Stage/FlashReview.h"

namespace Perihelion
{
	/**
	 * Keeps the review of the flashes of the Score that plays (`FFlashReview`). It runs on the worker threads, behind
	 * whatever a frame waits for, steps aside while a change is on its way, and begins again with every other Score,
	 * whose review takes over what it can from the last one that was finished. The game thread alone tells and asks it.
	 */
	class FFlashReviewer : public FNoncopyable
	{
	public:
		/**
		 * Gives up the review that runs and waits for its end.
		 */
		~FFlashReviewer();

		/**
		 * Reviews a Score from now on; null where what plays has no Clips. That of the one it has already goes on.
		 */
		void Follow(const TSharedPtr<const FLoadedScore>& Score);

		/**
		 * Stops until it is told again what to follow, since another Score is on its way: that is to have the worker
		 * threads, and until it is there nothing is known of its flashes.
		 */
		void Await();

		/**
		 * Whether the review still runs, or waits for a Score.
		 */
		bool IsLooking() const;

		/**
		 * The review; null while it runs or waits for a Score, and where there is none.
		 */
		TSharedPtr<const FFlashReview> Review() const;

		/**
		 * Waits until it has ended or stopped.
		 */
		void Wait() const;

	private:
		/**
		 * A review that runs or has run.
		 */
		struct FRun
		{
			/**
			 * Gets ready for a Score, with the review to take over from; null for none.
			 */
			FRun(TSharedRef<const FLoadedScore> Score, TSharedPtr<const FFlashReview> InBefore) : Review(MakeShared<FFlashReview>(MoveTemp(Score))), Before(MoveTemp(InBefore))
			{
			}

			/**
			 * The review. Until it is finished it is the worker's alone.
			 */
			TSharedRef<FFlashReview> Review;

			/**
			 * The one that it takes over from, for as long as it runs.
			 */
			TSharedPtr<const FFlashReview> Before;

			/**
			 * Whether it is to stop.
			 */
			std::atomic<bool> bIsStopped = false;

			/**
			 * Whether it has come to its end.
			 */
			std::atomic<bool> bIsFinished = false;
		};

		/**
		 * Has the newest run go on, once the task before it has ended.
		 */
		void GoOn();

		/**
		 * The run of the Score that plays; null without one.
		 */
		TSharedPtr<FRun> Newest;

		/**
		 * Whether another Score is on its way.
		 */
		bool bIsAwaiting = false;

		/**
		 * The last review that was finished; null before one was.
		 */
		TSharedPtr<const FFlashReview> Last;

		/**
		 * The task of the run that was started last.
		 */
		UE::Tasks::FTask Task;
	};
}
