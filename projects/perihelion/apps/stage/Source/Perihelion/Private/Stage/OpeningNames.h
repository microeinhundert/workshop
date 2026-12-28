#pragma once

#include <atomic>

#include "Tasks/Task.h"

#include "Screens/WallNames.h"

namespace Perihelion
{
	/**
	 * The names the openings put on the LED wall. The stage's own is there from the start. An artist's can take longer
	 * to set and draw than a frame may, so a worker thread does it, one name after another, and no call waits for it.
	 * The game thread asks for them and takes them.
	 */
	class FOpeningNames : public FNoncopyable
	{
	public:
		/**
		 * Opens the typefaces, once for all names, and draws the stage's own name.
		 */
		FOpeningNames();

		/**
		 * Gives up what is being drawn and waits for the worker to stop.
		 */
		~FOpeningNames();

		/**
		 * The stage's own name (`WallNames::StagesOwn`), which stands where there is no other. It is null only on a
		 * stage whose typefaces were not generated, which the log says.
		 */
		TSharedPtr<const FWallName> Own() const;

		/**
		 * Has an artist's name drawn, and gives up one that still is.
		 */
		void Draw(FString Artist);

		/**
		 * Gives up the name that is being drawn.
		 */
		void GiveUp();

		/**
		 * Whether a name was asked for that nobody has taken yet.
		 */
		bool IsAwaited() const;

		/**
		 * The name asked for last, once and as soon as it is drawn: the stage's own where the artist's is empty or
		 * cannot be drawn. Null while there is none to take.
		 */
		TSharedPtr<const FWallName> Take();

		/**
		 * Waits until everything asked for is drawn, and draws what no worker has begun itself.
		 */
		void Wait() const;

	private:
		/**
		 * A name being drawn.
		 */
		struct FWork
		{
			/**
			 * Whether nobody waits for it any more.
			 */
			std::atomic<bool> bIsGivenUp = false;

			/**
			 * What was drawn, written by the worker before its task ends.
			 */
			TSharedPtr<const FWallName> Name;

			/**
			 * The work on it.
			 */
			UE::Tasks::FTask Task;
		};

		/**
		 * The typefaces, which one thread at a time reads.
		 */
		const WallNames::FNameTypefaces Typefaces;

		/**
		 * What `Own` answers.
		 */
		TSharedPtr<const FWallName> StagesOwn;

		/**
		 * The artist's name asked for last; none where it was taken or given up.
		 */
		TSharedPtr<FWork> Asked;

		/**
		 * The task that ends after all others; none before the first.
		 */
		UE::Tasks::FTask Last;
	};
}
