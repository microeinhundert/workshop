#include "RigLights.h"

#include "FixtureAim.h"
#include "FixtureColor.h"
#include "FixturePersonality.h"
#include "LaserBeams.h"
#include "StageHaze.h"

namespace Perihelion::RigLights
{
	namespace
	{
		/** The solid angle of a cone of a full angle, steradians: 2π(1 - cos θ) for its half angle θ. */
		double SolidAngle(const double Zoom)
		{
			return 2.0 * UE_DOUBLE_PI * (1.0 - FMath::Cos(FMath::DegreesToRadians(Zoom / 2.0)));
		}
	}

	double Output(const FFixtureState& State)
	{
		return FMath::Clamp(State.Dimmer, 0.0, 1.0) * FMath::Clamp(State.Shutter, 0.0, 1.0);
	}

	double FullCandelas(const double Zoom)
	{
		const FFixturePersonality& Head = Personalities::Profile;

		// The flux each end of the zoom puts into its beam, as its published peak over its solid angle, and the share of the range left to the widest.
		const double Narrowest = Head.NarrowestCandelas * SolidAngle(Head.NarrowestZoom);
		const double Widest = Head.WidestCandelas * SolidAngle(Head.WidestZoom);
		const double Drawn = FMath::Clamp(Zoom, Head.NarrowestZoom, Head.WidestZoom);
		const double Remaining = (Head.WidestZoom - Drawn) / (Head.WidestZoom - Head.NarrowestZoom);

		return (Widest - (Widest - Narrowest) * FMath::Pow(Remaining, Head.ZoomEfficiencyExponent)) / SolidAngle(Drawn);
	}

	FHeadBeam BeamFor(const FHeadPose& Pose, const FHeadLight& Light)
	{
		checkf(Light.bIsLit, TEXT("A dark head throws no beam."));

		FHeadBeam Beam;
		Beam.Axis = Pose.Beam;
		Beam.TanHalfAngle = FMath::Tan(FMath::DegreesToRadians(Light.OuterConeDegrees));
		Beam.Start = Personalities::Profile.LensRadius() / Beam.TanHalfAngle;
		Beam.End = Beam.Start + LaserBeams::ReachInHall(Pose.Lens, Pose.Beam);
		Beam.Apex = Pose.Lens - Beam.Start * Pose.Beam;

		return Beam;
	}

	double PoolCandelas(const FHeadLight& Light, const FHeadBeam& Beam)
	{
		return Light.Candelas * FMath::Exp(-StageHaze::BeamExtinction * (Beam.End - Beam.Start));
	}

	FHeadLight LightFor(const FFixtureState& State)
	{
		const double Level = Output(State);
		FHeadLight Light;

		if (Level < DarkOutput)
		{
			return Light;
		}

		const double HalfAngle = FMath::Clamp(State.Zoom, Personalities::Profile.NarrowestZoom, Personalities::Profile.WidestZoom) / 2.0;

		Light.bIsLit = true;
		Light.Candelas = FullCandelas(State.Zoom) * Level;
		// The beam's colour is what its flags, correction and wheel let through of the source's white.
		Light.Color = FixtureColor::TransmissionOf({State.Cyan, State.Magenta, State.Yellow, State.Cto, State.ColorWheel}, Personalities::Profile);
		Light.OuterConeDegrees = HalfAngle;
		Light.InnerConeDegrees = HalfAngle * FlatShare;
		Light.LensLight = LensLight::Luminance(Light.Color, Light.Candelas, UE_DOUBLE_PI * FMath::Square(Personalities::Profile.LensRadius())).CopyWithNewOpacity(1.0f);
		Light.LensBeamCosine = FMath::Cos(FMath::DegreesToRadians(HalfAngle));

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
