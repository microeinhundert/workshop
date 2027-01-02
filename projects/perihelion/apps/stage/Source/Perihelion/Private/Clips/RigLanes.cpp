#include "Clips/RigLanes.h"

#include "Algo/AnyOf.h"
#include "Algo/BinarySearch.h"
#include "Algo/Transform.h"
#include "Containers/Map.h"

#include "Clips/HeadPart.h"
#include "Clips/LaserPart.h"
#include "Clips/PixelTubePart.h"
#include "Clips/StrobePart.h"
#include "Clips/TrussPart.h"

namespace Perihelion
{
	/**
	 * What of a beat is the same for every unit: which Clip plays in a Lane, and what its values are read at.
	 */
	template <typename PartType> class TRigLanes<PartType>::FMoment
	{
	public:
		/**
		 * The Lanes at a beat.
		 */
		FMoment(const TRigLanes& InRig, const double InBeat) : Rig(InRig), Beat(InBeat)
		{
			Known.SetNum(Rig.Lanes.Num());
		}

		/**
		 * The beat.
		 */
		double At() const
		{
			return Beat;
		}

		/**
		 * The Clip that plays in a Lane, by its place there; none where none does.
		 */
		int32 PlayingIn(const int32 Lane)
		{
			TOptional<int32>& Playing = Known[Lane].Playing;

			if (!Playing)
			{
				Playing = Rig.Lanes[Lane].Times.PlayingAt(Beat);
			}

			return *Playing;
		}

		/**
		 * Lays what a Clip of a Lane sets on a unit over a state of it.
		 */
		void LayClip(const int32 Lane, const int32 Clip, const FHeld& Held, FState& State)
		{
			// A Clip and the one before it are asked for in turns, so each of the two has a place of its own.
			FKnownClip& Read = Known[Lane].Clips[Clip % 2];

			if (Read.Clip != Clip)
			{
				Read = {.Clip = Clip, .Reading = Rig.Music->ReadingOf(Rig.Lanes[Lane].Times[Clip], Beat)};
			}

			PartType::LayOver(Held, Rig.Music->Colors(), Read.Reading, State);
		}

	private:
		/**
		 * What is known of a Clip.
		 */
		struct FKnownClip
		{
			/**
			 * The Clip, by its place in its Lane; none before one was asked for.
			 */
			int32 Clip = INDEX_NONE;

			/**
			 * What its values are read at.
			 */
			FClipReading Reading;
		};

		/**
		 * What is known of a Lane.
		 */
		struct FKnownLane
		{
			/**
			 * The Clip that plays.
			 */
			TOptional<int32> Playing;

			/**
			 * Two of its Clips.
			 */
			FKnownClip Clips[2];
		};

		/**
		 * The Lanes.
		 */
		const TRigLanes& Rig;

		/**
		 * The beat.
		 */
		double Beat = 0.0;

		/**
		 * What is known of each Lane.
		 */
		TArray<FKnownLane> Known;
	};

	/**
	 * The beats asked at: that of the frame, and those at which a unit's Mark or a fact of a Clip stands.
	 */
	template <typename PartType> class TRigLanes<PartType>::FMoments
	{
	public:
		/**
		 * None yet of some Lanes.
		 */
		explicit FMoments(const TRigLanes& InRig, const TConstArrayView<FState> InUnder = {}) : Rig(InRig), Under(InUnder)
		{
		}

		/**
		 * What a unit shows where no Clip sets it.
		 */
		FState UnderAll(const int32 Id) const
		{
			return Under.IsEmpty() ? PartType::AtRest(Id) : Under[Id];
		}

		/**
		 * The Lanes at a beat.
		 */
		FMoment& At(const double Beat)
		{
			TUniquePtr<FMoment>& Moment = Known.FindOrAdd(Beat);

			if (!Moment)
			{
				Moment = MakeUnique<FMoment>(Rig, Beat);
			}

			return *Moment;
		}

	private:
		/**
		 * The Lanes.
		 */
		const TRigLanes& Rig;

		/**
		 * What every unit shows without the Lanes; empty where that is rest.
		 */
		TConstArrayView<FState> Under;

		/**
		 * The moments that were asked for, by their beats.
		 */
		TMap<double, TUniquePtr<FMoment>> Known;
	};

