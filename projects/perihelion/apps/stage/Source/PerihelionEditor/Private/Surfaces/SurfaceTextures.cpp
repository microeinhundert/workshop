#include "Surfaces/SurfaceTextures.h"

#include "Math/RandomStream.h"

#include "Surfaces/ExitSign.h"
#include "Surfaces/PeriodicNoise.h"

namespace Perihelion::SurfaceTextures
{
	namespace
	{
		/**
		 * A soft step from 0 below `Edge0` to 1 above `Edge1`.
		 */
		float Step(const double Edge0, const double Edge1, const double Value)
		{
			return static_cast<float>(FMath::SmoothStep(Edge0, Edge1, Value));
		}

		/**
		 * The distance in millimetres from a point of a tile to the tile's nearest edge.
		 */
		double EdgeDistance(const FVector2D Point, const FVector2D TileMillimetres)
		{
			const double Across = FMath::Min(Point.X, 1.0 - Point.X) * TileMillimetres.X;
			const double Down = FMath::Min(Point.Y, 1.0 - Point.Y) * TileMillimetres.Y;

			return FMath::Min(Across, Down);
		}

		/**
		 * The depth profile of a joint's groove, 1 at its centre line and 0 from `HalfWidth` millimetres on.
		 */
		double Groove(const double EdgeMillimetres, const double HalfWidth)
		{
			return 1.0 - FMath::SmoothStep(HalfWidth * 0.5, HalfWidth, EdgeMillimetres);
		}

		/**
		 * The shortest offset from one point of a wrapping unit tile to another, across the tile's edges where that is
		 * shorter.
		 */
		FVector2D WrappedOffset(const FVector2D From, const FVector2D To)
		{
			const FVector2D Offset = From - To;

			return Offset - FVector2D(FMath::RoundToDouble(Offset.X), FMath::RoundToDouble(Offset.Y));
		}

		/**
		 * A line segment on a wrapping tile, in the tile's units.
		 */
		struct FSegment
		{
			/**
			 * Where it starts.
			 */
			FVector2D Start;

			/**
			 * The direction it runs in, of length 1.
			 */
			FVector2D Direction;

			/**
			 * How long it is.
			 */
			double Length;

			/**
			 * Half its width; it fades out from half as far off its line to twice as far.
			 */
			double HalfWidth;

			/**
			 * How strongly it shows, 0 to 1.
			 */
			float Strength;
		};

		/**
		 * The distance from a point to a segment, on the wrapping tile.
		 */
		double SegmentDistance(const FVector2D Point, const FSegment& Segment)
		{
			const FVector2D Offset = WrappedOffset(Point, Segment.Start);
			const double Along = FMath::Clamp(FVector2D::DotProduct(Offset, Segment.Direction), 0.0, Segment.Length);

			return FVector2D::Distance(Offset, Segment.Direction * Along);
		}

		/**
		 * Segments scattered over a tile: lengths and half-widths in the tile's units, directions within `Spread`
		 * radians of `Heading`.
		 */
		TArray<FSegment> Scatter(const int32 Seed, const int32 Count, const FVector2D Lengths, const FVector2D HalfWidths, const double Heading, const double Spread)
		{
			const FRandomStream Random(Seed);
			TArray<FSegment> Segments;

			for (int32 Index = 0; Index < Count; ++Index)
			{
				const double Angle = Heading + Random.FRandRange(-Spread, Spread);
				Segments.Add({
					.Start = FVector2D(Random.FRand(), Random.FRand()),
					.Direction = FVector2D(FMath::Cos(Angle), FMath::Sin(Angle)),
					.Length = Random.FRandRange(Lengths.X, Lengths.Y),
					.HalfWidth = Random.FRandRange(HalfWidths.X, HalfWidths.Y),
					.Strength = Random.FRandRange(0.3f, 1.0f),
				});
			}

			return Segments;
		}

