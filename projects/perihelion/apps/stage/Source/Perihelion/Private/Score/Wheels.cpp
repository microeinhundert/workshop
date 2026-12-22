#include "Score/Wheels.h"

#include "Score.h"
#include "Score/Envelope.h"
#include "Score/JetLight.h"

namespace Perihelion::Score
{
	namespace
	{
		/**
		 * The breakups of the rotating gobo wheel the score uses, by their slots (`Personalities::ProfileRotatingGobos`).
		 */
		constexpr int32 Tangle = 1;
		constexpr int32 Slashes = 2;
		constexpr int32 Leaves = 3;
		constexpr int32 Shards = 5;

		/**
		 * How fast the breakups and the prism turn, degrees a second: a gobo takes half a minute for a turn. Each comes round whole over the score's 90 s, so it meets itself at the loop.
		 */
		constexpr double GoboTurn = 12.0;
		constexpr double PrismTurn = 24.0;

		/**
		 * The zoom a breakup is shown at least at, degrees.
		 */
		constexpr double BreakupZoom = 12.0;

		/**
		 * How much further the dimmer opens behind a breakup and behind the prism.
		 */
		constexpr double BreakupGain = 2.0;
		constexpr double PrismGain = 2.5;

		/**
		 * The beats the flown banks take their breakups in at, under the cues before the breakdown and before the finale, and out at: bank by bank as each goes dark in the build's first phrases,
		 * and under the show's last cue.
		 */
		constexpr double BreakdownIn = 26.0;
		constexpr double BreakdownOut[FlownBankCount] = {70.0, 74.0, 65.5, 66.5};
		constexpr double FinaleIn = 122.0;
		constexpr double FinaleOut = 186.0;

		/**
		 * The beats the rails hold their breakup between, from the cue before the breakdown to the blade.
		 */
		constexpr double RailsOut = 74.0;

		/**
		 * The beats the rear truss holds a breakup between in the breakdown, from its first cue to the build, and in the finale, from the drop's last cue to the blade.
		 */
		constexpr double TrussIn = 44.0;
		constexpr double TrussOut = 60.0;
		constexpr double TrussFinaleOut = 158.0;

		/**
		 * The beats its prism stands between: in under the build's last cue, for the cross of the drop, and out under the drop's own last cue.
		 */
		constexpr double PrismIn = 90.0;
		constexpr double PrismOut = 121.5;

		/**
		 * The beats the finale's picked-out apron heads hold a breakup between, from their first cue to the blade.
		 */
		constexpr double ApronIn = 138.0;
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
		 * A breakup, turning.
		 */
		FWheels Breakup(const int32 Gobo, const double Beat, const int32 Neighbour)
		{
			return FWheels{.Gobo = Gobo, .GoboAngle = TurnOf(Beat, GoboTurn, Neighbour), .Gain = BreakupGain, .LeastZoom = BreakupZoom};
		}

		/**
		 * How far the frost of the rails' centre washes is in at a beat: out only for the iris, which closes them to a hard beam, and back in while that goes over into the look.
		 */
		double WashFrost(const double Beat)
		{
			const double ActBeat = FMath::Fmod(Beat, 3.0 * BeatsPerAct);

			// The iris is the last cue of acts 2 and 5: beats 88 to 96 of each half of the show, its heads dark from beat 80.
			return 1.0 - Envelope::SoftFade(ActBeat, 81.0, 83.0) * (1.0 - Envelope::SoftFade(ActBeat, 94.5, 96.0));
		}

		/**
		 * What the flown banks hold: a breakup, but frost on the rear banks' centre pairs, which wash the floor under them.
		 */
		FWheels FlownWheels(const double Beat, const FRigFixture& Fixture, const int32 Bank)
		{
			const bool bIsIn = (Beat >= BreakdownIn && Beat < BreakdownOut[Bank]) || (Beat >= FinaleIn && Beat < FinaleOut);

			if (!bIsIn)
			{
				return FWheels();
			}

			const bool bIsCentrePair = Bank >= 2 && FMath::Abs(Fixture.Cell) < 1.0;

			return bIsCentrePair ? FWheels{.Frost = 1.0} : Breakup(Bank % 2 == 0 ? Leaves : Shards, Beat, Fixture.CarrierIndex);
		}

		/**
		 * What the rear truss holds: breakups in the breakdown and the finale, but not in the heads that light the jets, and the prism in the drop.
		 */
		FWheels RearTrussWheels(const double Beat, const FRigFixture& Fixture)
		{
			const int32 Neighbour = FMath::RoundToInt32(FMath::Abs(Fixture.Cell));

			if (Beat >= PrismIn && Beat < PrismOut)
			{
				return FWheels{.Prism = EPrism::Circular, .PrismAngle = TurnOf(Beat, PrismTurn, Neighbour), .Gain = PrismGain};
			}

			const bool bIsBreakdown = Beat >= TrussIn && Beat < TrussOut;
			const bool bIsFinale = Beat >= PrismOut && Beat < TrussFinaleOut && !LightsAJet(Fixture);

			return bIsBreakdown || bIsFinale ? Breakup(Slashes, Beat, Neighbour) : FWheels();
		}
	}

	FWheels WheelsAt(const double Beat, const FRigFixture& Fixture)
	{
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

				return Beat >= BreakdownIn && Beat < RailsOut ? Breakup(Tangle, Beat, Fixture.CarrierIndex) : FWheels();

			case EFixtureGroup::RearTruss:
				return RearTrussWheels(Beat, Fixture);

			case EFixtureGroup::Apron:
				return Beat >= ApronIn && Beat < ApronOut ? Breakup(Slashes, Beat, FMath::RoundToInt32(FMath::Abs(Fixture.Cell))) : FWheels();

			default:
				return FWheels();
		}
	}
}
