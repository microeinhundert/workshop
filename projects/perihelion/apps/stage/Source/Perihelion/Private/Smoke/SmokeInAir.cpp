#include "Smoke/SmokeInAir.h"

#include "HAL/IConsoleManager.h"

#include "EffectDevices.h"
#include "Stage/ShowAgain.h"

namespace Perihelion
{
	namespace
	{
		/**
		 * Whether the machines' smoke is shown: a switch to see and to measure the stage without it.
		 */
		int32 bIsSmokeShown = 1;

		/**
		 * The switch of `bIsSmokeShown`.
		 */
		FAutoConsoleVariableRef SmokeShownVariable(TEXT("Perihelion.Smoke.Show"), bIsSmokeShown, TEXT("1 shows the smoke machines' smoke and what it does to the light, 0 leaves it out."), ShowsAgain());

		/**
		 * Whether two machines have thrown the same.
		 */
		bool IsSame(const FSmokeMachineState& First, const FSmokeMachineState& Second)
		{
			return EffectDevices::IsSameShot(First.Shot, Second.Shot) && EffectDevices::IsSameShot(First.Earlier, Second.Earlier);
		}
	}

	TConstArrayView<SmokePlume::FPuff> FSmokeInAir::Of(const FShowFrame& Frame)
	{
		const TStaticArray<FSmokeMachineState, SmokeMachineCount>& Machines = Frame.Show.Effects.Devices.SmokeMachines;
		bool bIsShown = true;

		for (int32 Place = 0; Place < SmokeMachineCount; ++Place)
		{
			bIsShown &= IsSame(Machines[Place], Shown[Place]);
		}

		if (!bIsShown)
		{
			Shown = Machines;
			Puffs = SmokePlume::SmokeIn(Frame.Show.Effects.Devices);
		}

		return bIsSmokeShown != 0 ? TConstArrayView<SmokePlume::FPuff>(Puffs) : TConstArrayView<SmokePlume::FPuff>();
	}
}
