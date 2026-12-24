#include "SmokeMachines.h"

#include "StageSpace.h"

namespace Perihelion::SmokeMachines
{
	namespace
	{
		/**
		 * The vertical fogger of the stage's lip.
		 */
		constexpr FPersonality VerticalFogger = {
			.OutletDiameterMetres = 0.05,
			.ExitSpeed = 30.0,
			.ExcessKelvin = 40.0,
			.FluidGramsPerSecond = 2.5,
			.DryingSeconds = 15.0,
			.LongestBurstSeconds = 15.0,
			.RecoverySeconds = 60.0,
			.OutletHeightMetres = 0.31,
			.ElevationDegrees = 90.0,
		};

		/**
		 * The fan-driven generator: 1,680 cubic metres of air an hour through a mouth 25 cm across, which its 2.6 kW
		 * warm by 4.6 kelvin.
		 */
		constexpr FPersonality FanGenerator = {
			.OutletDiameterMetres = 0.25,
			.ExitSpeed = 9.5,
			.ExcessKelvin = 4.6,
			.FluidGramsPerSecond = 2.5,
			.DryingSeconds = 25.0,
			.LongestBurstSeconds = 30.0,
			.RecoverySeconds = 60.0,
			.OutletHeightMetres = 0.62,
			.OutletAheadMetres = 0.5,
			.ElevationDegrees = 12.0,
		};

		/**
		 * The plain touring machine of the wings.
		 */
		constexpr FPersonality FogMachine = {
			.OutletDiameterMetres = 0.05,
			.ExitSpeed = 30.0,
			.ExcessKelvin = 40.0,
			.FluidGramsPerSecond = 3.5,
			.DryingSeconds = 25.0,
			.LongestBurstSeconds = 30.0,
			.RecoverySeconds = 60.0,
			.OutletHeightMetres = 0.296,
			.OutletAheadMetres = 0.287,
			.ElevationDegrees = 12.0,
		};
	}

	const FPersonality& PersonalityOf(const EKind Kind)
	{
		switch (Kind)
		{
			case EKind::FanGenerator:
				return FanGenerator;
			case EKind::FogMachine:
				return FogMachine;
			case EKind::VerticalFogger:
				break;
		}

		return VerticalFogger;
	}

	FVector FMachine::Ahead() const
	{
		return StageSpace::PlanTurn(FVector::YAxisVector, YawDegrees).RotateVector(FVector::ZAxisVector);
	}

	FVector FMachine::Outlet() const
	{
		const FPersonality& Personality = PersonalityOf(Kind);
		return Foot + FVector(0.0, Personality.OutletHeightMetres, 0.0) + Personality.OutletAheadMetres * Ahead();
	}
}
