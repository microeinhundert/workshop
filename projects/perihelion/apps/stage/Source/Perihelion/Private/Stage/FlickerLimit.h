#pragma once

#include "CoreMinimal.h"

#include "Flash.h"

namespace Perihelion
{
	/**
	 * The one limit on flicker, behind the desk: it plays what playback and the programmer ask of every light that can
	 * flash a large part of the picture, and leaves out a flash that would come too soon (`FlashLimits`).
	 *
	 * It counts what the room does and not what a light does. A flash is a rise of the room's light, all sources
	 * together, by a tenth of what one of its systems gives at full, within the shortest time two flashes may stand
	 * apart, and it is over once the light has fallen by as much. So a chase, a sparkle and a slow fade pass, two
	 * halves of the room flashing in turn count as one room, and it makes no difference who asked for which flash.
	 *
	 * A flash that comes too soon is left out whole and never delayed, so those that are left stay on the beat. A light
	 * that is switched on rather than flashed waits as it was until the room may brighten again.
	 *
	 * What it plays is a function of what it was asked, step by step.
	 */
	class FFlickerLimit
	{
	public:
		/**
		 * One light as it is asked for over a step.
		 */
		struct FSource
		{
			/**
			 * Its light, as a share of what its system gives at full: all of a system's sources at full add up to 1.
			 */
			double Light = 0.0;

			/**
			 * When the flash it is in began, seconds on the devices' clock; none where it burns steadily.
			 */
			TOptional<double> BeganAt;
		};

		/**
		 * How far the room's light rises and falls in a flash, as a share of a system's full light.
		 */
		static constexpr double Swing = 0.1;

		/**
		 * How far the clocks run in a step.
		 */
		struct FStep
		{
			/**
			 * The devices' clock at its end, seconds.
			 */
			double DeviceSeconds = 0.0;

			/**
			 * How long it lasts in the world, seconds.
			 */
			double WorldSeconds = 0.0;

			/**
			 * How fast the devices' clock runs, seconds of it to a second of the world.
			 */
			double DeviceSpeed = 1.0;
		};

		/**
		 * Plays a step: takes what is asked of every source, the same sources in the same order each time.
		 */
		void Play(const FStep& Step, TConstArrayView<FSource> Asked);

		/**
		 * How much of what was asked of a source in the last step passes, 0 to 1.
		 */
		double Passed(int32 Source) const;

		/**
		 * Lets go of the flashes held back, since the devices' clock was set to another moment and their beginnings
		 * mean nothing on it any more. The flashes the room has seen still count.
		 */
		void OnClockSet();

		/**
		 * How many flashes it has left out, those of one moment together as one.
		 */
		int32 HeldBack() const;

	private:
		/**
		 * What the limit does with a source.
		 */
		struct FPlayed
		{
			/**
			 * The light it played in the last step.
			 */
			double Light = 0.0;

			/**
			 * The share of the asked light that was.
			 */
			double Share = 1.0;

			/**
			 * The beginning of the flash it leaves out, on the devices' clock; none where it leaves none out.
			 */
			TOptional<double> LeftOut;

			/**
			 * The light a source that was switched on too soon waits at; none where it does not wait.
			 */
			TOptional<double> WaitsAt;
		};

		/**
		 * The room's light at a moment.
		 */
		struct FMoment
		{
			/**
			 * The moment, seconds the limit has run.
			 */
			double Seconds = 0.0;

			/**
			 * The light.
			 */
			double Light = 0.0;
		};

		/**
		 * What a source would play now: nothing of a flash that is left out, no more than it waits at, and otherwise
		 * what it is asked for.
		 */
		static double LightOf(FPlayed& Source, const FSource& Asked);

		/**
		 * Whether a flash may begin at a moment, by those before it.
		 */
		bool MayBeginAt(double Beginning) const;

		/**
		 * When the flash that a step's rise makes began, seconds the limit has run: with the first of the flashes that
		 * brighten the room in it, and with the step itself where none does.
		 */
		double BeginningOf(const FStep& Step, TConstArrayView<FSource> Asked) const;

		/**
		 * Holds back every source that would brighten in this step.
		 */
		void HoldBack(TConstArrayView<FSource> Asked);

		/**
		 * The room's light, all sources together, as `Lights` has them.
		 */
		double Room() const;

		/**
		 * What it does with each source.
		 */
		TArray<FPlayed> Sources;

		/**
		 * What each source would play in the step at hand; kept to be filled again.
		 */
		TArray<double> Lights;

		/**
		 * How long the limit has run, seconds of the world.
		 */
		double Seconds = 0.0;

		/**
		 * When the last flashes began, the latest last: as many as may fall into five seconds.
		 */
		TArray<double> Begun;

		/**
		 * The room's light since the last flash was over, as far back as a rise counts.
		 */
		TArray<FMoment> Recent;

		/**
		 * The most light of the flash the room is in; none between two.
		 */
		TOptional<double> Peak;

		/**
		 * The room's light in the last step.
		 */
		double LastLight = 0.0;

		/**
		 * Whether the room brightened by a flash's worth within the last step alone.
		 */
		bool bJumped = false;

		/**
		 * The count `HeldBack` reports.
		 */
		int32 Count = 0;
	};
}
