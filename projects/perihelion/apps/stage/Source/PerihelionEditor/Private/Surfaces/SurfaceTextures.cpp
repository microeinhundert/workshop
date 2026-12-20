#include "Surfaces/SurfaceTextures.h"

#include "Surfaces/PeriodicNoise.h"

namespace Perihelion::SurfaceTextures
{
	namespace
	{
		/** A soft step from 0 below `Edge0` to 1 above `Edge1`. */
		float Step(const double Edge0, const double Edge1, const double Value)
		{
			return static_cast<float>(FMath::SmoothStep(Edge0, Edge1, Value));
		}

		/** The distance in millimetres from a point of a tile to the tile's nearest edge. */
		double EdgeDistance(const FVector2D Point, const FVector2D TileMillimetres)
		{
			const double Across = FMath::Min(Point.X, 1.0 - Point.X) * TileMillimetres.X;
			const double Down = FMath::Min(Point.Y, 1.0 - Point.Y) * TileMillimetres.Y;

			return FMath::Min(Across, Down);
		}

		/** The depth profile of a joint's groove, 1 at its centre line and 0 from `HalfWidth` millimetres on. */
		double Groove(const double EdgeMillimetres, const double HalfWidth)
		{
			return 1.0 - FMath::SmoothStep(HalfWidth * 0.5, HalfWidth, EdgeMillimetres);
		}

		/** The turbulence the screens' content moves with. */
		FTexturePattern TurbulencePattern()
		{
			return {.Name = Turbulence, .Width = 512, .Height = 512, .Value = [](const FVector2D Point) {
				return FLinearColor(PeriodicNoise::Fractal(Point, {4, 4}, 5, 11), PeriodicNoise::Fractal(Point, {4, 4}, 5, 23), PeriodicNoise::Fractal(Point, {4, 4}, 5, 37), PeriodicNoise::Fractal(Point, {4, 4}, 5, 41));
			}};
		}

		/** The grain every surface is varied with. */
		FTexturePattern GrainPattern()
		{
			return {.Name = Grain, .Width = 512, .Height = 512, .Value = [](const FVector2D Point) {
				return FLinearColor(PeriodicNoise::Fractal(Point, {48, 48}, 3, 101), PeriodicNoise::Fractal(Point, {3, 3}, 4, 113), PeriodicNoise::Fractal(Point, {192, 192}, 2, 127), 1.0f);
			}};
		}

		/** The fine streaks of brushed metal, running across the tile. */
		FTexturePattern BrushedReliefPattern()
		{
			return {.Name = BrushedRelief, .Width = 512, .Height = 512, .Content = ETextureContent::Relief, .TileMillimetres = FVector2D(BrushedMetres * 1000.0), .Value = [](const FVector2D Point) {
				return FLinearColor(0.006f * PeriodicNoise::Fractal(Point, {2, 384}, 3, 131), 0.0f, 0.0f);
			}};
		}

		/** The bolt heads of a deck panel: one by each corner and one by the middle of each long edge, 12 mm across. */
		float DeckBolt(const FVector2D Point)
		{
			const FVector2D Millimetres = Point * DeckPanelMetres * 1000.0;
			const double Inset = 50.0;
			double Nearest = TNumericLimits<double>::Max();

			for (const double Across : {Inset, DeckPanelMetres.X * 500.0, DeckPanelMetres.X * 1000.0 - Inset})
			{
				for (const double Deep : {Inset, DeckPanelMetres.Y * 1000.0 - Inset})
				{
					Nearest = FMath::Min(Nearest, FVector2D::Distance(Millimetres, FVector2D(Across, Deep)));
				}
			}

			return 1.0f - Step(10.0, 12.0, Nearest);
		}

		/** A deck panel's joints, bolts and wear. */
		FTexturePattern DeckPanelPattern()
		{
			return {.Name = DeckPanel, .Width = 1024, .Height = 512, .Value = [](const FVector2D Point) {
				const double Edge = EdgeDistance(Point, DeckPanelMetres * 1000.0);
				const float Wear = Step(0.5, 0.78, PeriodicNoise::Fractal(Point, {6, 3}, 5, 151));

				return FLinearColor(static_cast<float>(Groove(Edge, 3.0)), DeckBolt(Point), Wear, 1.0f);
			}};
		}

		/** A deck panel's relief: 3 mm grooves at its joints and 2 mm domes at its bolts. */
		FTexturePattern DeckPanelReliefPattern()
		{
			return {.Name = DeckPanelRelief, .Width = 1024, .Height = 512, .Content = ETextureContent::Relief, .TileMillimetres = DeckPanelMetres * 1000.0, .Value = [](const FVector2D Point) {
				const double Edge = EdgeDistance(Point, DeckPanelMetres * 1000.0);
				const double Micro = 0.04 * PeriodicNoise::Fractal(Point, {96, 48}, 2, 157);

				return FLinearColor(static_cast<float>(-3.0 * Groove(Edge, 3.0) + 2.0 * DeckBolt(Point) + Micro), 0.0f, 0.0f);
			}};
		}

