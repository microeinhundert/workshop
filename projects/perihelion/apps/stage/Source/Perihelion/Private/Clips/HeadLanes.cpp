#include "Clips/HeadLanes.h"

#include "Algo/BinarySearch.h"
#include "Containers/Map.h"
#include "Templates/UniquePtr.h"

#include "Score/MeasuredMusic.h"
#include "Stage/DeskMoment.h"

namespace Perihelion
{
	namespace
	{
		/**
		 * How far apart two beats of a Lane are that are not one, at least (**one-beat**).
		 */
		constexpr double BeatTolerance = 0.002;

		/**
		 * Whether a head has light (**light**).
		 */
		bool HasLight(const FFixtureState& Head)
		{
			return Head.Dimmer * Head.Shutter > 0.0;
		}

		/**
		 * Has the light of a head, and nothing else of it, on its way from one state to another.
		 */
		void BlendLight(const FFixtureState& From, const FFixtureState& To, const double Share, FFixtureState& Head)
		{
			Head.Dimmer = FMath::Lerp(From.Dimmer, To.Dimmer, Share);
			Head.Shutter = FMath::Lerp(From.Shutter, To.Shutter, Share);
		}

		/**
		 * A head on its way from one state to another (**fade**). What does not blend is as it goes to
		 * (**steps-in-a-fade**): the modes, the wheels and the speeds.
		 */
		FFixtureState Blended(const FFixtureState& From, const FFixtureState& To, const double Share)
		{
			// The bindings only count the model's fields, so one added or removed stops the build here until the blend
			// follows; the last three are what the head's mechanics and the desk report, which no Clip sets.
			[[maybe_unused]] const auto& [Pan, Tilt, MoveSpeed, Dimmer, Shutter, ShutterMode, StrobeRate, Cyan, Magenta, Yellow, Cto, ColorWheel, Zoom, FocusDistance, Iris, LightFrost, HeavyFrost, RotatingGobo, RotatingGoboAngle, RotatingGoboSpeed, StaticGobo,
				StaticGoboSpeed, AnimationWheel, AnimationWheelSpeed, Prism, PrismAngle, PrismSpeed, Framing, FramingRotation, AnimationWheelAngle, PrismInsertion, Flashed] = To;

			static constexpr double FFixtureState::* Blending[] = {
				&FFixtureState::Pan,
				&FFixtureState::Tilt,
				&FFixtureState::Cyan,
				&FFixtureState::Magenta,
				&FFixtureState::Yellow,
				&FFixtureState::Cto,
				&FFixtureState::Zoom,
				&FFixtureState::FocusDistance,
				&FFixtureState::Iris,
				&FFixtureState::LightFrost,
				&FFixtureState::HeavyFrost,
				&FFixtureState::RotatingGoboAngle,
				&FFixtureState::PrismAngle,
				&FFixtureState::FramingRotation,
			};

			FFixtureState Head = To;
			BlendLight(From, To, Share, Head);

			for (double FFixtureState::* const Field : Blending)
			{
				Head.*Field = FMath::Lerp(From.*Field, To.*Field, Share);
			}

			for (int32 Blade = 0; Blade < Head.Framing.Num(); ++Blade)
			{
				Head.Framing[Blade].Insertion = FMath::Lerp(From.Framing[Blade].Insertion, To.Framing[Blade].Insertion, Share);
				Head.Framing[Blade].Angle = FMath::Lerp(From.Framing[Blade].Angle, To.Framing[Blade].Angle, Share);
			}

			return Head;
		}

		/**
		 * The share of its light a Clip shows at a beat (**strike**, **energy**).
		 */
		double GainOf(const FHeadClip& Clip, const FMeasuredMusic& Music, const double Beat)
		{
			if (const FStrikeReaction* const Strike = Clip.Reaction.TryGet<FStrikeReaction>())
			{
				return Music.StrikeAt(Strike->Onset, Strike->RingBeats, Clip.StartBeat + Clip.LengthBeats, Beat);
			}

			if (const FEnergyReaction* const Energy = Clip.Reaction.TryGet<FEnergyReaction>())
			{
				return FMath::Lerp(Energy->QuietLevel, Energy->LoudLevel, Music.EnergyAt(Beat));
			}

			return 1.0;
		}

		/**
		 * What the phasers of a Clip stand by at a beat (**clip-clock**, **step**).
		 */
		FPhaserClock ClockOf(const FHeadClip& Clip, const FMeasuredMusic& Music, const double Beat)
		{
			const FStepReaction* const Step = Clip.Reaction.TryGet<FStepReaction>();

			return {
				.Beat = Beat - Clip.StartBeat + Clip.OffsetBeats,
				.Steps = Step ? Music.StepsAt(Step->Onset, Clip.StartBeat - Clip.OffsetBeats, Beat) : TOptional<int32>(),
			};
		}
	}