	template <typename PartType> TRigLanes<PartType>::TRigLanes(TSharedRef<const FClipMusic> InMusic, const TConstArrayView<TRigLane<PartType>> InLanes) : Music(MoveTemp(InMusic))
	{
		int32 ClipCount = 0;

		for (const TRigLane<PartType>& Clips : InLanes)
		{
			TArray<FClipTiming> Timings;
			Algo::Transform(Clips, Timings, &TRigClip<PartType>::Timing);
			FLane& Lane = Lanes.Add_GetRef({.Times = FLaneTimes(Timings), .FirstFact = ClipCount * PartType::Count});
			Algo::Transform(Clips, Lane.Sets, &TRigClip<PartType>::Sets);
			Algo::Transform(Clips, Lane.Places, &TRigClip<PartType>::Place);
			ClipCount += Clips.Num();
			NoteUnitsOf(Lanes.Num() - 1);
		}

		for (TArray<FStretch>& Stretches : Lit)
		{
			Join(Stretches);
		}

		Facts = MakeUnique<std::atomic<uint8>[]>(ClipCount * PartType::Count);
	}

	template <typename PartType> void TRigLanes<PartType>::NoteUnitsOf(const int32 Lane)
	{
		const FLane& Noted = Lanes[Lane];

		for (int32 Clip = 0; Clip < Noted.Times.Num(); ++Clip)
		{
			if (!Noted.Sets[Clip])
			{
				continue;
			}

			const FStretch Lighting{.Start = Noted.Times[Clip].Timing.StartBeat, .End = Noted.Times.ShownUntil(Clip)};

			for (const int32 Id : Noted.Sets[Clip]->Ids())
			{
				if (LanesOf[Id].IsEmpty() || LanesOf[Id].Last() != Lane)
				{
					LanesOf[Id].Add(Lane);
				}

				if (PartType::bIsMarked && PartType::IsLighting(*Noted.Find(Clip, Id)))
				{
					Lit[Id].Add(Lighting);
				}
			}
		}
	}

	template <typename PartType> void TRigLanes<PartType>::Join(TArray<FStretch>& Stretches)
	{
		Stretches.Sort([](const FStretch& First, const FStretch& Second) {
			return First.Start < Second.Start;
		});
		TArray<FStretch> Joined;

		for (const FStretch& Each : Stretches)
		{
			if (!Joined.IsEmpty() && Each.Start <= Joined.Last().End)
			{
				Joined.Last().End = FMath::Max(Joined.Last().End, Each.End);
			}
			else
			{
				Joined.Add(Each);
			}
		}

		Stretches = MoveTemp(Joined);
	}

	template <typename PartType> void TRigLanes<PartType>::Show(const double Beat, const TArrayView<FState> States) const
	{
		FMoments Moments(*this);
		ShowFrom(Beat, Moments, States);
	}

	template <typename PartType> void TRigLanes<PartType>::ShowOver(const double Beat, const TArrayView<FState> States) const
	{
		const TArray<FState> Under(States);
		FMoments Moments(*this, Under);
		ShowFrom(Beat, Moments, States);
	}

	template <typename PartType> void TRigLanes<PartType>::ShowFrom(const double Beat, FMoments& Moments, const TArrayView<FState> States) const
	{
		check(States.Num() == PartType::Count);
		FMoment& Now = Moments.At(Beat);

		for (int32 Id = 0; Id < PartType::Count; ++Id)
		{
			States[Id] = Below(EAsked::Everything, Id, Lanes.Num(), Now, Moments);

			if constexpr (PartType::bIsMarked)
			{
				if (const TOptional<double> Mark = MarkOf(Id, Beat))
				{
					PartType::WaitAt(Below(EAsked::Everything, Id, Lanes.Num(), Moments.At(*Mark), Moments), States[Id]);
				}
			}
		}
	}

