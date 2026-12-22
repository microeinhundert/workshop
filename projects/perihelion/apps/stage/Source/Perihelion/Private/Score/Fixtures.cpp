#include "Score.h"

#include "FixtureAim.h"
#include "FixtureColor.h"
#include "Score/BeamLook.h"
#include "Score/ScoreSteps.h"

namespace Perihelion::Score
{
	FVector PlanPositionOf(const FRigFixture& Fixture, const FTrussState* const Carrier)
	{
		if (Fixture.Carrier == ECarrier::Fixed || Carrier == nullptr)
		{
			return Fixture.PlanPosition;
		}

		return RigLayout::CarrierTransform(Fixture.Carrier, Fixture.CarrierIndex, *Carrier).TransformPosition(Fixture.Position);
	}

	FFixtureState FixtureAt(const FShowState& State, const FRigFixture& Fixture, const FTrussState* const Carrier)
	{
		checkf(Fixture.Carrier == ECarrier::Fixed || Carrier != nullptr, TEXT("A head on a rail or flown batten needs its carrier's state."));

		const double CarrierTilt = Carrier != nullptr ? Carrier->Tilt : 0.0;
		const FVector PlanPosition = PlanPositionOf(Fixture, Carrier);
		const FBeamLook Act = ActLook(State, Fixture, Carrier != nullptr ? Carrier->Travel : 0.0);
		FBeamLook Look = WithAnswerCue(Act, State, Fixture, PlanPosition);
		Look.Intensity *= HandOff(State, Fixture, PlanPosition);

		const FixtureAim::FPanTilt PanTilt = FixtureAim::PanTiltFor(Fixture.Mounting, CarrierTilt, Look.Focus, Look.PanHome);

		// The look's colour as the flags make it, its brightness the dimmer's; the circuit chases run on the dimmer, as on a real head.
		const double Brightness = FMath::Min(static_cast<double>(FMath::Max3(Look.Color.R, Look.Color.G, Look.Color.B)), 1.0);
		const FixtureColor::FFilters Flags = FixtureColor::FiltersFor(Look.Color, Personalities::Profile);

		FFixtureState Channels;
		Channels.Pan = PanTilt.Pan;
		Channels.Tilt = PanTilt.Tilt;
		Channels.Dimmer = FMath::Clamp(Look.Intensity / FullIntensity, 0.0, 1.0) * Brightness * CircuitChase(State.Clock.Beat, Fixture);
		Channels.Cyan = Flags.Cyan;
		Channels.Magenta = Flags.Magenta;
		Channels.Yellow = Flags.Yellow;
		Channels.Zoom = FMath::RadiansToDegrees(2.0 * FMath::Atan(FMath::Max(Look.Spread - LensRadius, 0.0) / Look.Throw));
		Channels.FocusDistance = Look.Throw;

		return Channels;
	}
}