		/**
		 * The strongest of the segments at a point, each soft over its width.
		 */
		float SegmentsAt(const FVector2D Point, const TConstArrayView<FSegment> Segments)
		{
			float Strongest = 0.0f;

			for (const FSegment& Segment : Segments)
			{
				const double Distance = SegmentDistance(Point, Segment);

				if (Distance < Segment.HalfWidth * 2.0)
				{
					Strongest = FMath::Max(Strongest, Segment.Strength * (1.0f - Step(Segment.HalfWidth * 0.5, Segment.HalfWidth * 2.0, Distance)));
				}
			}

			return Strongest;
		}

		/**
		 * The turbulence the screens' content moves with: four independent fields, kept apart and uncompressed so
		 * raising them to high powers in the content does not band.
		 */
		FTexturePattern TurbulencePattern()
		{
			return {.Name = Turbulence, .Width = 512, .Height = 512, .Content = ETextureContent::Fields, .Supersampling = 1, .Value = [](const FVector2D Point) {
				return FLinearColor(PeriodicNoise::Fractal(Point, {4, 4}, 5, 11), PeriodicNoise::Fractal(Point, {4, 4}, 5, 23), PeriodicNoise::Fractal(Point, {4, 4}, 5, 37), PeriodicNoise::Fractal(Point, {4, 4}, 5, 41));
			}};
		}

		/**
		 * The grain every surface varies by, over half a metre: a 1 cm albedo grain, a slow roughness variation, the
		 * speckle of dust, and fine scratches in every direction.
		 */
		FTexturePattern GrainPattern()
		{
			const TArray<FSegment> Scratches = Scatter(211, 90, FVector2D(0.01, 0.12), FVector2D(0.0003, 0.0008), 0.0, UE_DOUBLE_PI);

			return {.Name = Grain, .Width = 512, .Height = 512, .Content = ETextureContent::Masks, .Value = [Scratches](const FVector2D Point) {
				const float Speckle = Step(0.55, 0.85, PeriodicNoise::Fractal(Point, {160, 160}, 2, 127)) * PeriodicNoise::Fractal(Point, {6, 6}, 3, 131);

				return FLinearColor(PeriodicNoise::Fractal(Point, {48, 48}, 3, 101), PeriodicNoise::Fractal(Point, {3, 3}, 4, 113), Speckle, SegmentsAt(Point, Scratches));
			}};
		}

		/**
		 * The smudges hands leave on glossy plastic and glass over 30 cm: fingerprints in clusters of four, and broad
		 * wiped smears.
		 */
		FTexturePattern SmudgePattern()
		{
			const FRandomStream Random(223);
			TArray<TPair<FVector2D, FVector2D>> Prints;

			for (int32 Hand = 0; Hand < 5; ++Hand)
			{
				const FVector2D Palm(Random.FRand(), Random.FRand());
				const double Turn = Random.FRandRange(0.0, UE_DOUBLE_TWO_PI);

				for (int32 Finger = 0; Finger < 4; ++Finger)
				{
					const FVector2D Offset = FVector2D(0.06 * (Finger - 1.5), Random.FRandRange(-0.02, 0.02)).GetRotated(FMath::RadiansToDegrees(Turn));
					Prints.Add({Palm + Offset, FVector2D(FMath::Cos(Turn), FMath::Sin(Turn))});
				}
			}

			return {.Name = Smudge, .Width = 512, .Height = 512, .Content = ETextureContent::Masks, .Value = [Prints](const FVector2D Point) {
				float Print = 0.0f;

				// A print is an ellipse 15 by 20 mm of ridges 0.45 mm apart, which the texels average to the oily sheen
				// they leave.
				for (const TPair<FVector2D, FVector2D>& Placed : Prints)
				{
					const FVector2D Offset = WrappedOffset(Point, Placed.Key) * SmudgeMetres * 1000.0;
					const double Along = FVector2D::DotProduct(Offset, Placed.Value) / 10.0;
					const double Across = FVector2D::CrossProduct(Placed.Value, Offset) / 7.5;
					const double Radius = FMath::Sqrt(Along * Along + Across * Across);
					const double Ridges = 0.6 + 0.4 * FMath::Cos(Radius * 7.5 / 0.45 * UE_DOUBLE_TWO_PI);
					Print = FMath::Max(Print, static_cast<float>((1.0 - FMath::SmoothStep(0.6, 1.0, Radius)) * Ridges));
				}

				const float Smear = Step(0.52, 0.8, PeriodicNoise::Fractal(FVector2D(Point.X, Point.Y * 0.35), {3, 1}, 4, 229));

				return FLinearColor(Print, Smear, 0.0f, 1.0f);
			}};
		}

