#include "Score.h"

#include "Score/BeamLook.h"
#include "Score/Envelope.h"

namespace Perihelion::Score
{
	namespace
	{
		/**
		 * The circuits of a row, interleaved head by head.
		 */
		constexpr int32 CircuitCount = 4;

		/**
		 * The beats of each circuit's step.
		 */
		constexpr double CircuitStepBeats = BeatsPerPhrase;

		/**
		 * The part of a step its crossfade to the next circuit starts at, 0 to 1: it takes the rest of the step.
		 */
		constexpr double CircuitFadeStart = 0.5;

		/**
		 * The part of a step each row runs behind the one before it, so no two rows hand on together.
		 */
		constexpr double RowDelay = 0.625;
	}

	double CircuitShare(const double Beat, const FRigFixture& Fixture)
	{
		const TOptional<int32> Bank = RigLayout::FlownBank(Fixture.Group);
		// A flown batten's eight heads count from its outer end; a stage row's from its centre out.
		const int32 Circuit = Bank.IsSet() ? FMath::RoundToInt32(3.5 + Fixture.Cell * FMath::Sign(Fixture.PlanPosition.X)) : FMath::RoundToInt32(FMath::Abs(Fixture.Cell));
		const double Steps = Beat / CircuitStepBeats + (Bank.IsSet() ? *Bank : static_cast<int32>(Fixture.Group)) * RowDelay;
		const double Step = FMath::Floor(Steps);
		const double Fade = Envelope::SoftFade(Steps - Step, CircuitFadeStart, 1.0);

		switch ((Circuit + static_cast<int32>(Step)) % CircuitCount)
		{
			case 0:
				return 1.0;

			case 1:
				return 1.0 - Fade;

			case 3:
				return Fade;

			default:
				return 0.0;
		}
	}
}
