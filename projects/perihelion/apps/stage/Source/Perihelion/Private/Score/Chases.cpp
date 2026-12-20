#include "Score.h"

#include "Score/BeamLook.h"
#include "Score/Envelope.h"

namespace Perihelion::Score
{
	namespace
	{
		/** The circuits of a row, interleaved head by head. */
		constexpr int32 CircuitCount = 4;

		/** The beats of each circuit's step, and the part of a step its crossfade takes at the end. */
		constexpr double CircuitStepBeats = 2.0;
		constexpr double CircuitFadeStart = 0.69;

		/** Whether two neighbouring circuits are open together: through act 0 and acts 2 and 3; one alone in the others. */
		bool AreCircuitsPaired(const double Beat)
		{
			return Beat < 32.0 || (Beat >= 64.0 && Beat < 128.0);
		}
	}

	double HandOff(const FShowState& State, const FRigFixture& Fixture, const FVector& PlanPosition)
	{
		const FShowClock& Clock = State.Clock;
		const TOptional<int32> Bank = RigLayout::FlownBank(Fixture.Group);
		const double Row = Bank.IsSet() ? *Bank : static_cast<int32>(Fixture.Group) * 0.5;
		// A focus that runs diagonally across the rig every 16 beats, and a wave that runs from row to row every 32.
		const double Focus = Envelope::Crest(FMath::Abs(Fixture.PlanPosition.X) * 0.31 + PlanPosition.Z * 0.146 - Clock.Beat * UE_DOUBLE_TWO_PI / BeatsPerPhrase);
		const double Wave = Envelope::Crest(Row * UE_DOUBLE_HALF_PI - Clock.Beat * UE_DOUBLE_TWO_PI / BeatsPerAct + Fixture.Cell * 0.26);
		const double Accent = FMath::Pow(Focus, 3.0) * 0.92 + FMath::Pow(Wave, 6.0) * 0.52;

		return (0.085 + Accent + 0.17 * Clock.Pulse) * (1.0 - 0.47 * State.Effects.FlameLevel);
	}

	double CircuitChase(const double Beat, const FRigFixture& Fixture)
	{
		const TOptional<int32> Bank = RigLayout::FlownBank(Fixture.Group);
		const double X = Fixture.PlanPosition.X;
		// A flown batten's eight heads count from its outer end; a stage row's from its centre out. Each row runs a little behind the one before it, and each flown bay behind the one inside it.
		const int32 Circuit = Bank.IsSet() ? FMath::RoundToInt32(3.5 + Fixture.Cell * FMath::Sign(X)) : FMath::RoundToInt32(FMath::Abs(Fixture.Cell));
		const double RowOffset = (Bank.IsSet() ? *Bank : static_cast<int32>(Fixture.Group)) * 0.625;
		const double BayOffset = Bank.IsSet() ? FMath::Floor(FMath::Abs(X) / 10.0) * 0.5 : 0.0;
		const double Steps = Beat / CircuitStepBeats + RowOffset + BayOffset;
		const double Step = FMath::Floor(Steps);
		const double Fade = Envelope::SoftFade(Steps - Step, CircuitFadeStart, 1.0);
		const int32 Lane = (Circuit + static_cast<int32>(Step)) % CircuitCount;
		const bool bArePaired = AreCircuitsPaired(Beat);

		switch (Lane)
		{
			case 0:
				return bArePaired ? 1.0 : 1.0 - Fade;

			case 1:
				return bArePaired ? 1.0 - Fade : 0.0;

			case 3:
				return Fade;

			default:
				return 0.0;
		}
	}
}