		/**
		 * The fine streaks of brushed metal, running along u.
		 */
		FTexturePattern BrushedReliefPattern()
		{
			return {.Name = BrushedRelief, .Width = 512, .Height = 512, .Content = ETextureContent::Relief, .Supersampling = 2, .TileMillimetres = FVector2D(BrushedMetres * 1000.0), .Value = [](const FVector2D Point) {
				return FLinearColor(0.004f * PeriodicNoise::Fractal(Point, {2, 384}, 3, 131), 0.0f, 0.0f);
			}};
		}

		/**
		 * The bolt heads of a deck panel: one by each corner and one by the middle of each long edge, 12 mm across.
		 */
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

		/**
		 * A deck panel's joints and bolts.
		 */
		FTexturePattern DeckPanelPattern()
		{
			return {.Name = DeckPanel, .Width = 2048, .Height = 1024, .Content = ETextureContent::Masks, .Value = [](const FVector2D Point) {
				return FLinearColor(static_cast<float>(Groove(EdgeDistance(Point, DeckPanelMetres * 1000.0), 3.0)), DeckBolt(Point), 0.0f, 1.0f);
			}};
		}

		/**
		 * A deck panel's relief: the coarse grit of a non-slip coating, 0.15 mm; the panels' joints and bolts are
		 * modelled in the platform's mesh.
		 */
		FTexturePattern DeckPanelReliefPattern()
		{
			return {.Name = DeckPanelRelief, .Width = 2048, .Height = 1024, .Content = ETextureContent::Relief, .Supersampling = 2, .TileMillimetres = DeckPanelMetres * 1000.0, .Value = [](const FVector2D Point) {
				return FLinearColor(static_cast<float>(0.15 * PeriodicNoise::Fractal(Point, {640, 320}, 2, 157)), 0.0f, 0.0f);
			}};
		}

		/**
		 * A rectangle of tape on the wrapping tile, in metres.
		 */
		struct FTape
		{
			/**
			 * Its middle.
			 */
			FVector2D Centre;

			/**
			 * Half its length and half its width.
			 */
			FVector2D HalfSize;

			/**
			 * The angle it is laid at, radians.
			 */
			double Heading;
		};

		/**
		 * Whether a point (metres on the tile) lies on a strip of tape.
		 */
		float OnTape(const FVector2D Point, const FTape& Tape)
		{
			const FVector2D Offset = WrappedOffset(Point / DeckWearMetres, Tape.Centre / DeckWearMetres) * DeckWearMetres;
			const FVector2D Local = Offset.GetRotated(-FMath::RadiansToDegrees(Tape.Heading));
			const double Outside = FMath::Max(FMath::Abs(Local.X) - Tape.HalfSize.X, FMath::Abs(Local.Y) - Tape.HalfSize.Y);

			return 1.0f - Step(-0.0005, 0.0005, Outside);
		}