	template <typename PartType> TArray<FClipPlace> TRigLanes<PartType>::Brightening(const TConstArrayView<int32> Ids, const TOptional<double> Before, const double Gave, const double Beat, const FLight& Light) const
	{
		FMoments Moments(*this);
		double AskedBefore = 0.0;
		double AskedNow = 0.0;

		for (const int32 Id : Ids)
		{
			AskedBefore += Before ? Light(Below(EAsked::Everything, Id, Lanes.Num(), Moments.At(*Before), Moments), Id, *Before) : 0.0;
			AskedNow += Light(Below(EAsked::Everything, Id, Lanes.Num(), Moments.At(Beat), Moments), Id, Beat);
		}

		TArray<FShare> Shares = SharesOf(Ids, Before, 1.0, Beat, Light, Moments);

		if (const double Given = Gave * AskedNow; Given < AskedBefore)
		{
			// A limit held them back before. Light that waited for its turn comes now, though it is asked for no
			// more than before, and a flash after one that was left out is asked for now: the Clips of both count.
			for (const FShare& Waited : SharesOf(Ids, Before, Given / AskedBefore, Beat, Light, Moments))
			{
				FShare& Share = ShareIn(Shares, Waited.Clip);
				Share.Rise = FMath::Max(Share.Rise, Waited.Rise);
			}
		}

		TArray<FClipPlace> Needed = LargestOf(Shares);
		Needed.StableSort([](const FClipPlace& One, const FClipPlace& Other) {
			return One.Lane < Other.Lane;
		});

		for (FClipPlace& Clip : Needed)
		{
			Clip = Lanes[Clip.Lane].Places[Clip.Clip];
		}

		return Needed;
	}

	template <typename PartType> auto TRigLanes<PartType>::ShareIn(TArray<FShare>& Shares, const FClipPlace& Clip) -> FShare&
	{
		const int32 Share = Shares.IndexOfByPredicate([&Clip](const FShare& Other) {
			return Other.Clip == Clip;
		});

		return Share == INDEX_NONE ? Shares.Add_GetRef({.Clip = Clip}) : Shares[Share];
	}

	template <typename PartType> auto TRigLanes<PartType>::SharesOf(const TConstArrayView<int32> Ids, const TOptional<double> Before, const double Passed, const double Beat, const FLight& Light, FMoments& Moments) const -> TArray<FShare>
	{
		const FStep Step{.Ids = Ids, .Before = Before ? &Moments.At(*Before) : nullptr, .Passed = Passed, .Now = Moments.At(Beat), .Light = Light, .Moments = Moments};
		TArray<FChange> Changes;

		for (const int32 Id : Ids)
		{
			if (const double Rise = RiseOf(Id, Step, {}); Rise != 0.0)
			{
				Changes.Add(ChangeOf(Id, Step, Rise));
			}
		}

		// What moves light along takes as much from some units as it brings to others.
		TArray<FShare> Moved;

		for (const FChange& Change : Changes)
		{
			for (const FClipPlace& Clip : Change.MadeBy)
			{
				ShareIn(Moved, Clip).Rise += Change.Rise;
			}
		}

		const TArray<FClipPlace> Makers = LargestOf(Moved);
		TArray<FShare> Shares = Moved.FilterByPredicate([&Makers](const FShare& Share) {
			return Makers.Contains(Share.Clip);
		});

		for (const FChange& Change : Changes)
		{
			const bool bIsOfMakers = Change.MadeBy.IsEmpty() || Algo::AnyOf(Change.MadeBy, [&Makers](const FClipPlace& Clip) {
				return Makers.Contains(Clip);
			});

			for (const FClipPlace& Clip : Change.GivenBy)
			{
				ShareIn(Shares, Clip).Rise += bIsOfMakers ? Change.Rise : 0.0;
			}
		}

		return Shares;
	}

