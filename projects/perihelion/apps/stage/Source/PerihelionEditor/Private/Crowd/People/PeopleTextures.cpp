#include "Crowd/People/PeopleTextures.h"

#include "Math/RandomStream.h"

namespace Perihelion::PeopleTextures
{
	namespace
	{
		/**
		 * The strands of a column.
		 */
		constexpr int32 StrandsPerColumn = 20;

		/**
		 * One strand of a column.
		 */
		struct FStrand
		{
			/**
			 * Where it starts across the column, 0 to 1.
			 */
			float Root = 0.0f;

			/**
			 * Where it ends across it.
			 */
			float Tip = 0.0f;

			/**
			 * How far it wanders between.
			 */
			float Sway = 0.0f;

			/**
			 * Where on that way it is, turns.
			 */
			float Phase = 0.0f;

			/**
			 * Its half width, a share of the column.
			 */
			float Width = 0.02f;

			/**
			 * How far down the card it reaches, 0 to 1.
			 */
			float Reach = 1.0f;

			/**
			 * Its shade, 0 to 1.
			 */
			float Shade = 0.5f;

			/**
			 * How far it lies under the others, 0 to 1.
			 */
			float Under = 0.0f;
		};

		/**
		 * The strands of every column, the same in every run.
		 */
		TArray<FStrand> DrawStrands()
		{
			const FRandomStream Stream(4711);
			TArray<FStrand> Drawn;

			for (int32 Column = 0; Column < StrandColumns; ++Column)
			{
				// The later columns are thinner locks that fray sooner.
				const float Loose = static_cast<float>(Column) / static_cast<float>(StrandColumns - 1);

				for (int32 Index = 0; Index < StrandsPerColumn; ++Index)
				{
					FStrand& Strand = Drawn.AddDefaulted_GetRef();
					Strand.Root = Stream.FRandRange(0.1f, 0.9f);
					const float Drawn01 = 0.5f + (Strand.Root - 0.5f) * FMath::Lerp(0.55f, 0.8f, Loose);
					Strand.Tip = FMath::Clamp(Drawn01 + Stream.FRandRange(-0.12f, 0.12f), 0.05f, 0.95f);
					Strand.Sway = Stream.FRandRange(0.0f, 0.05f);
					Strand.Phase = Stream.GetFraction();
					Strand.Width = Stream.FRandRange(0.01f, 0.03f) * FMath::Lerp(1.0f, 0.75f, Loose);
					Strand.Reach = FMath::Lerp(1.0f, 0.62f, FMath::Square(Stream.GetFraction()) * FMath::Lerp(0.8f, 1.2f, Loose));
					Strand.Shade = Stream.GetFraction();
					Strand.Under = static_cast<float>(Index) / static_cast<float>(StrandsPerColumn - 1);
				}
			}

			return Drawn;
		}

		/**
		 * The strands' texture at a point.
		 */
		FLinearColor StrandsAt(const TArray<FStrand>& Drawn, const FVector2D Point)
		{
			const float Across = static_cast<float>(Point.X) * StrandColumns;
			const int32 Column = FMath::Clamp(FMath::FloorToInt32(Across), 0, StrandColumns - 1);
			const float X = Across - static_cast<float>(Column);
			const float Y = static_cast<float>(Point.Y);
			FLinearColor Value(0.0f, 0.5f, 1.0f, 0.0f);

			// Back to front, so the strand that covers a texel last is the one on top.
			for (int32 Index = StrandsPerColumn - 1; Index >= 0; --Index)
			{
				const FStrand& Strand = Drawn[Column * StrandsPerColumn + Index];

				if (Y > Strand.Reach)
				{
					continue;
				}

				const float Middle = FMath::Lerp(Strand.Root, Strand.Tip, Y) + Strand.Sway * FMath::Sin(UE_TWO_PI * (Y * 0.8f + Strand.Phase)) * Y;
				const float Taper = FMath::Min(1.0f, 0.35f + 6.0f * Y) * FMath::Sqrt(FMath::Max(0.0f, 1.0f - Y / Strand.Reach) * 1.6f + 0.02f);

				if (FMath::Abs(X - Middle) < Strand.Width * FMath::Min(Taper, 1.0f))
				{
					Value = FLinearColor(1.0f, Strand.Shade, Strand.Under, 1.0f);
				}
			}

			return Value;
		}