		/**
		 * The life of a touring deck over 6 m: the black coating worn to the ply along the walking lines, soles'
		 * scuffs, and the tape the crew leaves (50 mm black gaffer runs over cable paths, 25 mm spike marks at the
		 * marks).
		 */
		FTexturePattern DeckWearPattern()
		{
			const FRandomStream Random(241);
			TArray<FTape> Tapes;

			for (int32 Run = 0; Run < 5; ++Run)
			{
				Tapes.Add({FVector2D(Random.FRandRange(0.0, DeckWearMetres), Random.FRandRange(0.0, DeckWearMetres)), FVector2D(Random.FRandRange(0.3, 1.4), 0.025), Random.FRandRange(-0.05, 0.05) + (Run % 2) * UE_DOUBLE_HALF_PI});
			}

			for (int32 Spike = 0; Spike < 14; ++Spike)
			{
				const FVector2D Centre(Random.FRandRange(0.0, DeckWearMetres), Random.FRandRange(0.0, DeckWearMetres));
				const double Heading = Random.FRandRange(-0.2, 0.2);
				Tapes.Add({Centre, FVector2D(0.05, 0.0125), Heading});
				Tapes.Add({Centre + FVector2D(0.0375, 0.0375).GetRotated(FMath::RadiansToDegrees(Heading)), FVector2D(0.0125, 0.05), Heading});
			}

			const TArray<FSegment> Scuffs = Scatter(251, 260, FVector2D(0.004, 0.02), FVector2D(0.0004, 0.0012), 0.0, UE_DOUBLE_PI);

			return {.Name = DeckWear, .Width = 1024, .Height = 1024, .Content = ETextureContent::Masks, .Supersampling = 2, .Value = [Tapes, Scuffs](const FVector2D Point) {
				const float Worn = Step(0.6, 0.82, PeriodicNoise::Fractal(Point, {9, 9}, 6, 151)) * Step(0.35, 0.7, PeriodicNoise::Fractal(Point, {2, 2}, 3, 153));
				const float Scuffed = SegmentsAt(Point, Scuffs) * Step(0.3, 0.6, PeriodicNoise::Fractal(Point, {3, 3}, 3, 157));
				float Taped = 0.0f;

				for (const FTape& Tape : Tapes)
				{
					Taped = FMath::Max(Taped, OnTape(Point * DeckWearMetres, Tape));
				}

				return FLinearColor(Worn, Scuffed, Taped, 1.0f);
			}};
		}

		/**
		 * A floor tile's joints and wear.
		 */
		FTexturePattern FloorTilePattern()
		{
			return {.Name = FloorTile, .Width = 1024, .Height = 1024, .Content = ETextureContent::Masks, .Value = [](const FVector2D Point) {
				const double Edge = EdgeDistance(Point, FVector2D(FloorTileMetres * 1000.0));

				return FLinearColor(static_cast<float>(Groove(Edge, 3.0)), 0.0f, Step(0.55, 0.8, PeriodicNoise::Fractal(Point, {4, 4}, 5, 163)), 1.0f);
			}};
		}

		/**
		 * A floor tile's relief: 2 mm grooves at its joints.
		 */
		FTexturePattern FloorTileReliefPattern()
		{
			return {.Name = FloorTileRelief, .Width = 1024, .Height = 1024, .Content = ETextureContent::Relief, .TileMillimetres = FVector2D(FloorTileMetres * 1000.0), .Value = [](const FVector2D Point) {
				return FLinearColor(static_cast<float>(-2.0 * Groove(EdgeDistance(Point, FVector2D(FloorTileMetres * 1000.0)), 3.0)), 0.0f, 0.0f);
			}};
		}

		/**
		 * How far in from a wall panel's edge the gap to its neighbour reaches, millimetres.
		 */
		constexpr double WallGap = 6.0;

		/**
		 * How wide the panel's frame is inside that gap, millimetres.
		 */
		constexpr double WallFrame = 40.0;

		/**
		 * The fabric-covered ribs inside a wall panel's frame.
		 */
		constexpr int32 WallRibs = 20;

