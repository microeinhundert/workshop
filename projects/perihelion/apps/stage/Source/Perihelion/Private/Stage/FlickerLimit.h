#pragma once

#include "CoreMinimal.h"

#include "Containers/StaticArray.h"

#include "DeviceSeconds.h"
#include "Stage/FlashCount.h"
#include "Stage/FlashWitness.h"

namespace Perihelion
{
	/**
	 * The one limit on flicker, behind the desk: it plays what playback and the programmer ask of every light that can
	 * flash a large part of the picture, and leaves out a flash that would come too soon (`FlashLimits`).
	 *
	 * It counts what the room does and not what a light does. A flash is a rise of the room's
	 * light, all sources together, by a tenth of what one of its systems gives at full
	 * (`FFlashCount`). So a chase, a sparkle and a slow fade pass, two halves of the room
	 * flashing in turn count as one room, and it makes no difference who asked for which flash.
	 *
	 * Sources that fill a part of the picture of their own are a group, and the light of the groups is counted beside
	 * the room's: that of each group, and that of any of them together. A group that flashes against the rest of the
	 * room leaves the room's light as it is, and flashes all the same for whoever looks at it. It is measured by the
	 * room's scale, so a group too small to brighten the room by a flash is never held for itself, and two such groups
	 * that flash together are held as the larger part of the picture they are.
	 *
	 * A flash that comes too soon is left out whole and never delayed, so those that are left stay on the beat. A light
	 * that is switched on rather than flashed waits as it was until its groups and the room may brighten again. Only
	 * what brightens a light that may not is held, the fewest groups that flash before more of them.
	 *
	 * What it plays is a function of what it was asked, step by step.
	 */
	class FFlickerLimit
	{
	public:
		/**
		 * The most groups the sources may be in.
		 */
		static constexpr int32 GroupCount = 5;

		/**
		 * How a light that swells goes on.
		 */
		struct FSwell
		{
			/**
			 * The light it will reach, and its own once it is there.
			 */
			double Light = 0.0;

			/**
			 * How long until it is bright enough for a flash or there, seconds of the devices' clock.
			 */
			double Seconds = 0.0;
		};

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
			 * When the flash it is in began on the devices' clock; none where it burns steadily.
			 */
			TOptional<FDeviceSeconds> BeganAt;

			/**
			 * The group it is in, the same at every step; none where it counts for the room alone.
			 */
			TOptional<int32> Group;

			/**
			 * How it goes on, where it takes several steps to its full, at every step of it; none for any other light.
			 * The others are held to the limit first, and it is left out where it may not come on top.
			 */
			TOptional<FSwell> Swell;
		};

		/**
		 * How far the clocks run in a step.
		 */
		struct FStep
		{
			/**
			 * The devices' clock at its end.
			 */
			FDeviceSeconds DeviceSeconds;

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
		 * Writes down what it did where there is a witness, which changes nothing of it.
		 */
		void Play(const FStep& Step, TConstArrayView<FSource> Asked, FFlashWitness* Witness = nullptr);

		/**
		 * Whether two would do the same from the next step on, whatever they are asked.
		 */
		bool GoesOnLike(const FFlickerLimit& Other) const;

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
			TOptional<FDeviceSeconds> LeftOut;

			/**
			 * The light a source that was switched on too soon waits at; none where it does not wait.
			 */
			TOptional<double> WaitsAt;

			/**
			 * Whether two are the same.
			 */
			bool operator==(const FPlayed& Other) const = default;
		};

		/**
		 * What is counted for itself: the room, or some of the groups together.
		 */
		struct FCounted
		{
			/**
			 * The groups, a bit each; none for the whole room.
			 */
			uint32 Groups = 0;

			/**
			 * Its flashes.
			 */
			FFlashCount Flashes;

			/**
			 * Whether a source of a group, or of none, is in it.
			 */
			bool Holds(const TOptional<int32>& Group) const;
		};

		/**
		 * The lights of a step, summed up as they are counted.
		 */
		struct FSums
		{
			/**
			 * The room's.
			 */
			FFlashCount::FMoment Room;

			/**
			 * Each group's.
			 */
			TStaticArray<FFlashCount::FMoment, GroupCount> Groups;

			/**
			 * The sum of what is counted.
			 */
			FFlashCount::FMoment SumOf(const FCounted& Of) const;
		};

		/**
		 * Every combination of the groups, those of the fewest first, and then the room.
		 */
		static TStaticArray<FCounted, 1 << GroupCount> Combinations();

		/**
		 * What a source would play now: nothing of a flash that is left out,
		 * no more than it waits at, and otherwise what it is asked for.
		 */
		static double LightOf(FPlayed& Source, const FSource& Asked);

		/**
		 * Tells a witness, where there is one, which flashes of some groups another came too soon after.
		 */
		static void NoteTooSoon(uint32 Groups, TConstArrayView<double> Flashes, FFlashWitness* Witness);

		/**
		 * The sums of the lights as `Lights` has them.
		 */
		FSums Sum(const FStep& Step, TConstArrayView<FSource> Asked) const;

		/**
		 * Lays the sources that swell over the others, which are held to the limit already, and leaves
		 * out each that may not come as far as it asks for. Says whether it left any out.
		 */
		bool LayOnSwelling(const FStep& Step, TConstArrayView<FSource> Asked, FFlashWitness* Witness);

		/**
		 * Holds back every source of what is counted that would
		 * brighten in this step. Says whether any did not wait already.
		 */
		bool HoldBack(const FCounted& Of, TConstArrayView<FSource> Asked, FFlashWitness* Witness);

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
		 * What is counted.
		 */
		TStaticArray<FCounted, 1 << GroupCount> Counted = Combinations();

		/**
		 * The count `HeldBack` reports.
		 */
		int32 Count = 0;
	};
}
