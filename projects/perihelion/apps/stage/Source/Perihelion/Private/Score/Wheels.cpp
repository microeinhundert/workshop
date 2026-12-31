#include "Score/Wheels.h"

#include "Score.h"
#include "Score/Envelope.h"
#include "Score/JetLight.h"
#include "Score/KeyLight.h"

namespace Perihelion::Score
{
	namespace
	{
		/**
		 * The rails' breakup, by its slot of the rotating gobo wheel (`Personalities::ProfileRotatingGobos`).
		 */
		constexpr int32 Tangle = 1;

		/**
		 * The rear truss's and the apron's breakup, by its slot.
		 */
		constexpr int32 Slashes = 2;

		/**
		 * The breakup of the front and the third flown bank, by its slot.
		 */
		constexpr int32 Leaves = 3;

		/**
		 * The breakup of the second and the rear flown bank, by its slot.
		 */
		constexpr int32 Shards = 5;

		/**
		 * How fast a breakup turns, degrees a second: half a minute for a turn,
		 * and whole turns over the score's 90 s, so it meets itself at the loop.
		 */
		constexpr double GoboTurn = 12.0;

		/**
		 * How fast the prism turns, degrees a second, whole turns over the score's 90 s too.
		 */
		constexpr double PrismTurn = 24.0;

		/**
		 * The zoom a breakup is shown at least at, degrees.
		 */
		constexpr double BreakupZoom = 12.0;

		/**
		 * How many times as far the dimmer opens behind a breakup.
		 */
		constexpr double BreakupGain = 2.0;

		/**
		 * How many times as far the dimmer opens behind the prism.
		 */
		constexpr double PrismGain = 2.5;

		/**
		 * The beat the flown banks and the rails take their breakups in at, under the cue before the breakdown.
		 */
		constexpr double BreakdownIn = 26.0;

		/**
		 * The beats the flown banks take them out at, front bank
		 * first: each as it goes dark in the build's first phrase.
		 */
		constexpr double BreakdownOut[FlownBankCount] = {70.0, 70.0, 65.5, 66.5};

		/**
		 * The beat the flown banks take their breakups in at again, under the cue before the finale.
		 */
		constexpr double FinaleIn = 122.0;

		/**
		 * The beat they take them out at, under the show's last cue.
		 */
		constexpr double FinaleOut = 186.0;

		/**
		 * The beat the rails take their breakup out at, under the blade.
		 */
		constexpr double RailsOut = 74.0;

		/**
		 * The beat the rear truss takes a breakup in at, under the breakdown's first cue.
		 */
		constexpr double TrussIn = 44.0;

		/**
		 * The beat the rear truss takes it out at, under the breakdown's last cue.
		 */
		constexpr double TrussOut = 60.0;

		/**
		 * The beat the rear truss takes the finale's breakup out at, before the blade.
		 */
		constexpr double TrussFinaleOut = 158.0;

		/**
		 * The beat the rear truss's prism goes in at, under the build's last cue, for the cross of the drop.
		 */
		constexpr double PrismIn = 90.0;

		/**
		 * The beat the prism goes out at and the finale's breakup in, under the drop's last cue.
		 */
		constexpr double PrismOut = 121.5;

		/**
		 * The beat the finale's picked-out apron heads take a breakup in at, under its first cue.
		 */
		constexpr double ApronIn = 138.0;

		/**
		 * The beat the apron heads take it out at, before the blade.
		 */
		constexpr double ApronOut = 160.0;

		/**
		 * A slow turn at a beat, degrees, one way on every second carrier or head, so no two neighbours turn together.
		 */
		double TurnOf(const double Beat, const double Speed, const int32 Neighbour)
		{
			const double Angle = Beat * 60.0 / Tempo * Speed;

			return Neighbour % 2 == 0 ? Angle : -Angle;
		}

		/**
		 * A head's place among those that turn against their neighbours: its carrier's among the rails or in its
		 * flown bank, whose heads turn together, and its own from the middle of a fixed row.
		 */
		int32 NeighbourOf(const FRigFixture& Fixture)
		{
			return Fixture.Carrier.Kind == ECarrierKind::Fixed ? FMath::RoundToInt32(FMath::Abs(Fixture.Cell)) : Fixture.Carrier.Index;
		}