		/**
		 * A wall panel's gaps and frame.
		 */
		FTexturePattern WallPanelPattern()
		{
			return {.Name = WallPanel, .Width = 1024, .Height = 1024, .Content = ETextureContent::Masks, .Value = [](const FVector2D Point) {
				const double Edge = EdgeDistance(Point, FVector2D(WallPanelMetres * 1000.0));
				const float Gap = 1.0f - Step(WallGap - 1.5, WallGap, Edge);
				const float Frame = Step(WallGap - 1.5, WallGap, Edge) * (1.0f - Step(WallGap + WallFrame - 1.5, WallGap + WallFrame, Edge));

				return FLinearColor(Gap, Frame, 0.0f, 1.0f);
			}};
		}

		/**
		 * A wall panel's relief: rounded ribs 8 mm deep, running up the panel, inside a frame 12 mm proud.
		 */
		FTexturePattern WallPanelReliefPattern()
		{
			return {.Name = WallPanelRelief, .Width = 1024, .Height = 1024, .Content = ETextureContent::Relief, .TileMillimetres = FVector2D(WallPanelMetres * 1000.0), .Value = [](const FVector2D Point) {
				const double Edge = EdgeDistance(Point, FVector2D(WallPanelMetres * 1000.0));
				const double Inner = WallGap + WallFrame;
				const double Across = (Point.X * WallPanelMetres * 1000.0 - Inner) / (WallPanelMetres * 1000.0 - 2.0 * Inner);
				const double Rib = FMath::Pow(0.5 + 0.5 * FMath::Cos(UE_DOUBLE_TWO_PI * Across * WallRibs), 0.6);
				const double Frame = FMath::SmoothStep(WallGap - 1.5, WallGap, Edge) * 12.0;
				const double Panel = FMath::SmoothStep(Inner - 2.0, Inner + 2.0, Edge);

				return FLinearColor(static_cast<float>(FMath::Lerp(Frame, 8.0 * Rib, Panel)), 0.0f, 0.0f);
			}};
		}

		/**
		 * How far a point of a formwork panel lies from the middle of the nearest tie hole, millimetres: two across and
		 * two up, as the ties of a framed shuttering stand.
		 */
		double TieDistance(const FVector2D Point)
		{
			double Nearest = TNumericLimits<double>::Max();

			for (const double Across : {0.25, 0.75})
			{
				for (const double Down : {0.2, 0.76})
				{
					Nearest = FMath::Min(Nearest, FVector2D::Distance(Point * FormworkMetres, FVector2D(Across, Down) * FormworkMetres) * 1000.0);
				}
			}

			return Nearest;
		}

		/**
		 * A formwork panel's joints, tie holes, and the clouds the pour left in it: water runs down from the joints and
		 * the ties, and the face is mottled where the release oil lay thick.
		 */
		FTexturePattern FormworkPattern()
		{
			const TArray<FSegment> Runs = Scatter(307, 34, FVector2D(0.05, 0.4), FVector2D(0.002, 0.009), UE_DOUBLE_HALF_PI, 0.02);

			return {.Name = Formwork, .Width = 1024, .Height = 1024, .Content = ETextureContent::Masks, .Value = [Runs](const FVector2D Point) {
				const double Edge = EdgeDistance(Point, FormworkMetres * 1000.0);
				const float Clouds = Step(0.42, 0.78, PeriodicNoise::Fractal(Point, {3, 4}, 5, 311)) * 0.6f;
				const float Run = SegmentsAt(Point, Runs) * Step(0.3, 0.6, PeriodicNoise::Fractal(Point, {24, 3}, 3, 313));

				return FLinearColor(static_cast<float>(Groove(Edge, 7.0)), 1.0f - Step(15.0, 18.0, TieDistance(Point)), FMath::Max(Clouds, 0.8f * Run), 1.0f);
			}};
		}

