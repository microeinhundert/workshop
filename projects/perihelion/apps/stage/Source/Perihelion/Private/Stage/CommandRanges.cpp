#include "Stage/CommandRanges.h"

#include "Algo/MaxElement.h"

#include "Score.h"
#include "ShowFrame.h"

namespace Perihelion::CommandRanges
{
	namespace
	{
		/** The ranges, as the command headers document them. */
		constexpr double FastestRate = 8.0;
		constexpr double FastestTempo = 300.0;
		constexpr double LowestPitch = -75.0;
		constexpr double HighestPitch = 70.0;
		constexpr double ClosestZoom = 7.0;
		constexpr double LastBeat = Score::BeatsPerAct * ActCount;
		constexpr double LastBar = ActCount * Score::BeatsPerAct / Score::BeatsPerBar - 1;
		constexpr double LastPhrase = ActCount * Score::BeatsPerAct / Score::BeatsPerPhrase - 1;
		constexpr double CueBeats = Score::BeatsPerPhrase / 2.0;
		constexpr double WidestPan = 180.0;
		constexpr double WidestTilt = 180.0;
		constexpr double WidestZoom = 90.0;
		constexpr double HighestTruss = 30.0;
		constexpr double SteepestTruss = 45.0;
		constexpr double AllJets = (1 << JetCount) - 1;

		/** A field's declaration with a range. */
		FDeclared Ranged(const TCHAR* const Pattern, const double Lowest, const double Highest)
		{
			return {Pattern, FRange{Lowest, Highest}};
		}

		/** A field's declaration that takes any finite number. */
		FDeclared Wrapped(const TCHAR* const Pattern)
		{
			return {Pattern, {}};
		}

		/** The fields of an effect cue under a path. */
		void AddEffect(TArray<FDeclared>& Table, const FString& Path)
		{
			Table.Add({Path + TEXT(".StartSeconds"), FRange{0.0, Score::LoopSeconds}});
			Table.Add({Path + TEXT(".DurationSeconds"), FRange{0.0, Score::LoopSeconds}});
			Table.Add({Path + TEXT(".Elapsed"), FRange{0.0, Score::LoopSeconds}});
		}

		/** The fields of a truss entry under a path, with how many trusses its index counts. */
		void AddTruss(TArray<FDeclared>& Table, const FString& Path, const int32 Count)
		{
			Table.Add({Path + TEXT(".Index"), FRange{0.0, Count - 1.0}});
			Table.Add({Path + TEXT(".Parameters.Height"), FRange{0.0, HighestTruss}});
			Table.Add({Path + TEXT(".Parameters.Tilt"), FRange{-SteepestTruss, SteepestTruss}});
			Table.Add({Path + TEXT(".Parameters.Travel"), FRange{0.0, 1.0}});
		}

		TArray<FDeclared> Declare()
		{
			TArray<FDeclared> Table = {
				Wrapped(TEXT("SetTransport.Command.Seconds")),
				Ranged(TEXT("SetTransport.Command.Rate"), 0.0, FastestRate),

				Wrapped(TEXT("SetView.Command.Yaw")),
				Ranged(TEXT("SetView.Command.Pitch"), LowestPitch, HighestPitch),
				Ranged(TEXT("SetView.Command.Zoom"), 1.0, ClosestZoom),

				Ranged(TEXT("SetShow.Command.Clock.Seconds"), 0.0, Score::LoopSeconds),
				Ranged(TEXT("SetShow.Command.Clock.Tempo"), 0.0, FastestTempo),
				Ranged(TEXT("SetShow.Command.Clock.Beat"), 0.0, LastBeat),
				Ranged(TEXT("SetShow.Command.Clock.Pulse"), 0.0, 1.0),
				Ranged(TEXT("SetShow.Command.Clock.Bar"), 0.0, LastBar),
				Ranged(TEXT("SetShow.Command.Clock.Phrase"), 0.0, LastPhrase),
				Ranged(TEXT("SetShow.Command.Clock.PhraseBeat"), 0.0, Score::BeatsPerPhrase),
				Ranged(TEXT("SetShow.Command.Clock.Act"), 0.0, ActCount - 1.0),
				Ranged(TEXT("SetShow.Command.Cue.Cue.BackdropLevel"), 0.0, 1.0),
				Ranged(TEXT("SetShow.Command.Cue.Level"), 0.0, 1.0),
				Ranged(TEXT("SetShow.Command.Cue.Beat"), -CueBeats, CueBeats),
				Ranged(TEXT("SetShow.Command.Screens.MotifLevel"), 0.0, 1.0),
				Ranged(TEXT("SetShow.Command.Screens.BackdropLevel"), 0.0, 1.0),
				Ranged(TEXT("SetShow.Command.Screens.WallLevel"), 0.0, 1.0),
				Ranged(TEXT("SetShow.Command.Effects.FlameLevel"), 0.0, 1.0),
				Ranged(TEXT("SetShow.Command.Effects.JetMask"), 0.0, AllJets),

				Ranged(TEXT("SetFixtures.Command.Fixtures[].Id"), 0.0, FixtureCount - 1.0),
				Ranged(TEXT("SetFixtures.Command.Fixtures[].Index"), 0.0, *Algo::MaxElement(FixtureGroupSizes) - 1.0),
				Ranged(TEXT("SetFixtures.Command.Fixtures[].Parameters.Pan"), -WidestPan, WidestPan),
				Ranged(TEXT("SetFixtures.Command.Fixtures[].Parameters.Tilt"), 0.0, WidestTilt),
				Ranged(TEXT("SetFixtures.Command.Fixtures[].Parameters.Dimmer"), 0.0, 1.0),
				Ranged(TEXT("SetFixtures.Command.Fixtures[].Parameters.Zoom"), 0.0, WidestZoom),
				Ranged(TEXT("SetFixtures.Command.Fixtures[].Parameters.Shutter"), 0.0, 1.0),

				Ranged(TEXT("SetLasers.Command.Lasers[].Index"), 0.0, LaserProjectorCount - 1.0),
				Ranged(TEXT("SetLasers.Command.Lasers[].Gap"), 0.0, Backdrop::GapCount - 1.0),
				Wrapped(TEXT("SetLasers.Command.Lasers[].Parameters.Phase")),
				Ranged(TEXT("SetLasers.Command.Lasers[].Parameters.Level"), 0.0, 1.0),
				Ranged(TEXT("SetLasers.Command.Lasers[].Parameters.CueLevel"), 0.0, 1.0),
				Wrapped(TEXT("SetLasers.Command.Lasers[].Parameters.CuePhase")),
			};

			for (const TCHAR* const Effect : {TEXT("Flames"), TEXT("Sparks"), TEXT("Jets")})
			{
				AddEffect(Table, FString::Printf(TEXT("SetShow.Command.Effects.%s"), Effect));
			}

			AddTruss(Table, TEXT("SetTrusses.Command.Rails[]"), RailCount);
			AddTruss(Table, TEXT("SetTrusses.Command.Flown[]"), FlownBattenCount);

			return Table;
		}

		const TArray<FDeclared>& Table()
		{
			static const TArray<FDeclared> Declared = Declare();

			return Declared;
		}
	}

	const FDeclared* Find(const FStringView Pattern)
	{
		return Table().FindByPredicate([Pattern](const FDeclared& Declared) {
			return FStringView(Declared.Pattern).Equals(Pattern, ESearchCase::IgnoreCase);
		});
	}

	TConstArrayView<FDeclared> All()
	{
		return Table();
	}
}
