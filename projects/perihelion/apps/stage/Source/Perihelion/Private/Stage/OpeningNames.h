#pragma once

#include <atomic>

#include "Tasks/Task.h"

#include "Screens/WallNames.h"

namespace Perihelion
{
	/**
	 * The names the openings put on the LED wall, from when a show is started until each is drawn. Setting a name and
	 * making its drawing can take longer than a frame may, so a worker thread does it, one name after another, and no
	 * call waits for it. The game thread asks for them and takes them.
	 */
	class FOpeningNames : public FNoncopyable
	{
	public:
		/**
		 * Opens the typefaces, once for all names, and begins to draw the stage's own name.
		 */
		FOpeningNames();

		/**
		 * Gives up what is being drawn and waits for the worker to stop.
		 */
		~FOpeningNames();

		/**
		 * The stage's own name (`WallNames::StagesOwn`), which stands where there is no other; null until it is drawn.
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
		 * Waits until everything asked for is drawn.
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
		 * The typefaces, which one task at a time reads.
		 */
		const WallNames::FNameTypefaces Typefaces;

		/**
		 * The stage's own name, drawn before any other.
		 */
		const TSharedRef<FWork> OwnWork = MakeShared<FWork>();

		/**
		 * The artist's name asked for last; none where it was taken or given up.
		 */
		TSharedPtr<FWork> Asked;

		/**
		 * The task that ends after all others.
		 */
		UE::Tasks::FTask Last;
	};
}
