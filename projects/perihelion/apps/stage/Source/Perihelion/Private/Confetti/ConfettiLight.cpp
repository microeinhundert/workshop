#include "Confetti/ConfettiLight.h"

#include "ConfettiFall.h"
#include "Light/FrameLight.h"
#include "LightReach.h"
#include "RigLayout.h"
#include "ScreenAtlas.h"
#include "ScreenLuminance.h"
#include "Smoke/SmokeFrame.h"
#include "StageHaze.h"
#include "StageSpace.h"
#include "VenueLayout.h"

namespace Perihelion::ConfettiLight
{
	namespace
	{
		/**
		 * How many regions a flown screen is parted in, side by side.
		 */
		constexpr int32 FlownRegions = 2;

		/**
		 * Adds a flown screen, held by its carrier.
		 */
		void AddFlown(TArray<FRegion>& Regions, const ScreenAtlas::FFace& Face, const FTransform& Carrier)
		{
			const VenueLayout::FPanel& Panel = Face.Panel;
			const double Wide = Panel.Width / FlownRegions;

			for (int32 Across = 0; Across < FlownRegions; ++Across)
			{
				const FVector Offset((Across + 0.5) * Wide - Panel.Width / 2.0, 0.0, 0.0);
				Regions.Add({.Place = FVector3f(Carrier.TransformPosition(Panel.Centre + Offset)),
					.Area = static_cast<float>(Wide * Panel.Height),
					.Normal = FVector3f(Carrier.TransformVectorNoScale(FVector::ZAxisVector)),
					.Wide = static_cast<float>(Wide),
					.OnAtlas = FVector2f(ScreenAtlas::CoordinatesAt(Face, FVector2D(Offset)))});
			}
		}

		/**
		 * The lit heads' beams, four of the numbers their shafts' instances hold to a row.
		 */
		TArray<FVector4f> BeamsOf(const UPerihelionFrameLight& Light)
		{
			constexpr int32 Rows = RigLights::BeamDataFloats / 4;
			TArray<FVector4f> Lit;
			Lit.Reserve(Light.Heads().Num() * Rows);

			for (int32 Head = 0; Head < Light.Heads().Num(); ++Head)
			{
				if (Light.Heads()[Head].Light.bIsLit)
				{
					FMemory::Memcpy(&Lit[Lit.AddUninitialized(Rows)], &Light.BeamData()[Head * RigLights::BeamDataFloats], Rows * sizeof(FVector4f));
				}
			}

			return Lit;
		}
	}

	TArray<FRegion> RegionsOf(const FShowFrame& Frame)
	{
		const TConstArrayView<SmokeAir::FSmokeRegion> Standing = SmokeAir::ScreenRegions();
		TArray<FRegion> Regions;
		Regions.Reserve(Standing.Num() + FlownRegions * MovingCarrierCount);

		for (const SmokeAir::FSmokeRegion& Region : Standing)
		{
			Regions.Add({.Place = Region.Place, .Area = Region.Wide * Region.High, .Normal = FVector3f(FVector::ZAxisVector), .Wide = Region.Wide, .OnAtlas = Region.OnAtlas});
		}

		for (const ScreenAtlas::FFace& Face : ScreenAtlas::Faces())
		{
			if (Face.Carrier.Kind != ECarrierKind::Fixed && !Face.bIsBack)
			{
				AddFlown(Regions, Face, RigLayout::CarrierTransform(Frame, Face.Carrier));
			}
		}

		return Regions;
	}

	TArray<FVector4f> FiresOf(const FShowFrame& Frame)
	{
		TArray<FVector4f> Rows;

		for (const SmokeAir::FSmokeLight& Fire : SmokeAir::FiresOf(Frame))
		{
			Rows.Add(FVector4f(Fire.Apex, 0.0f));
			Rows.Add(FVector4f(Fire.Candelas, 0.0f));
		}

		for (const SmokeAir::FSmokeLight& Flash : SmokeAir::FlashesOf(Frame, {}))
		{
			Rows.Add(FVector4f(Flash.Apex, 1.0f));
			Rows.Add(FVector4f(Flash.Candelas, 0.0f));
		}

		return Rows;
	}

	TArray<FVector4f> LasersOf(const TConstArrayView<LaserBeams::FBeamLine> Lines, const TConstArrayView<FLightRays> Rays)
	{
		TArray<FVector4f> Rows;
		Rows.Reserve(ConfettiLayout::ConfettiLaserRows * Lines.Num());

		for (int32 Index = 0; Index < Lines.Num(); ++Index)
		{
			const LaserBeams::FBeamLine& Line = Lines[Index];
			const FVector Aperture = StageSpace::Position(Line.Start);
			const FVector From = StageSpace::Position(Line.FromEnd) - Aperture;
			const FVector To = StageSpace::Position(Line.ToEnd) - Aperture;
			const FIntPoint& Run = Rays[Index].Texel;
			Rows.Add(FVector4f(FVector3f(Aperture), static_cast<float>(From.Size())));
			Rows.Add(FVector4f(FVector3f(From.GetSafeNormal()), static_cast<float>(To.Size())));
			Rows.Add(FVector4f(FVector3f(To.GetSafeNormal()), static_cast<float>(Run.Y * LightReachLayout::ReachWidth + Run.X)));
			Rows.Add(FVector4f(Line.Flux.R, Line.Flux.G, Line.Flux.B, 0.0f));
		}

		return Rows;
	}

	FLight LightOf(const FShowFrame& Frame, const UPerihelionFrameLight& Light)
	{
		return {.Beams = BeamsOf(Light),
			.BeamExtinction = static_cast<float>(StageHaze::BeamExtinction * StageHaze::Share()),
			.Lasers = LasersOf(Light.LaserLines(), Light.LaserRays()),
			.Regions = RegionsOf(Frame),
			.Fires = FiresOf(Frame),
			.HallNits = Light.HallNits(),
			.WhiteNits = ScreenLuminance::LedWall * static_cast<float>(Frame.Show.Screens.WallLevel)};
	}
}