		/**
		 * A formwork panel's relief: the fin at its joints ground back to a shallow groove, the ties' plugs set 6 mm
		 * deep and the face a little wavy, as plywood casts it.
		 */
		FTexturePattern FormworkReliefPattern()
		{
			return {.Name = FormworkRelief, .Width = 1024, .Height = 1024, .Content = ETextureContent::Relief, .TileMillimetres = FormworkMetres * 1000.0, .Value = [](const FVector2D Point) {
				const double Joint = -4.0 * Groove(EdgeDistance(Point, FormworkMetres * 1000.0), 9.0);
				const double Plug = -6.0 * (1.0 - FMath::SmoothStep(14.0, 20.0, TieDistance(Point)));
				const double Waves = 1.2 * PeriodicNoise::Fractal(Point, {4, 5}, 3, 317) + 0.25 * PeriodicNoise::Fractal(Point, {90, 110}, 2, 331);

				return FLinearColor(static_cast<float>(Joint + Plug + Waves), 0.0f, 0.0f);
			}};
		}

		/**
		 * Zinc's crystals, some 2 cm across, each turned its own way to the light.
		 */
		FTexturePattern SpanglePattern()
		{
			constexpr int32 Cells = 14;
			TArray<FVector2D> Seeds;
			TArray<float> Shines;
			const FRandomStream Random(337);

			for (int32 Cell = 0; Cell < Cells * Cells; ++Cell)
			{
				const FVector2f Corner(FIntPoint(Cell % Cells, Cell / Cells));
				Seeds.Add(FVector2D(Corner.X + Random.FRand(), Corner.Y + Random.FRand()) / Cells);
				Shines.Add(Random.FRand());
			}

			return {.Name = Spangle, .Width = 256, .Height = 256, .Content = ETextureContent::Masks, .Supersampling = 2, .Value = [Seeds, Shines](const FVector2D Point) {
				double Least = TNumericLimits<double>::Max();
				float Shine = 0.0f;

				for (int32 Cell = 0; Cell < Seeds.Num(); ++Cell)
				{
					if (const double Distance = WrappedOffset(Point, Seeds[Cell]).SquaredLength(); Distance < Least)
					{
						Least = Distance;
						Shine = Shines[Cell];
					}
				}

				return FLinearColor(0.0f, 0.0f, Shine, 1.0f);
			}};
		}

		/**
		 * Rubber's albedo and roughness grain.
		 */
		FTexturePattern RubberPattern()
		{
			return {.Name = Rubber, .Width = 256, .Height = 256, .Content = ETextureContent::Masks, .Supersampling = 1, .Value = [](const FVector2D Point) {
				return FLinearColor(PeriodicNoise::Fractal(Point, {8, 8}, 4, 171), PeriodicNoise::Fractal(Point, {16, 16}, 3, 173), 0.0f, 1.0f);
			}};
		}

		/**
		 * Rubber's pebbled relief, 0.15 mm deep.
		 */
		FTexturePattern RubberReliefPattern()
		{
			return {.Name = RubberRelief, .Width = 256, .Height = 256, .Content = ETextureContent::Relief, .Supersampling = 1, .TileMillimetres = FVector2D(RubberMetres * 1000.0), .Value = [](const FVector2D Point) {
				return FLinearColor(0.15f * PeriodicNoise::Fractal(Point, {40, 40}, 2, 179), 0.0f, 0.0f);
			}};
		}

