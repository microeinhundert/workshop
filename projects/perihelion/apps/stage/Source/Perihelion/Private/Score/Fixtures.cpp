#include "Score.h"

#include "FixtureAim.h"
#include "Score/BeamLook.h"

namespace Perihelion::Score
{
	FVector PlanPositionOf(const FRigFixture& Fixture, const FTrussState* const Carrier)
	{
		if (Fixture.Carrier == ECarrier::Fixed || Carrier == nullptr)
		{
			return Fixture.PlanPosition;
		}

		const FVector CarrierAtRest = Fixture.PlanPosition - Fixture.Position;
		const FVector Tilted = FQuat(FVector::ZAxisVector, FMath::DegreesToRadians(Carrier->Tilt)).RotateVector(Fixture.Position);

		return FVector(CarrierAtRest.X, Carrier->Height, CarrierAtRest.Z) + Tilted;
	}

	FFixtureState FixtureAt(const FShowState& State, const FRigFixture& Fixture, const FTrussState* const Carrier)
	{
		checkf(Fixture.Carrier == ECarrier::Fixed || Carrier != nullptr, TEXT("A head on a rail or flown batten needs its carrier's state."));

		const double CarrierTilt = Carrier != nullptr ? Carrier->Tilt : 0.0;
		const FVector PlanPosition = PlanPositionOf(Fixture, Carrier);
		const FBeamLook Act = ActLook(State, Fixture, Carrier != nullptr ? Carrier->Travel : 0.0);
		FBeamLook Look = WithAnswerCue(Act, State, Fixture, PlanPosition);
		Look.Intensity *= HandOff(State, Fixture, PlanPosition);

		const FixtureAim::FPanTilt PanTilt = FixtureAim::PanTiltFor(Fixture.Mounting, CarrierTilt, Look.Focus);

		FFixtureState Channels;
		Channels.Pan = PanTilt.Pan;
		Channels.Tilt = PanTilt.Tilt;
		Channels.Dimmer = FMath::Clamp(Look.Intensity / FullIntensity, 0.0, 1.0);
		Channels.Color = Look.Color;
		Channels.Zoom = FMath::RadiansToDegrees(2.0 * FMath::Atan(FMath::Max(Look.Spread - LensRadius, 0.0) / Look.Throw));
		Channels.Shutter = CircuitChase(State.Clock.Beat, Fixture);

		return Channels;
	}
}