	template <typename PartType> TArray<FClipPlace> TRigLanes<PartType>::LargestOf(const TConstArrayView<FShare> Shares)
	{
		// One that changes a unit or two beside those that flash is no part of the flash.
		constexpr double LeastOfMost = 0.1;
		double Most = 0.0;

		for (const FShare& Share : Shares)
		{
			Most = FMath::Max(Most, Share.Rise);
		}

		TArray<FClipPlace> Largest;

		for (const FShare& Share : Shares)
		{
			if (Share.Rise > 0.0 && Share.Rise >= LeastOfMost * Most)
			{
				Largest.Add(Share.Clip);
			}
		}

		return Largest;
	}

	template <typename PartType> double TRigLanes<PartType>::RiseOf(const int32 Id, const FStep& Step, const FAltered& Altered) const
	{
		return LightOf({Id}, Altered, Step.Now, Step) - (Step.Before ? Step.Passed * LightOf({Id}, Altered, *Step.Before, Step) : 0.0);
	}

	template <typename PartType> auto TRigLanes<PartType>::ChangeOf(const int32 Id, const FStep& Step, const double Rise) const -> FChange
	{
		FChange Change{.Rise = Rise};
		// Without these the unit brightens as much still, so they count for none of it.
		TArray<int32> Spared;

		for (const int32 Lane : LanesOf[Id])
		{
			const FClipsOn Clips = ClipsOn(Id, Lane, Step);

			if (!Clips.Now && !Clips.Before)
			{
				continue;
			}

			// The change is made by a Lane that changes, and not by one that gives its light all along.
			const double Held = Step.Before ? Step.Light(ShownWith({.Held = Lane, .Until = Step.Before}, Id, Step.Now, Step.Moments), Id, Step.Now.At()) : 0.0;
			const double Before = Step.Before ? Step.Passed * Step.Light(ShownWith({}, Id, *Step.Before, Step.Moments), Id, Step.Before->At()) : 0.0;
			const bool bMakesIt = Step.Before && FMath::Sign(Rise) * (Held - Before) < Nearly * FMath::Abs(Rise);

			if (Rise < 0.0)
			{
				if (bMakesIt)
				{
					Change.MadeBy.Add(ChangingOf(Id, Lane, Clips, Step, false));
				}

				continue;
			}

			Spared.Add(Lane);

			if (FMath::Min(RiseOf(Id, Step, {.Spared = {Lane}}), RiseOf(Id, Step, {.Spared = Spared})) < Nearly * Rise)
			{
				Spared.Pop();
				(bMakesIt ? Change.MadeBy : Change.GivenBy).Add(ChangingOf(Id, Lane, Clips, Step, true));
			}
		}

		return Change;
	}

	template <typename PartType> FClipPlace TRigLanes<PartType>::ChangingOf(const int32 Id, const int32 Lane, const FClipsOn& Clips, const FStep& Step, const bool bBrightens) const
	{
		if (!Step.Before || !Clips.Now || !Clips.Before || *Clips.Now == *Clips.Before)
		{
			return Clips.Now ? *Clips.Now : *Clips.Before;
		}

		if (FadesIn(Lane, Clips.Now->Clip, Step))
		{
			return LargerOf(Lane, Clips, Step);
		}

		if (!bBrightens)
		{
			return *Clips.Before;
		}

		const double With = LightOf({Id}, {}, Step.Now, Step);

		// Where the one that plays brings no light, the one before it kept some away, unless it is a flash itself.
		return Nearly * With > LightOf({Id}, {.Spared = {Lane}}, Step.Now, Step) || GoesOut({Id}, *Clips.Now, Step) ? *Clips.Now : *Clips.Before;
	}