		/** A floor tile's joints and wear. */
		FTexturePattern FloorTilePattern()
		{
			return {.Name = FloorTile, .Width = 512, .Height = 512, .Value = [](const FVector2D Point) {
				const double Edge = EdgeDistance(Point, FVector2D(FloorTileMetres * 1000.0));

				return FLinearColor(static_cast<float>(Groove(Edge, 3.0)), 0.0f, Step(0.55, 0.8, PeriodicNoise::Fractal(Point, {4, 4}, 5, 163)), 1.0f);
			}};
		}

		/** A floor tile's relief: 2 mm grooves at its joints. */
		FTexturePattern FloorTileReliefPattern()
		{
			return {.Name = FloorTileRelief, .Width = 512, .Height = 512, .Content = ETextureContent::Relief, .TileMillimetres = FVector2D(FloorTileMetres * 1000.0), .Value = [](const FVector2D Point) {
				return FLinearColor(static_cast<float>(-2.0 * Groove(EdgeDistance(Point, FVector2D(FloorTileMetres * 1000.0)), 3.0)), 0.0f, 0.0f);
			}};
		}

		/** The gap between wall panels in millimetres from the panel's edge, and the frame's width inside it. */
		constexpr double WallGap = 6.0;
		constexpr double WallFrame = 40.0;

		/** The fabric-covered ribs inside a wall panel's frame. */
		constexpr int32 WallRibs = 20;

		/** A wall panel's gaps and frame. */
		FTexturePattern WallPanelPattern()
		{
			return {.Name = WallPanel, .Width = 512, .Height = 512, .Value = [](const FVector2D Point) {
				const double Edge = EdgeDistance(Point, FVector2D(WallPanelMetres * 1000.0));
				const float Gap = 1.0f - Step(WallGap - 1.5, WallGap, Edge);
				const float Frame = Step(WallGap - 1.5, WallGap, Edge) * (1.0f - Step(WallGap + WallFrame - 1.5, WallGap + WallFrame, Edge));

				return FLinearColor(Gap, Frame, 0.0f, 1.0f);
			}};
		}

		/** A wall panel's relief: rounded ribs 8 mm deep, running up the panel, inside a frame 12 mm proud. */
		FTexturePattern WallPanelReliefPattern()
		{
			return {.Name = WallPanelRelief, .Width = 512, .Height = 512, .Content = ETextureContent::Relief, .TileMillimetres = FVector2D(WallPanelMetres * 1000.0), .Value = [](const FVector2D Point) {
				const double Edge = EdgeDistance(Point, FVector2D(WallPanelMetres * 1000.0));
				const double Inner = WallGap + WallFrame;
				const double Across = (Point.X * WallPanelMetres * 1000.0 - Inner) / (WallPanelMetres * 1000.0 - 2.0 * Inner);
				const double Rib = FMath::Pow(0.5 + 0.5 * FMath::Cos(UE_DOUBLE_TWO_PI * Across * WallRibs), 0.6);
				const double Frame = FMath::SmoothStep(WallGap - 1.5, WallGap, Edge) * 12.0;
				const double Panel = FMath::SmoothStep(Inner - 2.0, Inner + 2.0, Edge);

				return FLinearColor(static_cast<float>(FMath::Lerp(Frame, 8.0 * Rib, Panel)), 0.0f, 0.0f);
			}};
		}

		/** Rubber's albedo and roughness grain. */
		FTexturePattern RubberPattern()
		{
			return {.Name = Rubber, .Width = 256, .Height = 256, .Value = [](const FVector2D Point) {
				return FLinearColor(PeriodicNoise::Fractal(Point, {8, 8}, 4, 171), PeriodicNoise::Fractal(Point, {16, 16}, 3, 173), 0.0f, 1.0f);
			}};
		}

		/** Rubber's pebbled relief, 0.15 mm deep. */
		FTexturePattern RubberReliefPattern()
		{
			return {.Name = RubberRelief, .Width = 256, .Height = 256, .Content = ETextureContent::Relief, .TileMillimetres = FVector2D(RubberMetres * 1000.0), .Value = [](const FVector2D Point) {
				return FLinearColor(0.15f * PeriodicNoise::Fractal(Point, {40, 40}, 2, 179), 0.0f, 0.0f);
			}};
		}

		/** The distance, in cells, from a point of a perforation tile to the nearest hole's centre: holes in rows, each row shifted half a cell. */
		double HoleDistance(const FVector2D Point)
		{
			const FVector2D Cells = Point * PerforationCells;
			double Nearest = TNumericLimits<double>::Max();

			for (int32 Row = -1; Row <= 2; ++Row)
			{
				const double Shift = (Row & 1) * 0.5;

				for (int32 Column = -1; Column <= 2; ++Column)
				{
					Nearest = FMath::Min(Nearest, FVector2D::Distance(Cells, FVector2D(Column + 0.5 + Shift, Row + 0.5)));
				}
			}

			return Nearest;
		}

