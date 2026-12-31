#include "Stage/HeldScreens.h"

#include "Algo/AllOf.h"
#include "Algo/AnyOf.h"
#include "Algo/Transform.h"

#include "Score/Music.h"
#include "Stage/RigOrder.h"
#include "Stage/Selections.h"

namespace Perihelion
{
	namespace
	{
		/**
		 * How far before its command a moment still counts as the command's, beats: the desk
		 * samples the show in steps, and the one a command falls in may start before it.
		 */
		constexpr double CommandSlack = 0.25;

		/**
		 * What two beats that are the same differ by at most, once they are worked out in two ways.
		 */
		constexpr double SameBeat = 1e-6;

		/**
		 * The most uses on their way over one another on one panel: past it the oldest is there at once.
		 */
		constexpr int32 MostOnTheirWay = 4;

		/**
		 * The first place from a beat of the music on that a crossing may begin at, a beat.
		 */
		double StartFrom(const FMusic& Music, const double Beat, const EPerihelionScreenCrossingStart Start)
		{
			constexpr double BeatsPerBar = 4.0;

			switch (Start)
			{
				case EPerihelionScreenCrossingStart::Now:
					return Beat;
				case EPerihelionScreenCrossingStart::Beat:
					return FMath::CeilToDouble(Beat);
				case EPerihelionScreenCrossingStart::Bar:
					return FMath::CeilToDouble(Beat / BeatsPerBar) * BeatsPerBar;
				case EPerihelionScreenCrossingStart::Phrase:
					return Music.PhraseFrom(Beat);
			}

			checkNoEntry();

			return Beat;
		}

		/**
		 * How long after a beat of the music a crossing begins, beats: none where it may begin there, and at the
		 * latest until the music's end, which begins a beat, a bar and a phrase wherever it falls.
		 */
		double WaitFrom(const FMusic& Music, const double Beat, const EPerihelionScreenCrossingStart Start)
		{
			return FMath::Max(FMath::Min(StartFrom(Music, Beat - SameBeat, Start), Music.EndBeat()) - Beat, 0.0);
		}

		/**
		 * Whether a layer and its mask have the drawings they are to show.
		 */
		bool HasDrawings(const FScreenLayer& Layer)
		{
			return (Layer.Generator != EScreenGenerator::Drawing || Layer.Drawing.IsValid()) && Algo::AllOf(Layer.Mask, &HasDrawings);
		}
	}

	FHeldScreens::FHeldScreens(TSharedRef<const IScoreSource> InScore) : Source(MoveTemp(InScore))
	{
	}

	void FHeldScreens::PlayOver(TSharedRef<const IScoreSource> Score, const double Before, const double Now)
	{
		Settle(Before);

		for (FPicture& Picture : Pictures)
		{
			const bool bIsWaiting = Picture.GoneAt(Source->Music(), Before) < -SameBeat;
			Picture.CrossedBefore = Picture.CrossedAt(Source->Music(), Before);
			Picture.Wait = bIsWaiting ? WaitFrom(Score->Music(), Now, Picture.Asked.Crossing.Start) : 0.0;
			Picture.CountedFrom = Now;
		}

		Source = MoveTemp(Score);
	}

	void FHeldScreens::RunUpTo(const TOptional<double> Beat)
	{
		for (FPicture& Picture : Pictures)
		{
			Picture.RunUpTo = Beat;
		}
	}

	void FHeldScreens::LetGo()
	{
		Pictures.Reset();
	}

	double FHeldScreens::FPicture::SinceAt(const FMusic& Music, const double Beat) const
	{
		// The show begins again after its last beat, so a moment before the
		// command is one a whole show later, by when the use has come in.
		const double LoopBeats = Music.EndBeat();
		const double Since = FMath::Fmod(Beat - CountedFrom + LoopBeats, LoopBeats);

		return Since > LoopBeats - CommandSlack ? 0.0 : Since;
	}

	double FHeldScreens::FPicture::GoneAt(const FMusic& Music, const double Beat) const
	{
		const double Since = SinceAt(Music, Beat);
		// What a run-up passes comes before its end, so a beat that seems to come after that is one before the command.
		const bool bIsBefore = RunUpTo && Since > SinceAt(Music, *RunUpTo) + SameBeat;

		return (bIsBefore ? 0.0 : Since) - Wait;
	}

	void FHeldScreens::FPicture::CountOn(const FMusic& Music, const double Beat)
	{
		const double LoopBeats = Music.EndBeat();
		const double Gone = GoneAt(Music, Beat);
		const double Ending = Wait + (1.0 - CrossedBefore) * FMath::Max(Asked.Crossing.Beats, 0.0);

		// The quarter it is to end before leaves the show room for a long frame, which would else step over that.
		if (bHasComeIn || Ending < 0.75 * LoopBeats || Gone + Wait < LoopBeats / 4.0)
		{
			return;
		}

		CrossedBefore = CrossedAt(Music, Beat);
		Wait = FMath::Max(-Gone, 0.0);
		CountedFrom = Beat;
	}