	/**
	 * What of a beat is the same for every head: which Clip plays in a Lane, and what its values are read at.
	 */
	class FHeadLanes::FMoment
	{
	public:
		/**
		 * The Lanes at a beat.
		 */
		FMoment(const FHeadLanes& InHeads, const double InBeat) : Heads(InHeads), Beat(InBeat)
		{
			Known.SetNum(Heads.Lanes.Num());
		}

		/**
		 * The beat.
		 */
		double At() const
		{
			return Beat;
		}

		/**
		 * The Clip that plays in a Lane, by its place there; none where none does (**clip-span**).
		 */
		int32 PlayingIn(const int32 Lane)
		{
			TOptional<int32>& Playing = Known[Lane].Playing;

			if (!Playing)
			{
				const TArray<FStanding>& Clips = Heads.Lanes[Lane];
				const int32 Started = Algo::UpperBoundBy(Clips, Beat, [](const FStanding& Each) {
					return Each.Clip.StartBeat;
				}) - 1;
				Playing = Clips.IsValidIndex(Started) && Beat < Clips[Started].EndBeat ? Started : INDEX_NONE;
			}

			return *Playing;
		}

		/**
		 * Lays what a Clip of a Lane sets on a head over a state of it.
		 */
		void LayClip(const int32 Lane, const int32 Clip, const FHeldHead& Held, FFixtureState& State)
		{
			// A Clip and the one before it are asked for in turns, so each of the two has a place of its own.
			FReading& Reading = Known[Lane].Readings[Clip % 2];

			if (Reading.Clip != Clip)
			{
				const FStanding& Standing = Heads.Lanes[Lane][Clip];
				Reading.Clip = Clip;
				Reading.Clock = ClockOf(Standing.Clip, *Heads.Music, Beat);
				Reading.Gain = GainOf(Standing.Clip, *Heads.Music, Beat);
				// An act has whole beats, so the last whole one before
				// its end lies in the act that plays just before that.
				Reading.Palette = &Heads.PaletteAt(Beat < Standing.EndBeat ? Beat : FMath::CeilToDouble(Standing.EndBeat) - 1.0);
			}

			Held.LayOver({.Presets = Heads.Colors, .Palette = *Reading.Palette, .Clock = Reading.Clock}, State);
			State.Dimmer *= Held.HoldsDimmer() ? Reading.Gain : 1.0;
		}

	private:
		/**
		 * What the values of a Clip are read at.
		 */
		struct FReading
		{
			/**
			 * The Clip, by its place in its Lane; none before one was asked for.
			 */
			int32 Clip = INDEX_NONE;

			/**
			 * What its phasers stand by.
			 */
			FPhaserClock Clock;

			/**
			 * The share of its light it shows.
			 */
			double Gain = 1.0;

			/**
			 * The palette.
			 */
			const FShowPalette* Palette = nullptr;
		};

		/**
		 * What is known of a Lane.
		 */
		struct FLane
		{
			/**
			 * The Clip that plays.
			 */
			TOptional<int32> Playing;

			/**
			 * Two of its Clips.
			 */
			FReading Readings[2];
		};

		/**
		 * The Lanes.
		 */
		const FHeadLanes& Heads;

		/**
		 * The beat.
		 */
		double Beat = 0.0;

		/**
		 * What is known of each Lane.
		 */
		TArray<FLane> Known;
	};

	/**
	 * The beats asked at: that of the frame, and those at which a head's mark or a fact of a Clip stands.
	 */
	class FHeadLanes::FMoments
	{
	public:
		/**
		 * None yet of some Lanes.
		 */
		explicit FMoments(const FHeadLanes& InHeads) : Heads(InHeads)
		{
		}

		/**
		 * The Lanes at a beat.
		 */
		FMoment& At(const double Beat)
		{
			TUniquePtr<FMoment>& Moment = Known.FindOrAdd(Beat);

			if (!Moment)
			{
				Moment = MakeUnique<FMoment>(Heads, Beat);
			}

			return *Moment;
		}

	private:
		/**
		 * The Lanes.
		 */
		const FHeadLanes& Heads;

		/**
		 * The moments that were asked for, by their beats.
		 */
		TMap<double, TUniquePtr<FMoment>> Known;
	};