		/** The radius of a hole of a perforated plate, in cells. */
		constexpr double HoleRadius = 0.34;

		/** A perforated plate: 1 on the plate, 0 in a hole. */
		FTexturePattern PerforationPattern()
		{
			return {.Name = Perforation, .Width = 128, .Height = 128, .Value = [](const FVector2D Point) {
				return FLinearColor(Step(HoleRadius - 0.02, HoleRadius + 0.02, HoleDistance(Point)), 0.0f, 0.0f, 1.0f);
			}};
		}

		/** A perforated plate's relief: each hole's edge bevelled 0.3 mm over a tenth of a cell, at 4 mm cells. */
		FTexturePattern PerforationReliefPattern()
		{
			return {.Name = PerforationRelief, .Width = 128, .Height = 128, .Content = ETextureContent::Relief, .TileMillimetres = FVector2D(PerforationCells * 4.0), .Value = [](const FVector2D Point) {
				return FLinearColor(static_cast<float>(-0.3 * (1.0 - FMath::SmoothStep(HoleRadius - 0.02, HoleRadius + 0.1, HoleDistance(Point)))), 0.0f, 0.0f);
			}};
		}

		/** The light of one diode at a point of its pitch: a round emitter 0.58 of the pitch across on a black face. */
		float DiodeLight(const FVector2D Point)
		{
			return 1.0f - Step(0.25, 0.33, FVector2D::Distance(Point, FVector2D(0.5)));
		}

		/** One diode. */
		FTexturePattern LedDiodePattern()
		{
			return {.Name = LedDiode, .Width = 64, .Height = 64, .Value = [](const FVector2D Point) {
				return FLinearColor(DiodeLight(Point), 0.0f, 0.0f, 1.0f);
			}};
		}

		/** One LED module: the diodes dim to 55% over the 3 mm along its seams. */
		FTexturePattern LedModulePattern()
		{
			return {.Name = LedModule, .Width = 256, .Height = 256, .Value = [](const FVector2D Point) {
				return FLinearColor(FMath::Lerp(0.55f, 1.0f, Step(0.0, 3.0, EdgeDistance(Point, FVector2D(LedModuleMetres * 1000.0)))), 0.0f, 0.0f, 1.0f);
			}};
		}

		/** The facets of a Fresnel lens across the tile, and the collar outside them. */
		constexpr double LensFacets = 9.0;
		constexpr double LensRadius = 0.44;

		/** A Fresnel lens: red the position within each facet, green the collar. */
		FTexturePattern LensPattern()
		{
			return {.Name = Lens, .Width = 512, .Height = 512, .Value = [](const FVector2D Point) {
				const double Radius = FVector2D::Distance(Point, FVector2D(0.5)) / LensRadius;

				return FLinearColor(static_cast<float>(FMath::Frac(Radius * LensFacets)), Step(0.97, 1.0, Radius), 0.0f, 1.0f);
			}};
		}

		/** A Fresnel lens's relief: sawtooth facets 0.5 mm high on a 60 mm lens. */
		FTexturePattern LensReliefPattern()
		{
			return {.Name = LensRelief, .Width = 512, .Height = 512, .Content = ETextureContent::Relief, .TileMillimetres = FVector2D(60.0), .Value = [](const FVector2D Point) {
				const double Radius = FVector2D::Distance(Point, FVector2D(0.5)) / LensRadius;
				const double Facet = Radius < 1.0 ? 0.5 * (1.0 - FMath::Frac(Radius * LensFacets)) : 0.0;

				return FLinearColor(static_cast<float>(Facet), 0.0f, 0.0f);
			}};
		}
	}

	double LedDiodeFill()
	{
		constexpr int32 Points = 256;
		double Sum = 0.0;

		for (int32 Y = 0; Y < Points; ++Y)
		{
			for (int32 X = 0; X < Points; ++X)
			{
				Sum += DiodeLight(FVector2D((X + 0.5) / Points, (Y + 0.5) / Points));
			}
		}

		return Sum / (Points * Points);
	}

	TArray<FTexturePattern> Patterns()
	{
		return {
			TurbulencePattern(),
			GrainPattern(),
			BrushedReliefPattern(),
			DeckPanelPattern(),
			DeckPanelReliefPattern(),
			FloorTilePattern(),
			FloorTileReliefPattern(),
			WallPanelPattern(),
			WallPanelReliefPattern(),
			RubberPattern(),
			RubberReliefPattern(),
			PerforationPattern(),
			PerforationReliefPattern(),
			LedDiodePattern(),
			LedModulePattern(),
			LensPattern(),
			LensReliefPattern(),
		};
	}
}