		/**
		 * Cloth's relief: a plain weave of 1 mm threads, 0.3 mm deep, under a fibrous pile.
		 */
		FTexturePattern WeaveReliefPattern()
		{
			return {.Name = WeaveRelief, .Width = 256, .Height = 256, .Content = ETextureContent::Relief, .TileMillimetres = FVector2D(WeaveMetres * 1000.0), .Value = [](const FVector2D Point) {
				const double Threads = WeaveMetres * 1000.0;
				const double Warp = FMath::Sin(Point.X * Threads * UE_DOUBLE_PI);
				const double Weft = FMath::Sin(Point.Y * Threads * UE_DOUBLE_PI);
				const double Over = FMath::Sign(FMath::Sin(Point.X * Threads * UE_DOUBLE_PI * 0.5) * FMath::Sin(Point.Y * Threads * UE_DOUBLE_PI * 0.5));
				const double Pile = PeriodicNoise::Fractal(Point, {64, 64}, 3, 181);

				return FLinearColor(static_cast<float>(0.15 * (FMath::Abs(Warp) * (0.5 + 0.5 * Over) + FMath::Abs(Weft) * (0.5 - 0.5 * Over)) + 0.12 * Pile), 0.0f, 0.0f);
			}};
		}

		/**
		 * The distance, in cells, from a point of a perforation tile to the nearest hole's centre: holes in rows, each
		 * row shifted half a cell.
		 */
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

		/**
		 * The radius of a hole of a perforated plate, in cells: about 50% open area, a loudspeaker grille's.
		 */
		constexpr double HoleRadius = 0.38;

		/**
		 * A perforated plate: 1 on the plate, 0 in a hole.
		 */
		FTexturePattern PerforationPattern()
		{
			return {.Name = Perforation, .Width = 128, .Height = 128, .Content = ETextureContent::Mask, .Value = [](const FVector2D Point) {
				return FLinearColor(Step(HoleRadius - 0.02, HoleRadius + 0.02, HoleDistance(Point)), 0.0f, 0.0f, 1.0f);
			}};
		}

		/**
		 * A perforated plate's relief: each hole's edge rounded 0.3 mm over a tenth of a cell, at 4 mm cells.
		 */
		FTexturePattern PerforationReliefPattern()
		{
			return {.Name = PerforationRelief, .Width = 128, .Height = 128, .Content = ETextureContent::Relief, .TileMillimetres = FVector2D(PerforationCells * 4.0), .Value = [](const FVector2D Point) {
				return FLinearColor(static_cast<float>(-0.3 * (1.0 - FMath::SmoothStep(HoleRadius - 0.02, HoleRadius + 0.1, HoleDistance(Point)))), 0.0f, 0.0f);
			}};
		}

		/**
		 * One 500 mm panel: 1 over its face, falling to 0 in the 0.6 mm seam between panels.
		 */
		FTexturePattern LedModulePattern()
		{
			return {.Name = LedModule, .Width = 512, .Height = 512, .Content = ETextureContent::Mask, .Value = [](const FVector2D Point) {
				return FLinearColor(Step(0.15, 0.45, EdgeDistance(Point, FVector2D(500.0))), 0.0f, 0.0f, 1.0f);
			}};
		}

		/**
		 * An exit sign's face, six tenths of a millimetre a texel.
		 */
		FTexturePattern ExitSignPattern()
		{
			return {.Name = ExitSignFace, .Width = 1024, .Height = 512, .Content = ETextureContent::Mask, .Value = [](const FVector2D Point) {
				return FLinearColor(ExitSign::IsWhite(Point) ? 1.0f : 0.0f, 0.0f, 0.0f, 1.0f);
			}};
		}
	}

	TArray<FTexturePattern> Patterns()
	{
		return {
			TurbulencePattern(),
			GrainPattern(),
			SmudgePattern(),
			BrushedReliefPattern(),
			DeckPanelPattern(),
			DeckPanelReliefPattern(),
			DeckWearPattern(),
			FloorTilePattern(),
			FloorTileReliefPattern(),
			WallPanelPattern(),
			WallPanelReliefPattern(),
			FormworkPattern(),
			FormworkReliefPattern(),
			SpanglePattern(),
			RubberPattern(),
			RubberReliefPattern(),
			WeaveReliefPattern(),
			PerforationPattern(),
			PerforationReliefPattern(),
			LedModulePattern(),
			ExitSignPattern(),
		};
	}
}
