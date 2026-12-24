#include "JetLights.h"

#include "Algo/Sort.h"

#include "FixtureOptics.h"
#include "FixturePersonality.h"
#include "PixelLines.h"
#include "RigLayout.h"
#include "StageHaze.h"
#include "StrobeField.h"
#include "VenueLayout.h"

namespace Perihelion::JetLights
{
	namespace
	{
		/**
		 * The hall's walls, floor and ceiling, square metres: the box its measures span.
		 */
		constexpr double HallSurface = 2.0 * (VenueLayout::BackWallWidth * VenueLayout::CeilingHeight + VenueLayout::BackWallWidth * VenueLayout::HallLength + VenueLayout::CeilingHeight * VenueLayout::HallLength);

		/**
		 * The share of a beam's light the haze and the first surface scatter back into the hall. An estimate: the haze
		 * takes in almost nothing, and the dark surfaces most of what is left of a beam.
		 */
		constexpr double ScatteredShare = 0.8;

		/**
		 * The nits that one lumen in the hall makes at any place in it once scattered: in a room whose surfaces take in
		 * most of what meets them the radiance is L = F / (pi S), of its flux F and its surface S.
		 */
		constexpr double HallNitsPerLumen = ScatteredShare / (UE_DOUBLE_PI * HallSurface);

		/**
		 * The light a head throws on the middle of a ball of fog, lux, or none where its beam misses the ball.
		 */
		double IlluminanceOn(const FVector& Middle, const double Radius, const FJetLight& Light)
		{
			const FVector Way = Middle - Light.Beam.Apex;
			const double Along = Way | Light.Beam.Axis;
			const double Off = (Way - Along * Light.Beam.Axis).Size();
			const bool bCrosses = Along > Light.Beam.Start && Off < Along * Light.Beam.TanHalfAngle + Radius;

			return bCrosses ? Light.Candelas.GetLuminance() / FMath::Max(Way.SizeSquared(), 1.0) : 0.0;
		}

		/**
		 * The light a head throws on a plume, lux: the greater of what its column and its head take, each as a ball
		 * round its middle.
		 */
		double IlluminanceOn(const PlumeBlock::FPlume& Plume, const FJetLight& Light)
		{
			double Strongest = 0.0;

			if (Plume.StemExtinction > 0.0)
			{
				const double Half = Plume.StemLength / 2.0;
				Strongest = IlluminanceOn(Plume.StemBase + FVector(0.0, Half, 0.0), Half, Light);
			}

			if (Plume.CapExtinction > 0.0)
			{
				const double Radius = FMath::Max(Plume.CapRadius, Plume.CapHalfHeight);
				Strongest = FMath::Max(Strongest, IlluminanceOn(Plume.CapCentre, Radius, Light));
			}

			return Strongest;
		}
	}

	TArray<FJetLight> LitHeads(const FShowFrame& Frame)
	{
		const TConstArrayView<FRigFixture> Fixtures = RigLayout::Fixtures();
		TArray<FJetLight> Lit;

		for (int32 Index = 0; Index < Fixtures.Num() && Index < Frame.Fixtures.Num(); ++Index)
		{
			const FFixtureState& State = Frame.Fixtures[Index];

			if (RigLights::Output(State) < RigLights::DarkOutput)
			{
				continue;
			}

			const FTrussState* const Carrier = RigLights::CarrierState(Frame, Fixtures[Index]);
			const RigLights::FHeadPose Pose = RigLights::PoseFor(Fixtures[Index], State, Carrier);
			const FixtureOptics::FHeadImage Image = FixtureOptics::ImageFor(State, Personalities::Profile);
			const RigLights::FHeadLight Light = RigLights::LightFor(State, Image, State.FocusDistance);

			if (Light.bIsLit && Light.Candelas > 0.0)
			{
				Lit.Add({
					.Beam = RigLights::BeamFor(Pose, Light, RigLights::Reach),
					.FlatShare = Light.FlatShare,
					.Candelas = Light.Color * static_cast<float>(Light.Candelas),
					.Passes = Image.bIsShaped ? RigLights::PassedShare(Image) : 1.0,
					.Head = Index,
				});
			}
		}

		return Lit;
	}

	TArray<FJetLight> LightsOn(const PlumeBlock::FPlume& Plume, const TConstArrayView<FJetLight> Lit)
	{
		TArray<TPair<double, int32>> Landing;

		for (int32 Index = 0; Index < Lit.Num(); ++Index)
		{
			if (const double Illuminance = IlluminanceOn(Plume, Lit[Index]); Illuminance > 0.0)
			{
				Landing.Emplace(Illuminance, Index);
			}
		}

		Algo::Sort(Landing, [](const TPair<double, int32>& First, const TPair<double, int32>& Second) {
			return First.Key != Second.Key ? First.Key > Second.Key : First.Value < Second.Value;
		});

		TArray<FJetLight> Chosen;

		for (int32 Index = 0; Index < Landing.Num() && Index < Capacity; ++Index)
		{
			FJetLight& Light = Chosen.Add_GetRef(Lit[Landing[Index].Value]);
			const double Crossed = FVector::Distance(Plume.CapCentre, Light.Beam.Apex) - Light.Beam.Start;
			Light.Candelas *= static_cast<float>(FMath::Exp(-StageHaze::BeamExtinction * Crossed));
		}

		return Chosen;
	}

	FLinearColor HallLight(const TConstArrayView<FJetLight> Lit)
	{
		FLinearColor Scattered(0.0f, 0.0f, 0.0f, 0.0f);

		for (const FJetLight& Light : Lit)
		{
			const double Field = UE_DOUBLE_PI * FMath::Square(Light.Beam.TanHalfAngle);
			Scattered += Light.Candelas * static_cast<float>(Light.Passes * Field * HallNitsPerLumen);
		}

		return Scattered;
	}

	FLinearColor RoofLight(const FShowFrame& Frame)
	{
		return (StrobeField::FluxOf(Frame.Strobes) + PixelLines::FluxOf(Frame)) * static_cast<float>(HallNitsPerLumen);
	}
}