	double FHeldScreens::FPicture::CrossedAt(const FMusic& Music, const double Beat) const
	{
		if (bHasComeIn)
		{
			return 1.0;
		}

		const double Gone = GoneAt(Music, Beat);

		if (Asked.Crossing.Kind == EPerihelionScreenCrossingKind::Cut || Asked.Crossing.Beats <= 0.0)
		{
			return Gone >= -SameBeat ? 1.0 : 0.0;
		}

		return FMath::Min(CrossedBefore + FMath::Max(Gone, 0.0) / Asked.Crossing.Beats, 1.0);
	}

	bool FHeldScreens::FPicture::Covers(const int32 Panel) const
	{
		return Algo::AnyOf(Panels, [Panel](const FScreenUsePanel& Own) {
			return Own.Panel == Panel;
		});
	}

	void FHeldScreens::Hold(const FPerihelionScreens& Command, const FScreenPresets& Presets, const double Beat)
	{
		for (const FPerihelionScreenUse& Use : Command.Uses)
		{
			Settle(Beat);
			Hold(Use, Presets, Beat);
		}

		Settle(Beat);
	}

	void FHeldScreens::Hold(const FPerihelionScreenUse& Use, const FScreenPresets& Presets, const double Beat)
	{
		// The rules take no name the desk does not hold.
		if (!Use.Preset.IsEmpty() && !ensure(Presets.IsStored(Use.Preset)))
		{
			return;
		}

		FPicture Picture{.Asked = Use, .Layers = LayersOf(Presets.StackOf(Use), Use), .CountedFrom = Beat, .Wait = WaitFrom(Source->Music(), Beat, Use.Crossing.Start)};

		for (const FSelectedPlace& Pick : Selections::Of(RigOrder::PanelsOf(Use.Surfaces), Use.Selection))
		{
			Picture.Panels.Add({.Panel = Pick.Id, .Place = Picture.LaidOn.Num(), .Behind = Pick.Place.DelayOver({0.0, Use.PhaseAcross})});
			Picture.LaidOn.Add(Pick.Id);
		}

		if (Picture.Panels.IsEmpty())
		{
			return;
		}

		const int32 Before = Pictures.FindLastByPredicate([First = Picture.LaidOn[0]](const FPicture& Other) {
			return Other.Covers(First);
		});

		if (Before != INDEX_NONE && !Use.bIsResynced && Pictures[Before].Asked.Preset.Equals(Use.Preset, ESearchCase::IgnoreCase))
		{
			for (FHeldScreenLayer& Layer : Picture.Layers)
			{
				Layer.CarryOnFrom(Pictures[Before].Layers, Beat);
			}
		}

		for (FPicture& Beneath : Pictures)
		{
			// One that has not begun gives way at once.
			if (Beneath.CrossedAt(Source->Music(), Beat) <= 0.0)
			{
				Beneath.Panels.RemoveAll([&Picture](const FScreenUsePanel& Own) {
					return Picture.Covers(Own.Panel);
				});
			}
		}

		Pictures.Add(MoveTemp(Picture));

		for (const int32 Panel : Pictures.Last().LaidOn)
		{
			int32 OnTheirWay = 0;

			for (int32 Place = Pictures.Num() - 1; Place >= 0; --Place)
			{
				if (Pictures[Place].Covers(Panel) && ++OnTheirWay == MostOnTheirWay)
				{
					Pictures[Place].bHasComeIn = true;
				}
			}
		}
	}

	void FHeldScreens::Follow(const FPerihelionScreenPreset& Stored, const double Beat)
	{
		for (FPicture& Picture : Pictures)
		{
			if (Stored == FStringView(Picture.Asked.Preset))
			{
				TArray<FHeldScreenLayer> Layers = LayersOf(Stored.Layers, Picture.Asked);

				for (FHeldScreenLayer& Layer : Layers)
				{
					Layer.CarryOnFrom(Picture.Layers, Beat);
				}

				Picture.Layers = MoveTemp(Layers);
			}
		}
	}

	void FHeldScreens::Harden(const FPerihelionScreenPreset& Removed)
	{
		for (FPicture& Picture : Pictures)
		{
			if (Removed == FStringView(Picture.Asked.Preset))
			{
				Picture.Asked.Preset.Reset();
				Picture.Asked.Layers = Removed.Layers;
			}
		}
	}

	void FHeldScreens::Harden(const FPerihelionColorPreset& Removed)
	{
		for (FPicture& Picture : Pictures)
		{
			for (FHeldScreenLayer& Layer : Picture.Layers)
			{
				Layer.Harden(Removed);
			}

			for (FPerihelionScreenLayer& Layer : Picture.Asked.Layers)
			{
				FScreenPresets::Harden(Layer, Removed);
			}

			for (FPerihelionScreenOverride& Override : Picture.Asked.Overrides)
			{
				FScreenPresets::Harden(Override, Removed);
			}
		}
	}

