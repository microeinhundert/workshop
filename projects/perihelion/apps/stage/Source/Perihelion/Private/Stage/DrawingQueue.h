#pragma once

#include <atomic>

#include "Tasks/Task.h"
#include "Templates/ValueOrError.h"

#include "PerihelionAnswer.h"
#include "PerihelionScreenDrawings.h"
#include "Stage/GuardRefusal.h"
#include "Stage/ScreenDrawings.h"
#include "Svg/SvgLimits.h"

namespace Perihelion
{
	/**
	 * The commands that store drawings, from when they arrive until they are answered. Reading an SVG and making what
	 * is drawn of it takes up to about a second, so a worker thread does it, one command after another in the order
	 * they came, and no frame waits for it. The game thread takes them, lets the finished ones land and answers them.
	 */
	class FDrawingQueue : public FNoncopyable
	{
	public:
		/**
		 * The most drawings that wait at once. The dearest text takes about a second to be read and built, so the last
		 * of them is answered in six or seven, where a client waits for ten.
		 */
		static constexpr int32 MostDrawings = 6;

		/**
		 * The most commands that wait at once.
		 */
		static constexpr int32 MostCommands = 4;

		/**
		 * The most characters of the texts that wait at once.
		 */
		static constexpr int32 MostCharacters = 4 * SvgLimits::Characters;

		/**
		 * What a command comes to: the desk's answer, or why it is refused.
		 */
		using FOutcome = TValueOrError<FPerihelionAnswer, RemoteControlGuard::FRefusal>;

		/**
		 * Stores the drawings of a command on the desk, or refuses all of them as the desk is then.
		 */
		using FLand = TFunction<FOutcome(TConstArrayView<FScreenDrawings::FBuilt> Built)>;

		/**
		 * Tells whoever sent a command what it came to. It is called once,
		 * on the game thread, and whoever asked may have gone by then.
		 */
		using FAnswer = TUniqueFunction<void(const FOutcome& Outcome)>;

		/**
		 * A queue whose commands land by a function, which it calls on the game thread only.
		 */
		explicit FDrawingQueue(FLand Land);

		/**
		 * Gives up what waits, answers it so and waits for the worker
		 * to stop, which it does within the drawing it builds.
		 */
		~FDrawingQueue();

		/**
		 * Takes a command, which is answered later; or says why it does not, and then forgets the answer.
		 */
		TOptional<RemoteControlGuard::FRefusal> Take(FPerihelionScreenDrawings Command, FAnswer Answer);

		/**
		 * Has the drawings of some names go again as they land, since a
		 * command that removes them came after those that store them.
		 */
		void Remove(TConstArrayView<FString> Names);

		/**
		 * The names the commands that wait will store.
		 */
		TArray<FString> NamesToCome() const;

		/**
		 * Lets the commands land that are built, in the order they came, and
		 * answers them. The names to remove again are given as each has landed.
		 */
		void LetLand(const TFunctionRef<void(TConstArrayView<FString> Names)>& Drop);

		/**
		 * Waits until all of them are built.
		 */
		void Wait() const;

		/**
		 * Reads and builds the drawings of a command, all or none; any thread may ask. It
		 * stops within a drawing once it is told to, and what it gives then is of no use.
		 */
		static TValueOrError<TArray<FScreenDrawings::FBuilt>, RemoteControlGuard::FRefusal> Build(const FPerihelionScreenDrawings& Command, const std::atomic<bool>& bIsGivenUp);

	private:
		/**
		 * One command that waits.
		 */
		struct FWaiting
		{
			/**
			 * The command.
			 */
			FPerihelionScreenDrawings Command;

			/**
			 * What was built of it, written by the worker before its task ends.
			 */
			TOptional<TValueOrError<TArray<FScreenDrawings::FBuilt>, RemoteControlGuard::FRefusal>> Built;

			/**
			 * Whether the stage has ended.
			 */
			std::atomic<bool> bIsGivenUp = false;

			/**
			 * Those of its names that a later command removes.
			 */
			TArray<FString> Removed;

			/**
			 * Whom to answer.
			 */
			FAnswer Answer;

			/**
			 * The work on it.
			 */
			UE::Tasks::FTask Task;
		};

		/**
		 * How a command lands.
		 */
		FLand Land;

		/**
		 * The commands, in the order they came.
		 */
		TArray<TSharedRef<FWaiting>> Waiting;
	};
}
