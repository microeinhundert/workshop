#pragma once

#include <atomic>

#include "Containers/StaticArray.h"
#include "Templates/UniquePtr.h"

#include "Clips/ClipMusic.h"
#include "Clips/ClipPlace.h"
#include "Clips/LaneTimes.h"
#include "Clips/RigClip.h"

namespace Perihelion
{
	/**
	 * What the Clips of some Lanes show on one part of the rig at any beat, as
	 * `projects/perihelion/packages/score/SPECIFICATION.md` says it, whose rules the words in bold name. What is
	 * the part's own is in its type, which `FHeadPart` shows: how many units it has, what one shows at rest,
	 * what its light is, and how a Clip is laid on it and blended. The answer to a beat depends on the beat
	 * alone (**pure-moment**), so a jump needs no run-up, and several threads may ask at once.
	 */
	template <typename PartType> class TRigLanes
	{
	public:
		/**
		 * What a unit of the part shows.
		 */
		using FState = PartType::FState;

		/**
		 * The Lanes, the lowest first, over what their Clips play by.
		 */
		TRigLanes(TSharedRef<const FClipMusic> InMusic, TConstArrayView<TRigLane<PartType>> InLanes);

		/**
		 * Gives every unit, by its place in the rig, what it shows at a beat (**order**).
		 */
		void Show(double Beat, TArrayView<FState> States) const;

		/**
		 * The same over what every unit has already, in place of rest. It gives light
		 * where rest does and nowhere else, since what fades hang on is remembered.
		 */
		void ShowOver(double Beat, TArrayView<FState> States) const;

		/**
		 * The light a unit gives in a state at a beat.
		 */
		using FLight = TFunctionRef<double(const FState& State, int32 Id, double Beat)>;

		/**
		 * The Clips that have some units brighten together from one beat to another, or from the dark where there is
		 * none: of each Lane without which a unit would not, or not as much, the one that plays there now, or that has
		 * just ended. So where one Clip gives the light and another has it flash, both are named, and one that stands
		 * meanwhile, that another covers, or that moves as much light away as it brings, is not. Of two that do the
		 * same the upper one counts. The units are given by their places in the rig. Before, they gave a share of what
		 * they are asked for now, which is less than they were asked for then where a limit held them back.
		 */
		TArray<FClipPlace> Brightening(TConstArrayView<int32> Ids, TOptional<double> Before, double Gave, double Beat, const FLight& Light) const;

	private:
		/**
		 * What a Clip sets on a unit.
		 */
		using FHeld = PartType::FHeld;

		/**
		 * A Lane.
		 */
		struct FLane
		{
			/**
			 * When its Clips play.
			 */
			FLaneTimes Times;

			/**
			 * What each of them sets.
			 */
			TArray<TSharedPtr<const typename PartType::FPrepared>> Sets;

			/**
			 * Which Clip of the Score each of them is.
			 */
			TArray<FClipPlace> Places;

			/**
			 * The place of what is known of its first Clip on the first unit (`Facts`).
			 */
			int32 FirstFact = 0;

			/**
			 * What a Clip sets on a unit; null where it leaves it alone.
			 */
			const FHeld* Find(const int32 Clip, const int32 Id) const
			{
				return Sets[Clip] ? Sets[Clip]->Find(Id) : nullptr;
			}
		};

		/**
		 * A stretch of beats.
		 */
		struct FStretch
		{
			/**
			 * The first beat of it.
			 */
			double Start = 0.0;

			/**
			 * The first beat after it.
			 */
			double End = 0.0;
		};

		/**
		 * What of a Clip on a unit hangs on what is below it at one beat of its own, and so is the same whenever it is
		 * asked: it is worked out as a beat first needs it, and remembered.
		 */
		enum class EFact : uint8
		{
			/**
			 * Whether the unit has light as the Clip starts, from the Clip before or from below (**dark-below**).
			 */
			ComesFromLight,

			/**
			 * Whether the Clip before leaves the unit to go out as it was playing (**light-left-behind**).
			 */
			IsLeftBehind,

			/**
			 * Whether what is below has light as the Clip ends (**dark-below**).
			 */
			GoesToLight,
		};

		/**
		 * What of a unit is asked for.
		 */
		enum class EAsked : uint8
		{
			/**
			 * All of it.
			 */
			Everything,

			/**
			 * Its light, which fades the same whatever the facts are. So a fact, which hangs on
			 * light alone, never asks for another: one beat would lead on through the whole Score.
			 */
			LightAlone,
		};

		class FMoment;
		class FMoments;

		/**
		 * Gives every unit what it shows at a beat, by the moments of what the Lanes lie over.
		 */
		void ShowFrom(double Beat, FMoments& Moments, TArrayView<FState> States) const;

		/**
		 * Notes on each unit of a Lane that the Lane has a Clip on it, and when one lights it.
		 */
		void NoteUnitsOf(int32 Lane);

		/**
		 * Puts stretches in the order of time, and makes those one that have no gap between them.
		 */
		static void Join(TArray<FStretch>& Stretches);

		/**
		 * Without what leaves this much of a change, the change is as good as the same.
		 */
		static constexpr double Nearly = 0.9;

		/**
		 * How much of some units' brightening needs a Clip.
		 */
		struct FShare
		{
			/**
			 * The Clip, by its places in this rig.
			 */
			FClipPlace Clip;

			/**
			 * What the units that need it brighten by, less what those that it darkens lose.
			 */
			double Rise = 0.0;
		};

		/**
		 * From one moment to another, as the light of some units is asked for.
		 */
		struct FStep
		{
			/**
			 * The units, by their places in the rig.
			 */
			TConstArrayView<int32> Ids;

			/**
			 * The first; null for the dark before the Score.
			 */
			FMoment* Before;

			/**
			 * How much of the light that was asked for at the first was passed.
			 */
			double Passed;

			/**
			 * The second.
			 */
			FMoment& Now;

			/**
			 * The light of a unit.
			 */
			const FLight& Light;

			/**
			 * All moments.
			 */
			FMoments& Moments;

			/**
			 * What `LargerOf` found for each Lane that was asked for.
			 */
			mutable TMap<int32, FClipPlace> Larger;
		};

		/**
		 * How a unit's light changes in a step.
		 */
		struct FChange
		{
			/**
			 * By how much it brightens, below 0 where it darkens.
			 */
			double Rise = 0.0;

			/**
			 * The Clips that make the change.
			 */
			TArray<FClipPlace> MadeBy;

			/**
			 * Those without which it would not brighten as much, though they give their light all along.
			 */
			TArray<FClipPlace> GivenBy;
		};

		/**
		 * The Clips of a Lane on a unit in a step.
		 */
		struct FClipsOn
		{
			/**
			 * The one that plays at its end.
			 */
			TOptional<FClipPlace> Now;

			/**
			 * The one before that, where it fades away in the step, or the one that plays at the start of the step.
			 */
			TOptional<FClipPlace> Before;
		};

		/**
		 * What is other than it is, to see what it does.
		 */
		struct FAltered
		{
			/**
			 * The Lanes that are not there.
			 */
			TConstArrayView<int32> Spared;

			/**
			 * A Lane that stands still.
			 */
			int32 Held = INDEX_NONE;

			/**
			 * The moment it stands at.
			 */
			FMoment* Until = nullptr;

			/**
			 * A Clip that is the only one of its Lane, with all of its light.
			 */
			TOptional<FClipPlace> Alone;
		};

		/**
		 * The share of a Clip among some, which it is added to where it has none.
		 */
		static FShare& ShareIn(TArray<FShare>& Shares, const FClipPlace& Clip);

		/**
		 * The Clips of the shares that count beside the largest.
		 */
		static TArray<FClipPlace> LargestOf(TConstArrayView<FShare> Shares);

		/**
		 * The shares of the Clips in what some units brighten by from one beat to another, or
		 * from the dark, where so much of the light that was asked for at the first was passed.
		 */
		TArray<FShare> SharesOf(TConstArrayView<int32> Ids, TOptional<double> Before, double Passed, double Beat, const FLight& Light, FMoments& Moments) const;

		/**
		 * By how much a unit would brighten in a step, below 0 where it would darken.
		 */
		double RiseOf(int32 Id, const FStep& Step, const FAltered& Altered) const;

		/**
		 * What has a unit brighten or darken in a step by so much.
		 */
		FChange ChangeOf(int32 Id, const FStep& Step, double Rise) const;

		/**
		 * Which Clip of a Lane it is that has a unit brighten or darken, where the Lane does: of two that
		 * fade into each other the one with the larger part in it. Otherwise light goes with the Clip before,
		 * and comes with the one that plays, unless that brings none and the one before only kept light away.
		 */
		FClipPlace ChangingOf(int32 Id, int32 Lane, const FClipsOn& Clips, const FStep& Step, bool bBrightens) const;

		/**
		 * Which of two Clips of a Lane that fade into each other has the larger part in how the light of all units
		 * changes, by what each has them give beyond their light without the Lane. It is one answer for all of them,
		 * so that light which only moves among them stays of one Clip.
		 */
		FClipPlace LargerOf(int32 Lane, const FClipsOn& Clips, const FStep& Step) const;

		/**
		 * The light of some units at a moment of a step, or near it.
		 */
		double LightOf(TConstArrayView<int32> Ids, const FAltered& Altered, FMoment& Moment, const FStep& Step) const;

		/**
		 * Whether the light of some units goes out again by a Clip soon after a step, as in a flash.
		 */
		bool GoesOut(TConstArrayView<int32> Ids, const FClipPlace& Clip, const FStep& Step) const;

		/**
		 * Whether the Clip of a Lane that plays at the end of a step
		 * fades in from the one before it, at either end of it.
		 */
		bool FadesIn(int32 Lane, int32 Clip, const FStep& Step) const;

		/**
		 * The Clips of a Lane on a unit in a step.
		 */
		FClipsOn ClipsOn(int32 Id, int32 Lane, const FStep& Step) const;

		/**
		 * What a unit would show at a moment. What else the fades of its Clips hang on stays as it is (`EFact`).
		 */
		FState ShownWith(const FAltered& Altered, int32 Id, FMoment& Moment, FMoments& Moments) const;

		/**
		 * What a unit shows at a beat by the Lanes before one.
		 */
		FState Below(EAsked Asked, int32 Id, int32 Lane, FMoment& Moment, FMoments& Moments) const;

		/**
		 * Lays what a Lane shows on a unit over what is below it.
		 */
		void LayLane(EAsked Asked, int32 Id, int32 Lane, FMoment& Moment, FMoments& Moments, FState& State) const;

		/**
		 * A fact of a Clip of a Lane on a unit.
		 */
		bool IsFact(EFact Fact, int32 Id, int32 Lane, int32 Clip, FMoments& Moments) const;

		/**
		 * Works out a fact.
		 */
		bool FindOut(EFact Fact, int32 Id, int32 Lane, int32 Clip, FMoments& Moments) const;

		/**
		 * The beat whose place a unit that no Clip lights waits in for the Clip
		 * that does next; none while one lights it, and after the last (**mark**).
		 */
		TOptional<double> MarkOf(int32 Id, double Beat) const;

		/**
		 * What the Clips play by.
		 */
		TSharedRef<const FClipMusic> Music;

		/**
		 * The Lanes.
		 */
		TArray<FLane> Lanes;

		/**
		 * The Lanes that have a Clip on each unit, the lowest first.
		 */
		TStaticArray<TArray<int32>, PartType::Count> LanesOf;

		/**
		 * When some Clip lights each unit, in the order of time, with
		 * a gap between any two; empty in a part that has no Marks.
		 */
		TStaticArray<TArray<FStretch>, PartType::Count> Lit;

		/**
		 * What is known of the facts of each Clip on each unit, a byte for all three: two bits for each, 0 as long
		 * as it was not asked for. Threads that ask for one at once work out the same, so either may write it.
		 */
		TUniquePtr<std::atomic<uint8>[]> Facts;
	};
}
