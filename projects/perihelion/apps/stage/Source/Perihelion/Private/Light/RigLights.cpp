#include "RigLights.h"

#include "FixtureAim.h"

namespace Perihelion::RigLights
{
	double Output(const FFixtureState& State)
	{
		return FMath::Clamp(State.Dimmer, 0.0, 1.0) * FMath::Clamp(State.Shutter, 0.0, 1.0);
	}

	FHeadLight LightFor(const FFixtureState& State)
	{
		const double Level = Output(State);
		FHeadLight Light;

		if (Level < DarkOutput)
		{
			return Light;
		}

		// The flux fills the cone out to its outer edge: a cone of half angle θ spans 2π(1 - cos θ) steradians.
		const double HalfAngle = FMath::Max(State.Zoom, NarrowestZoom) / 2.0;
		const double SolidAngle = 2.0 * UE_DOUBLE_PI * (1.0 - FMath::Cos(FMath::DegreesToRadians(HalfAngle)));

		Light.bIsLit = true;
		Light.Candelas = FullFlux * Level / SolidAngle;
		Light.Color = State.Color;
		Light.OuterConeDegrees = HalfAngle;
		Light.InnerConeDegrees = HalfAngle * CoreShare;
		Light.LensLight = State.Color.CopyWithNewOpacity(1.0f) * FLinearColor(FVector3f(static_cast<float>(FullLensLuminance * Level)));

		return Light;
	}

	const FTrussState* CarrierState(const FShowFrame& Frame, const FRigFixture& Fixture)
	{
		switch (Fixture.Carrier)
		{
			case ECarrier::Rail:
				return &Frame.Rails[Fixture.CarrierIndex];

			case ECarrier::FlownBatten:
				return &Frame.Flown[Fixture.CarrierIndex];

			default:
				return nullptr;
		}
	}

	FHeadPose PoseFor(const FRigFixture& Fixture, const FFixtureState& State, const FTrussState* const Carrier)
	{
		const double CarrierTilt = Carrier ? Carrier->Tilt : 0.0;
		const FixtureAim::FPanTilt PanTilt{State.Pan, State.Tilt};

		FHeadPose Pose;
		Pose.Pivot = Carrier ? RigLayout::CarrierTransform(Fixture.Carrier, Fixture.CarrierIndex, *Carrier).TransformPosition(Fixture.Position) : Fixture.PlanPosition;
		Pose.Base = FixtureAim::BaseRotation(Fixture.Mounting, CarrierTilt);
		Pose.Yoke = FixtureAim::YokeRotation(Fixture.Mounting, CarrierTilt, State.Pan);
		Pose.Head = FixtureAim::HeadRotation(Fixture.Mounting, CarrierTilt, PanTilt);
		Pose.Beam = FixtureAim::Direction(Fixture.Mounting, CarrierTilt, PanTilt);
		Pose.Lens = Pose.Pivot + LensDistance * Pose.Beam;

		return Pose;
	}
}