		/**
		 * A draw of 0 to 1 that a cell of a lattice always gives, the lattice wrapping after a number of cells.
		 */
		float CellDraw(const int32 X, const int32 Y, const int32 Cells, const int32 Salt)
		{
			const int32 WrappedX = (X % Cells + Cells) % Cells;
			const int32 WrappedY = (Y % Cells + Cells) % Cells;

			return static_cast<float>(HashCombineFast(HashCombineFast(static_cast<uint32>(WrappedX) * 7919u, static_cast<uint32>(WrappedY) * 104729u), static_cast<uint32>(Salt) * 1299709u) % 65536u) / 65535.0f;
		}

		/**
		 * Smooth noise over a wrapping lattice, 0 to 1.
		 */
		float Noise(const FVector2D Point, const int32 Cells, const int32 Salt)
		{
			const double X = Point.X * Cells;
			const double Y = Point.Y * Cells;
			const int32 Column = FMath::FloorToInt32(X);
			const int32 Row = FMath::FloorToInt32(Y);
			const float Along = static_cast<float>(FMath::SmoothStep(0.0, 1.0, X - Column));
			const float Down = static_cast<float>(FMath::SmoothStep(0.0, 1.0, Y - Row));

			return FMath::Lerp(FMath::Lerp(CellDraw(Column, Row, Cells, Salt), CellDraw(Column + 1, Row, Cells, Salt), Along), FMath::Lerp(CellDraw(Column, Row + 1, Cells, Salt), CellDraw(Column + 1, Row + 1, Cells, Salt), Along), Down);
		}

		/**
		 * How far a point lies from the nearest pore of a wrapping lattice with one in each cell, in cells.
		 */
		float FromPore(const FVector2D Point, const int32 Cells, const int32 Salt)
		{
			const double X = Point.X * Cells;
			const double Y = Point.Y * Cells;
			double Nearest = 4.0;

			for (int32 Row = FMath::FloorToInt32(Y) - 1; Row <= FMath::FloorToInt32(Y) + 1; ++Row)
			{
				for (int32 Column = FMath::FloorToInt32(X) - 1; Column <= FMath::FloorToInt32(X) + 1; ++Column)
				{
					const double AtX = Column + 0.15 + 0.7 * CellDraw(Column, Row, Cells, Salt);
					const double AtY = Row + 0.15 + 0.7 * CellDraw(Column, Row, Cells, Salt + 1);
					Nearest = FMath::Min(Nearest, FMath::Square(X - AtX) + FMath::Square(Y - AtY));
				}
			}

			return static_cast<float>(FMath::Sqrt(Nearest));
		}
	}

	TArray<FTexturePattern> Patterns()
	{
		return {
			{.Name = Strands,
				.Width = 1024,
				.Height = 1024,
				.Content = ETextureContent::Masks,
				.Supersampling = 3,
				.Value =
					[Drawn = DrawStrands()](const FVector2D Point) {
			return StrandsAt(Drawn, Point);
		}},
			{.Name = PoresRelief,
				.Width = 1024,
				.Height = 1024,
				.Content = ETextureContent::Relief,
				.Supersampling = 1,
				.TileMillimetres = FVector2D(1000.0 * PoresMetres),
				.Value =
					[](const FVector2D Point) {
			// Pores a millimetre and a half apart in a skin of finer cells, with shallow lines wandering through.
			const float Pore = FMath::Exp(-FMath::Square(FromPore(Point, 32, 3) / 0.2f));
			const float Cell = FromPore(Point, 96, 11);
			const float Lines = FMath::Abs(Noise(Point, 24, 21) - 0.5f);

			return FLinearColor(-0.075f * Pore + 0.03f * Cell + 0.05f * FMath::Min(Lines * 6.0f, 1.0f) + 0.03f * Noise(Point, 12, 5), 0.0f, 0.0f, 0.0f);
		}},
			{.Name = Mottle,
				.Width = 512,
				.Height = 512,
				.Content = ETextureContent::Masks,
				.Supersampling = 1,
				.Value =
					[](const FVector2D Point) {
			const float Blotch = 0.5f * Noise(Point, 7, 31) + 0.3f * Noise(Point, 17, 32) + 0.2f * Noise(Point, 41, 33);
			const float Grease = 0.6f * Noise(Point, 11, 41) + 0.4f * Noise(Point, 53, 42);
			const float Freckle = CellDraw(FMath::FloorToInt32(Point.X * 40.0), FMath::FloorToInt32(Point.Y * 40.0), 40, 52) > 0.8f ? FMath::Exp(-FMath::Square(FromPore(Point, 40, 51) / 0.24f)) : 0.0f;

			return FLinearColor(Blotch, Grease, Freckle, 1.0f);
		}},
		};
	}
}