	template <typename PartType> FClipPlace TRigLanes<PartType>::LargerOf(const int32 Lane, const FClipsOn& Clips, const FStep& Step) const
	{
		if (const FClipPlace* const Known = Step.Larger.Find(Lane))
		{
			return *Known;
		}

		const FLane& Of = Lanes[Lane];
		const TArray<int32> Both = TArray<int32>(Step.Ids).FilterByPredicate([&Of, &Clips](const int32 Id) {
			return Of.Find(Clips.Before->Clip, Id) && Of.Find(Clips.Now->Clip, Id);
		});

		/**
		 * How far the one that plays has faded in at a moment.
		 */
		const auto FadedInAt = [&Of, &Clips, Lane](FMoment& Moment) {
			return Moment.PlayingIn(Lane) == Clips.Now->Clip ? Of.Times[Clips.Now->Clip].FadedIn(Moment.At()) : 0.0;
		};

		// What each has the units give by its share, beyond their light without the Lane.
		const double Without = LightOf(Both, {.Spared = {Lane}}, Step.Now, Step);
		const double ShareThen = FadedInAt(*Step.Before);
		const double ShareNow = FadedInAt(Step.Now);
		const double ByBefore = (1.0 - ShareNow) * (LightOf(Both, {.Alone = Clips.Before}, Step.Now, Step) - Without) - (1.0 - ShareThen) * (Step.Passed * LightOf(Both, {.Alone = Clips.Before}, *Step.Before, Step) - Without);
		double ByNow = ShareNow * (LightOf(Both, {.Alone = Clips.Now}, Step.Now, Step) - Without);

		if (ShareThen > 0.0)
		{
			ByNow -= ShareThen * (Step.Passed * LightOf(Both, {.Alone = Clips.Now}, *Step.Before, Step) - Without);
		}

		const bool bBrightens = ByBefore + ByNow >= 0.0;
		const bool bIsNow = bBrightens ? ByNow >= ByBefore || GoesOut(Both, *Clips.Now, Step) : ByNow <= ByBefore;

		return Step.Larger.Add(Lane, bIsNow ? *Clips.Now : *Clips.Before);
	}

	template <typename PartType> double TRigLanes<PartType>::LightOf(const TConstArrayView<int32> Ids, const FAltered& Altered, FMoment& Moment, const FStep& Step) const
	{
		double Light = 0.0;

		for (const int32 Id : Ids)
		{
			Light += Step.Light(ShownWith(Altered, Id, Moment, Step.Moments), Id, Moment.At());
		}

		return Light;
	}

	template <typename PartType> bool TRigLanes<PartType>::GoesOut(const TConstArrayView<int32> Ids, const FClipPlace& Clip, const FStep& Step) const
	{
		const double With = LightOf(Ids, {.Alone = Clip}, Step.Now, Step);
		const double Without = LightOf(Ids, {.Spared = {Clip.Lane}}, Step.Now, Step);

		for (const int32 Steps : {2, 4, 8, 16})
		{
			FMoment& Later = Step.Moments.At(Step.Now.At() + Steps * (Step.Now.At() - Step.Before->At()));

			// It is held against the light without it, which may change in the meantime.
			if (Later.PlayingIn(Clip.Lane) == Clip.Clip && LightOf(Ids, {.Alone = Clip}, Later, Step) * Without < Nearly * With * LightOf(Ids, {.Spared = {Clip.Lane}}, Later, Step))
			{
				return true;
			}
		}

		return false;
	}

	template <typename PartType> bool TRigLanes<PartType>::FadesIn(const int32 Lane, const int32 Clip, const FStep& Step) const
	{
		const FStandingClip& Playing = Lanes[Lane].Times[Clip];

		return Playing.bFadesFromBefore && (Playing.IsFadingIn(Step.Now.At()) || (Step.Before && Step.Before->PlayingIn(Lane) == Clip && Playing.IsFadingIn(Step.Before->At())));
	}

