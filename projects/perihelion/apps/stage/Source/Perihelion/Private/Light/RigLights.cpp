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
		/**
		 * The solid angle of a cone of a full angle, steradians: 2π(1 - cos θ) for its half angle θ.
		 */
		double SolidAngle(const double Zoom)
		{
			return 2.0 * UE_DOUBLE_PI * (1.0 - FMath::Cos(FMath::DegreesToRadians(Zoom / 2.0)));
		}
	}

	double Output(const FFixtureState& State)
	{
		return FMath::Pow(FMath::Clamp(State.Dimmer, 0.0, 1.0), Personalities::Profile.DimmerExponent) * FMath::Clamp(State.Shutter, 0.0, 1.0);
	}

	double DimmerFor(const double Output)
	{
		return FMath::Pow(FMath::Clamp(Output, 0.0, 1.0), 1.0 / Personalities::Profile.DimmerExponent);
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

	double ThrowFor(const FHeadPose& Pose)
	{
		return LaserBeams::ReachInHall(Pose.Lens, Pose.Beam);
	}

	FHeadBeam BeamFor(const FHeadPose& Pose, const FHeadLight& Light, const double ThrowMetres)
	{
		checkf(Light.bIsLit, TEXT("A dark head throws no beam."));

		FHeadBeam Beam;
		Beam.Axis = Pose.Beam;
		Beam.TanHalfAngle = FMath::Tan(FMath::DegreesToRadians(Light.OuterConeDegrees));
		Beam.Start = Personalities::Profile.LensRadius() / Beam.TanHalfAngle;
		Beam.End = Beam.Start + ThrowMetres;
		Beam.Apex = Pose.Lens - Beam.Start * Pose.Beam;

		return Beam;
	}

	FHeadBeam BeamFor(const FHeadPose& Pose, const FHeadLight& Light)
	{
		return BeamFor(Pose, Light, ThrowFor(Pose));
	}

	double LastLanding(const FHeadBeam& Beam)
	{
		constexpr int32 Edges = 12;
		FVector Side;
		FVector Up;
		Beam.Axis.FindBestAxisVectors(Side, Up);
		double Last = Beam.End;

		for (int32 Edge = 0; Edge < Edges; ++Edge)
		{
			const double Turn = UE_DOUBLE_TWO_PI * Edge / Edges;
			const FVector Way = Beam.Axis + Beam.TanHalfAngle * (FMath::Cos(Turn) * Side + FMath::Sin(Turn) * Up);
			const double Landed = LaserBeams::ReachInHall(Beam.Apex + Beam.Start * Way, Way.GetSafeNormal());
			Last = FMath::Max(Last, Beam.Start + FMath::Min(Landed, Reach) / Way.Size());
		}

		return Last;
	}

	FLightRays RaysOf(const FHeadBeam& Beam, const FVector& ImageRight, const int32 Head)
	{
		using namespace LightReachLayout;

		constexpr int32 TilesPerRow = ReachWidth / HeadSamples;
		const FVector Right = Beam.TanHalfAngle * ImageRight;
		// The plan is the mirror image of the world the images are laid out in, so its up is crossed the other way
		// round.
		const FVector Up = Right ^ Beam.Axis;

		return {.Texel = FIntPoint(Head % TilesPerRow * HeadSamples, HeadRows + Head / TilesPerRow * HeadSamples),
			.Size = FIntPoint(HeadSamples, HeadSamples),
			.Start = Beam.Apex,
			.First = Beam.Axis - Right - Up,
			.Across = 2.0 * Right,
			.Up = 2.0 * Up,
			.Begins = Beam.Start};
	}

	double PoolCandelas(const FHeadLight& Light, const FHeadBeam& Beam)
	{
		return Light.Candelas * FMath::Exp(-StageHaze::BeamExtinction * StageHaze::Share() * (Beam.End - Beam.Start));
	}

	FHeadLight LightFor(const FFixtureState& State, const FixtureOptics::FHeadImage& Image, const double Strobe, const double ThrowMetres)
	{
		const FFixturePersonality& Head = Personalities::Profile;
		const double Level = Output(State);
		FHeadLight Light;

		if (Level < DarkOutput)
		{
			return Light;
		}

		const double TanHalfZoom = FMath::Tan(FMath::DegreesToRadians(FMath::Clamp(State.Zoom, Head.NarrowestZoom, Head.WidestZoom) / 2.0));
		double Inner = Image.FieldRadius;
		double Outer = Image.FieldRadius;
		double Peak = 1.0;

		if (!Image.bIsShaped)
		{
			// The disc, its edge spread by the lens's defocus at the throw: a pillbox of the defocus's radius, which lowers the peak once it is wider than the disc.
			const double Defocus = FMath::Tan(FMath::DegreesToRadians(FixtureOptics::DefocusDegrees(ThrowMetres, State.FocusDistance, Head))) / TanHalfZoom;
			Inner = FMath::Max(Image.DiscInner - Defocus, 0.0);
			Outer = Image.DiscOuter + Defocus;
			Peak = Image.DiscPeak * (Defocus > Image.IrisRadius ? FMath::Square(Image.IrisRadius / Defocus) : 1.0);
		}

		Light.bIsLit = true;
		Light.bIsShaped = Image.bIsShaped;
		Light.Candelas = FullCandelas(State.Zoom) * Level * Strobe * Peak;
		// The beam's colour is what its flags and correction let through of the source's white, and the colour wheel's filters in the gate, the brighter of each band where the wheel is split.
		Light.Color = FixtureColor::TransmissionOf({State.Cyan, State.Magenta, State.Yellow, State.Cto, 0.0}, Head) * Image.Envelope;
		Light.OuterConeDegrees = FMath::RadiansToDegrees(FMath::Atan(Outer * TanHalfZoom));
		Light.InnerConeDegrees = FMath::RadiansToDegrees(FMath::Atan(Inner * TanHalfZoom));
		Light.FlatShare = Inner / Outer;

		return Light;
	}

	FHeadLight LightFor(const FFixtureState& State)
	{
		return LightFor(State, FixtureOptics::ImageFor(State, Personalities::Profile), 1.0, State.FocusDistance);
	}

	FLensGlow GlowFor(const FFixtureState& State, const FixtureOptics::FHeadImage& Image, const FHeadLight& Light)
	{
		if (!Light.bIsLit)
		{
			return FLensGlow();
		}

		// A gobo passes about half of the gate's light, which is near enough for a glow whose own share is an estimate.
		constexpr double GoboShare = 0.5;
		const FFixturePersonality& Head = Personalities::Profile;
		const double HalfZoom = FMath::DegreesToRadians(FMath::Clamp(State.Zoom, Head.NarrowestZoom, Head.WidestZoom) / 2.0);
		const double Passed = FMath::Square(Image.IrisRadius) * (Image.RotatingGobo > 0 ? GoboShare : 1.0) * (Image.StaticGobo > 0 ? GoboShare : 1.0);
		const double Lumens = Light.Candelas * 2.0 * UE_DOUBLE_PI * (1.0 - FMath::Cos(HalfZoom)) * Passed;
		const double LensArea = UE_DOUBLE_PI * FMath::Square(Head.LensRadius());
		const FLinearColor Filters = FMath::Lerp(Image.NearColor, Image.FarColor, static_cast<float>(Image.ColorShare));

		return {.Scattered = Light.Color * Filters * static_cast<float>(LensScatter * Lumens / LensArea), .FieldSine = FMath::Sin(HalfZoom), .Frost = Image.FrostShare};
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
		Pose.Top = Pose.Head.RotateVector(-FVector::ZAxisVector);
		Pose.Lens = Pose.Pivot + LensDistance * Pose.Beam;

		return Pose;
	}
}