	FHeadLanes::FHeadLanes(TSharedRef<const FMeasuredMusic> InMusic, FColorPresets InColors, TArray<FPaletteChange> InPalettes, TArray<FHeadLane> InLanes) : Music(MoveTemp(InMusic)), Colors(MoveTemp(InColors)), Palettes(MoveTemp(InPalettes))
	{
		check(!Palettes.IsEmpty());
		int32 ClipCount = 0;

		for (FHeadLane& Clips : InLanes)
		{
			const int32 FirstClip = ClipCount;
			ClipCount += Clips.Num();
			Lanes.Add(Stood(MoveTemp(Clips), FirstClip));
			NoteHeadsOf(Lanes.Num() - 1);
		}

		for (TArray<FStretch>& Stretches : Lit)
		{
			Join(Stretches);
		}

		Facts = MakeUnique<std::atomic<uint8>[]>(ClipCount * FixtureCount);
	}

	TArray<FHeadLanes::FStanding> FHeadLanes::Stood(FHeadLane&& Clips, const int32 FirstClip)
	{
		TArray<FStanding> Standing;
		Standing.Reserve(Clips.Num());

		for (FHeadClip& Clip : Clips)
		{
			check(Clip.Heads);

			if (!Standing.IsEmpty() && Clip.StartBeat - Standing.Last().EndBeat < BeatTolerance)
			{
				Standing.Last().EndBeat = Clip.StartBeat;
			}

			const bool bFadesFromBefore = !Standing.IsEmpty() && Standing.Last().EndBeat == Clip.StartBeat && Standing.Last().Clip.FadeOutBeats == 0.0;
			const double EndBeat = Clip.StartBeat + Clip.LengthBeats;
			const int32 FirstFact = (FirstClip + Standing.Num()) * FixtureCount;
			Standing.Add({.Clip = MoveTemp(Clip), .EndBeat = EndBeat, .bFadesFromBefore = bFadesFromBefore, .FirstFact = FirstFact});
		}

		return Standing;
	}

	void FHeadLanes::NoteHeadsOf(const int32 Lane)
	{
		const TArray<FStanding>& Standing = Lanes[Lane];

		for (int32 Index = 0; Index < Standing.Num(); ++Index)
		{
			const FStanding& Each = Standing[Index];
			const FStanding* const Next = Standing.IsValidIndex(Index + 1) ? &Standing[Index + 1] : nullptr;
			const FStretch Lighting{.Start = Each.Clip.StartBeat, .End = Next && Next->bFadesFromBefore ? Next->Clip.StartBeat + Next->Clip.FadeInBeats : Each.EndBeat};

			for (const int32 Id : Each.Clip.Heads->Ids())
			{
				if (LanesOf[Id].IsEmpty() || LanesOf[Id].Last() != Lane)
				{
					LanesOf[Id].Add(Lane);
				}

				if (Each.Clip.Heads->Find(Id)->IsLighting())
				{
					Lit[Id].Add(Lighting);
				}
			}
		}
	}

	void FHeadLanes::Join(TArray<FStretch>& Stretches)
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

	TStaticArray<FFixtureState, FixtureCount> FHeadLanes::At(const double Beat) const
	{
		TStaticArray<FFixtureState, FixtureCount> Heads;
		FMoments Moments(*this);
		FMoment& Now = Moments.At(Beat);

		for (int32 Id = 0; Id < FixtureCount; ++Id)
		{
			Heads[Id] = Below(EAsked::Everything, Id, Lanes.Num(), Now, Moments);

			if (const TOptional<double> Mark = MarkOf(Id, Beat))
			{
				const FFixtureState Waiting = Below(EAsked::Everything, Id, Lanes.Num(), Moments.At(*Mark), Moments);
				Heads[Id].Pan = Waiting.Pan;
				Heads[Id].Tilt = Waiting.Tilt;
			}
		}

		return Heads;
	}