	template <typename PartType> auto TRigLanes<PartType>::ClipsOn(const int32 Id, const int32 Lane, const FStep& Step) const -> FClipsOn
	{
		const FLane& Of = Lanes[Lane];
		const int32 Playing = Step.Now.PlayingIn(Lane);
		const int32 Played = Step.Before ? Step.Before->PlayingIn(Lane) : INDEX_NONE;
		FClipsOn Clips;

		if (Playing != INDEX_NONE && Of.Find(Playing, Id))
		{
			Clips.Now = {.Lane = Lane, .Clip = Playing};
		}

		if (Playing != INDEX_NONE && FadesIn(Lane, Playing, Step) && Of.Find(Playing - 1, Id))
		{
			Clips.Before = {.Lane = Lane, .Clip = Playing - 1};
		}
		else if (Played != INDEX_NONE && Of.Find(Played, Id))
		{
			Clips.Before = {.Lane = Lane, .Clip = Played};
		}

		return Clips;
	}

	template <typename PartType> auto TRigLanes<PartType>::ShownWith(const FAltered& Altered, const int32 Id, FMoment& Moment, FMoments& Moments) const -> FState
	{
		FState State = Moments.UnderAll(Id);

		for (const int32 Lane : LanesOf[Id])
		{
			if (Altered.Spared.Contains(Lane))
			{
				continue;
			}

			if (Altered.Alone && Altered.Alone->Lane == Lane)
			{
				Moment.LayClip(Lane, Altered.Alone->Clip, *Lanes[Lane].Find(Altered.Alone->Clip, Id), State);
				continue;
			}

			LayLane(EAsked::Everything, Id, Lane, Altered.Until && Lane == Altered.Held ? *Altered.Until : Moment, Moments, State);
		}

		return State;
	}

	template <typename PartType> auto TRigLanes<PartType>::Below(const EAsked Asked, const int32 Id, const int32 Lane, FMoment& Moment, FMoments& Moments) const -> FState
	{
		FState State = Moments.UnderAll(Id);

		for (const int32 Lower : LanesOf[Id])
		{
			if (Lower >= Lane)
			{
				break;
			}

			LayLane(Asked, Id, Lower, Moment, Moments, State);
		}

		return State;
	}

	template <typename PartType> void TRigLanes<PartType>::LayLane(const EAsked Asked, const int32 Id, const int32 Lane, FMoment& Moment, FMoments& Moments, FState& State) const
	{
		const int32 Playing = Moment.PlayingIn(Lane);

		if (Playing == INDEX_NONE)
		{
			return;
		}

		const FStandingClip& Clip = Lanes[Lane].Times[Playing];
		const double Beat = Moment.At();
		const bool bFadesIn = Clip.IsFadingIn(Beat);
		const FHeld* const Held = Lanes[Lane].Find(Playing, Id);
		const FHeld* const HeldBefore = bFadesIn && Clip.bFadesFromBefore ? Lanes[Lane].Find(Playing - 1, Id) : nullptr;

		if (!Held && !HeldBefore)
		{
			return;
		}

		FState From = State;
		FState To = State;

		if (Held)
		{
			Moment.LayClip(Lane, Playing, *Held, To);
		}

		if (!bFadesIn)
		{
			const double Share = Clip.LeftByFadeOut(Beat);

			if (Share >= 1.0)
			{
				State = To;
			}
			else if (Asked == EAsked::LightAlone)
			{
				PartType::BlendLight(From, To, Share, State);
			}
			else if (IsFact(EFact::GoesToLight, Id, Lane, Playing, Moments))
			{
				State = PartType::Blended(From, To, Share);
			}
			else
			{
				State = To;
				PartType::BlendLight(From, To, Share, State);
			}

			return;
		}

		if (HeldBefore)
		{
			Moment.LayClip(Lane, Playing - 1, *HeldBefore, From);
		}

		const double Share = Clip.FadedIn(Beat);

		if (Asked == EAsked::LightAlone)
		{
			PartType::BlendLight(From, To, Share, State);
		}
		else if (HeldBefore && IsFact(EFact::IsLeftBehind, Id, Lane, Playing, Moments))
		{
			State = From;
			PartType::BlendLight(From, To, Share, State);
		}
		else if (IsFact(EFact::ComesFromLight, Id, Lane, Playing, Moments))
		{
			State = PartType::Blended(From, To, Share);
		}
		else
		{
			State = To;
			PartType::BlendLight(From, To, Share, State);
		}
	}