		/**
		 * A breakup, turning.
		 */
		FWheels Breakup(const int32 Gobo, const double Beat, const FRigFixture& Fixture)
		{
			return FWheels{.Gobo = Gobo, .GoboAngle = TurnOf(Beat, GoboTurn, NeighbourOf(Fixture)), .Gain = BreakupGain, .LeastZoom = BreakupZoom};
		}

		/**
		 * How far the frost of the rails' centre washes is in at a beat, 0 to 1. It is out
		 * only for the iris, the last cue of acts 2 and 5 (beats 88 to 96 of each half of
		 * the show, its heads dark from beat 80), which closes the washes to a hard beam.
		 */
		double WashFrost(const double Beat)
		{
			const double HalfBeat = FMath::Fmod(Beat, 3.0 * BeatsPerAct);

			return 1.0 - Envelope::SoftFade(HalfBeat, 81.0, 83.0) * (1.0 - Envelope::SoftFade(HalfBeat, 94.5, 96.0));
		}

		/**
		 * What the flown banks hold: a breakup, but frost on the
		 * rear banks' centre pairs, which wash the floor under them.
		 */
		FWheels FlownWheels(const double Beat, const FRigFixture& Fixture, const int32 Bank)
		{
			const bool bIsIn = (Beat >= BreakdownIn && Beat < BreakdownOut[Bank]) || (Beat >= FinaleIn && Beat < FinaleOut);

			if (!bIsIn)
			{
				return FWheels();
			}

			const bool bIsCentrePair = Bank >= 2 && FMath::Abs(Fixture.Cell) < 1.0;

			return bIsCentrePair ? FWheels{.Frost = 1.0} : Breakup(Bank % 2 == 0 ? Leaves : Shards, Beat, Fixture);
		}

		/**
		 * What the rear truss holds: breakups in the breakdown and the finale,
		 * but not in the heads that light the jets, and the prism in the drop.
		 */
		FWheels RearTrussWheels(const double Beat, const FRigFixture& Fixture)
		{
			if (Beat >= PrismIn && Beat < PrismOut)
			{
				return FWheels{.Prism = EPrism::Circular, .PrismAngle = TurnOf(Beat, PrismTurn, NeighbourOf(Fixture)), .Gain = PrismGain};
			}

			const bool bIsBreakdown = Beat >= TrussIn && Beat < TrussOut;
			const bool bIsFinale = Beat >= PrismOut && Beat < TrussFinaleOut && !LightsAJet(Fixture);

			return bIsBreakdown || bIsFinale ? Breakup(Slashes, Beat, Fixture) : FWheels();
		}
	}

	FWheels WheelsAt(const double Beat, const FRigFixture& Fixture)
	{
		if (LightsThePerformer(Fixture))
		{
			return FWheels();
		}

		if (const TOptional<int32> Bank = RigLayout::FlownBank(Fixture.Group))
		{
			return FlownWheels(Beat, Fixture, *Bank);
		}

		switch (Fixture.Group)
		{
			case EFixtureGroup::Rails:
				if (Fixture.Cell == 0.0)
				{
					return FWheels{.Frost = WashFrost(Beat)};
				}

				return Beat >= BreakdownIn && Beat < RailsOut ? Breakup(Tangle, Beat, Fixture) : FWheels();

			case EFixtureGroup::RearTruss:
				return RearTrussWheels(Beat, Fixture);

			case EFixtureGroup::Apron:
				return Beat >= ApronIn && Beat < ApronOut ? Breakup(Slashes, Beat, Fixture) : FWheels();

			default:
				return FWheels();
		}
	}

	FWheels WheelsAt(const double Beat, const FRigFixture& Fixture, const TOptional<int32> WaitingGobo)
	{
		const FWheels Scored = WheelsAt(Beat, Fixture);

		if (!WaitingGobo || *WaitingGobo == Scored.Gobo)
		{
			return Scored;
		}

		FWheels Waiting = *WaitingGobo > 0 ? Breakup(*WaitingGobo, Beat, Fixture) : FWheels();
		Waiting.Frost = Scored.Frost;

		return Waiting;
	}
}