	FFixtureState FHeadLanes::Below(const EAsked Asked, const int32 Id, const int32 Lane, FMoment& Moment, FMoments& Moments) const
	{
		FFixtureState State;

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

	void FHeadLanes::LayLane(const EAsked Asked, const int32 Id, const int32 Lane, FMoment& Moment, FMoments& Moments, FFixtureState& State) const
	{
		const int32 Playing = Moment.PlayingIn(Lane);

		if (Playing == INDEX_NONE)
		{
			return;
		}

		const FStanding& Standing = Lanes[Lane][Playing];
		const FHeadClip& Clip = Standing.Clip;
		const double Beat = Moment.At();
		const bool bFadesIn = Beat < Clip.StartBeat + Clip.FadeInBeats;
		const FHeldHead* const Held = Clip.Heads->Find(Id);
		const FHeldHead* const HeldBefore = bFadesIn && Standing.bFadesFromBefore ? Lanes[Lane][Playing - 1].Clip.Heads->Find(Id) : nullptr;

		if (!Held && !HeldBefore)
		{
			return;
		}

		FFixtureState From = State;
		FFixtureState To = State;

		if (Held)
		{
			Moment.LayClip(Lane, Playing, *Held, To);
		}

		if (!bFadesIn)
		{
			const double Share = Clip.FadeOutBeats > 0.0 ? FMath::Min((Standing.EndBeat - Beat) / Clip.FadeOutBeats, 1.0) : 1.0;

			if (Share >= 1.0)
			{
				State = To;
			}
			else if (Asked == EAsked::LightAlone)
			{
				BlendLight(From, To, Share, State);
			}
			else if (IsFact(EFact::GoesToLight, Id, Lane, Playing, Moments))
			{
				State = Blended(From, To, Share);
			}
			else
			{
				State = To;
				BlendLight(From, To, Share, State);
			}

			return;
		}

		if (HeldBefore)
		{
			Moment.LayClip(Lane, Playing - 1, *HeldBefore, From);
		}

		const double Share = (Beat - Clip.StartBeat) / Clip.FadeInBeats;

		if (Asked == EAsked::LightAlone)
		{
			BlendLight(From, To, Share, State);
		}
		else if (HeldBefore && IsFact(EFact::IsLeftBehind, Id, Lane, Playing, Moments))
		{
			State = From;
			BlendLight(From, To, Share, State);
		}
		else if (IsFact(EFact::ComesFromLight, Id, Lane, Playing, Moments))
		{
			State = Blended(From, To, Share);
		}
		else
		{
			State = To;
			BlendLight(From, To, Share, State);
		}
	}

	bool FHeadLanes::IsFact(const EFact Fact, const int32 Id, const int32 Lane, const int32 Clip, FMoments& Moments) const
	{
		constexpr uint8 IsKnown = 1;
		constexpr uint8 IsSo = 2;
		std::atomic<uint8>& Remembered = Facts[Lanes[Lane][Clip].FirstFact + Id];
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

	bool FHeadLanes::FindOut(const EFact Fact, const int32 Id, const int32 Lane, const int32 Clip, FMoments& Moments) const
	{
		const FStanding& Standing = Lanes[Lane][Clip];
		const FHeldHead* const Held = Standing.Clip.Heads->Find(Id);
		const FHeldHead* const HeldBefore = Standing.bFadesFromBefore ? Lanes[Lane][Clip - 1].Clip.Heads->Find(Id) : nullptr;

		if (Fact == EFact::GoesToLight)
		{
			return HasLight(Below(EAsked::LightAlone, Id, Lane, Moments.At(Standing.EndBeat), Moments));
		}

		if (Fact == EFact::ComesFromLight)
		{
			FMoment& Start = Moments.At(Standing.Clip.StartBeat);
			FFixtureState From = Below(EAsked::LightAlone, Id, Lane, Start, Moments);

			if (HeldBefore)
			{
				Start.LayClip(Lane, Clip - 1, *HeldBefore, From);
			}

			return HasLight(From);
		}

		if (!HeldBefore || !HeldBefore->IsLighting() || (Held && Held->IsLighting()))
		{
			return false;
		}

		FMoment& FadedIn = Moments.At(Standing.Clip.StartBeat + Standing.Clip.FadeInBeats);
		FFixtureState To = Below(EAsked::LightAlone, Id, Lane, FadedIn, Moments);

		if (Held)
		{
			FadedIn.LayClip(Lane, Clip, *Held, To);
		}

		return !HasLight(To);
	}

	TOptional<double> FHeadLanes::MarkOf(const int32 Id, const double Beat) const
	{
		const TArray<FStretch>& Stretches = Lit[Id];
		const int32 Next = Algo::UpperBoundBy(Stretches, Beat, &FStretch::Start);
		const bool bIsLit = Next > 0 && Beat < Stretches[Next - 1].End;

		return !bIsLit && Stretches.IsValidIndex(Next) ? Stretches[Next].Start : TOptional<double>();
	}

	const FShowPalette& FHeadLanes::PaletteAt(const double Beat) const
	{
		return Palettes[FMath::Max(Algo::UpperBoundBy(Palettes, Beat, &FPaletteChange::Beat) - 1, 0)].Palette;
	}
}