	void FHeldScreens::Settle(const double Beat)
	{
		TArray<FPicture> Settled;

		for (FShowing& Showing : ShowingAt(Beat))
		{
			FPicture& Picture = Settled.Add_GetRef(*Showing.Picture);
			Picture.Panels = MoveTemp(Showing.Panels);
			Picture.bHasComeIn = Showing.Crossed >= 1.0;
			Picture.CountOn(Source->Music(), Beat);
		}

		Pictures = MoveTemp(Settled);
	}

	bool FHeldScreens::IsHeld() const
	{
		return !Pictures.IsEmpty();
	}

	TArray<const FPerihelionScreenUse*> FHeldScreens::Uses() const
	{
		TArray<const FPerihelionScreenUse*> Uses;
		Algo::Transform(Pictures, Uses, [](const FPicture& Picture) {
			return &Picture.Asked;
		});

		return Uses;
	}

	TSet<int32> FHeldScreens::PanelsChangingFrom(const double Beat) const
	{
		TSet<int32> Panels;

		for (const FShowing& Showing : ShowingAt(Beat))
		{
			if (Showing.Crossed < 1.0 || Algo::AnyOf(Showing.Picture->Layers, &FHeldScreenLayer::IsRunning))
			{
				Algo::Transform(Showing.Panels, Panels, &FScreenUsePanel::Panel);
			}
		}

		return Panels;
	}

	TArray<FPerihelionScreenUseState> FHeldScreens::StatesAt(const double Beat) const
	{
		TArray<FPerihelionScreenUseState> States;

		for (const FShowing& Showing : ShowingAt(Beat))
		{
			FPerihelionScreenUseState& State = States.AddDefaulted_GetRef();
			State.Use = Showing.Picture->Asked;
			State.Crossed = Showing.Crossed;
		}

		return States;
	}

	TArray<FScreenUse> FHeldScreens::At(const FDeskMoment& Moment, const TArray<FLinearColor>& ScreenColors, const FScreenDrawings& Drawings) const
	{
		TArray<FScreenUse> Uses;

		for (FShowing& Showing : ShowingAt(Moment.Clock.Beat))
		{
			if (Showing.Crossed <= 0.0)
			{
				continue;
			}

			const FPicture& Picture = *Showing.Picture;
			FScreenUse& Use = Uses.Add_GetRef({
				.Panels = MoveTemp(Showing.Panels),
				.LaidOn = Picture.LaidOn,
				.Frame = static_cast<EScreenFrame>(Picture.Asked.Frame),
				.Fit = static_cast<EScreenFit>(Picture.Asked.Fit),
				.bIsBackFlipped = Picture.Asked.bIsBackFlipped,
				.Crossing = static_cast<EScreenCrossing>(Picture.Asked.Crossing.Kind),
				.Crossed = Showing.Crossed,
			});

			for (const FHeldScreenLayer& Layer : Picture.Layers)
			{
				FScreenLayer Shown = Layer.At(Moment, ScreenColors, Drawings);

				// The rules take no layer without a drawing the desk holds, and the desk keeps one while it is named.
				if (ensure(HasDrawings(Shown)))
				{
					Use.Layers.Add(MoveTemp(Shown));
				}
			}
		}

		return Uses;
	}

	TArray<FHeldScreens::FShowing> FHeldScreens::ShowingAt(const double Beat) const
	{
		TArray<FShowing> Showings;
		TSet<int32> Covered;

		for (int32 Place = Pictures.Num() - 1; Place >= 0; --Place)
		{
			FShowing Showing{.Picture = &Pictures[Place], .Panels = Pictures[Place].Panels, .Crossed = Pictures[Place].CrossedAt(Source->Music(), Beat)};
			Showing.Panels.RemoveAll([&Covered](const FScreenUsePanel& Own) {
				return Covered.Contains(Own.Panel);
			});

			if (Showing.Panels.IsEmpty())
			{
				continue;
			}

			if (Showing.Crossed >= 1.0)
			{
				for (const FScreenUsePanel& Own : Showing.Panels)
				{
					Covered.Add(Own.Panel);
				}
			}

			Showings.Insert(MoveTemp(Showing), 0);
		}

		return Showings;
	}

	TArray<FHeldScreenLayer> FHeldScreens::LayersOf(const TConstArrayView<FPerihelionScreenLayer> Stack, const FPerihelionScreenUse& Use)
	{
		TArray<FHeldScreenLayer> Layers;

		for (const FPerihelionScreenLayer& Layer : Stack)
		{
			Layers.Emplace(Layer, Use.Overrides);
		}

		return Layers;
	}
}