	template <typename PartType> bool TRigLanes<PartType>::IsFact(const EFact Fact, const int32 Id, const int32 Lane, const int32 Clip, FMoments& Moments) const
	{
		constexpr uint8 IsKnown = 1;
		constexpr uint8 IsSo = 2;
		std::atomic<uint8>& Remembered = Facts[Lanes[Lane].FirstFact + Clip * PartType::Count + Id];
		const int32 Shift = 2 * static_cast<int32>(Fact);
		const int32 Known = Remembered.load(std::memory_order_relaxed) >> Shift;

		if ((Known & IsKnown) != 0)
		{
			return (Known & IsSo) != 0;
		}

		const bool bIsSo = FindOut(Fact, Id, Lane, Clip, Moments);
		Remembered.fetch_or(static_cast<uint8>((IsKnown | (bIsSo ? IsSo : 0)) << Shift), std::memory_order_relaxed);

		return bIsSo;
	}

	template <typename PartType> bool TRigLanes<PartType>::FindOut(const EFact Fact, const int32 Id, const int32 Lane, const int32 Clip, FMoments& Moments) const
	{
		const FStandingClip& Standing = Lanes[Lane].Times[Clip];
		const FHeld* const Held = Lanes[Lane].Find(Clip, Id);
		const FHeld* const HeldBefore = Standing.bFadesFromBefore ? Lanes[Lane].Find(Clip - 1, Id) : nullptr;

		if (Fact == EFact::GoesToLight)
		{
			return PartType::HasLight(Below(EAsked::LightAlone, Id, Lane, Moments.At(Standing.EndBeat), Moments));
		}

		if (Fact == EFact::ComesFromLight)
		{
			FMoment& Start = Moments.At(Standing.Timing.StartBeat);
			FState From = Below(EAsked::LightAlone, Id, Lane, Start, Moments);

			if (HeldBefore)
			{
				Start.LayClip(Lane, Clip - 1, *HeldBefore, From);
			}

			return PartType::HasLight(From);
		}

		if (!HeldBefore || !PartType::IsLighting(*HeldBefore) || (Held && PartType::IsLighting(*Held)))
		{
			return false;
		}

		FMoment& FadedIn = Moments.At(Standing.Timing.StartBeat + Standing.Timing.FadeInBeats);
		FState To = Below(EAsked::LightAlone, Id, Lane, FadedIn, Moments);

		if (Held)
		{
			FadedIn.LayClip(Lane, Clip, *Held, To);
		}

		return !PartType::HasLight(To);
	}

	template <typename PartType> TOptional<double> TRigLanes<PartType>::MarkOf(const int32 Id, const double Beat) const
	{
		const TArray<FStretch>& Stretches = Lit[Id];
		const int32 Next = Algo::UpperBoundBy(Stretches, Beat, &FStretch::Start);
		const bool bIsLit = Next > 0 && Beat < Stretches[Next - 1].End;

		return !bIsLit && Stretches.IsValidIndex(Next) ? Stretches[Next].Start : TOptional<double>();
	}

	template class TRigLanes<FHeadPart>;
	template class TRigLanes<FLaserPart>;
	template class TRigLanes<FStrobePart>;
	template class TRigLanes<FPixelTubePart>;
	template class TRigLanes<FTrussPart>;
}
