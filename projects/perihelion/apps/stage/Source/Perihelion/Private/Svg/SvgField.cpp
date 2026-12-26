#include "Svg/SvgField.h"

#include "Svg/SvgWinding.h"

namespace Perihelion::SvgField
{
	namespace
	{
		using namespace ScreenText;

		/**
		 * How far past the view box the field reaches, where the glow has gone.
		 */
		constexpr double Margin = 0.42;

		/**
		 * How many texels it has over its height.
		 */
		constexpr int32 TexelsUp = 128;

		/**
		 * The most it has: a drawing far wider than high gets coarser ones.
		 */
		constexpr int32 MostTexels = 64 * 1024;

		/**
		 * The nearest piece a texel has found so far.
		 */
		struct FFound
		{
			/**
			 * Its part, -1 before one is found.
			 */
			int32 Part = -1;

			/**
			 * Its place among the part's.
			 */
			int32 Piece = 0;

			/**
			 * How far the line or the edge is, below 0 within a line.
			 */
			double Distance = UE_DOUBLE_BIG_NUMBER;
		};

		/**
		 * How far apart two parts' edges may lie and still count as one, in the drawing's own measure.
		 */
		constexpr double SharedEdge = 0.002;

		/**
		 * The texels over and round a view box.
		 */
		FSvgRaster RasterOf(const double HalfWidth)
		{
			const double High = 2.0 * (1.0 + Margin);
			const double Wide = 2.0 * (HalfWidth + Margin);
			FSvgRaster Raster{.Size = FMath::Max(High / TexelsUp, FMath::Sqrt(High * Wide / MostTexels))};
			Raster.Across = FMath::CeilToInt32(Wide / Raster.Size);
			Raster.Up = FMath::CeilToInt32(High / Raster.Size);
			Raster.Corner = FVector2D(-0.5 * Raster.Across * Raster.Size, -0.5 * Raster.Up * Raster.Size);

			return Raster;
		}

		/**
		 * Gives a texel a piece where that is nearer than the one it has.
		 */
		void Offer(FFound& Found, const FVector2D& Place, const TConstArrayView<FSvgPart> Parts, const int32 Part, const int32 Piece)
		{
			const FStageDrawingSegment& Segment = Parts[Part].Pieces[Piece].Segment;
			const FSvgNearest Nearest(Place, PointOf(Segment.From), PointOf(Segment.To));
			const double Distance = Nearest.Distance - Parts[Part].Wide;

			// Where two parts share an edge, the upper one lights it: which is nearer would change from texel to texel.
			if (Part > Found.Part ? Distance < Found.Distance + SharedEdge : Distance < Found.Distance - (Part < Found.Part ? SharedEdge : 0.0))
			{
				Found = {.Part = Part, .Piece = Piece, .Distance = Distance};
			}
		}

		/**
		 * Offers every piece to the texels it runs through.
		 */
		void Seed(TArray<FFound>& Found, const FSvgRaster& Raster, const TConstArrayView<FSvgPart> Parts)
		{
			for (int32 Part = 0; Part < Parts.Num(); ++Part)
			{
				for (int32 Piece = 0; Piece < Parts[Part].Pieces.Num(); ++Piece)
				{
					const FStageDrawingSegment& Segment = Parts[Part].Pieces[Piece].Segment;

					// Nobody sees the edge between two halves of a surface.
					if (Parts[Part].Part.Kind != StageDrawingStroke && Segment.Side == 0)
					{
						continue;
					}

					const FVector2D From = PointOf(Segment.From);
					const FVector2D Way = PointOf(Segment.To) - From;
					const int32 Steps = FMath::Clamp(FMath::CeilToInt32(2.0 * Way.Size() / Raster.Size), 1, 4 * (Raster.Across + Raster.Up));

					for (int32 Step = 0; Step <= Steps; ++Step)
					{
						const FVector2D At = From + static_cast<double>(Step) / Steps * Way - Raster.Corner;
						const int32 Column = FMath::FloorToInt32(FMath::Clamp(At.X / Raster.Size, -1.0, static_cast<double>(Raster.Across)));
						const int32 Row = FMath::FloorToInt32(FMath::Clamp(At.Y / Raster.Size, -1.0, static_cast<double>(Raster.Up)));

						if (Column >= 0 && Row >= 0 && Column < Raster.Across && Row < Raster.Up)
						{
							const int32 Texel = Row * Raster.Across + Column;
							Offer(Found[Texel], Raster.MiddleOf(Texel), Parts, Part, Piece);
						}
					}
				}
			}
		}

		/**
		 * Hands what every texel has found on to its neighbours, from one corner of the field to the other.
		 */
		void Pass(TArray<FFound>& Found, const FSvgRaster& Raster, const TConstArrayView<FSvgPart> Parts, const bool bIsBack)
		{
			const int32 Step = bIsBack ? 1 : -1;

			for (int32 Place = 0; Place < Raster.Count(); ++Place)
			{
				const int32 Texel = bIsBack ? Raster.Count() - 1 - Place : Place;
				const int32 Column = Texel % Raster.Across;
				const int32 Row = Texel / Raster.Across;
				const FIntPoint Neighbours[] = {FIntPoint(Column + Step, Row), FIntPoint(Column + Step, Row + Step), FIntPoint(Column, Row + Step), FIntPoint(Column - Step, Row + Step)};

				for (const FIntPoint& Neighbour : Neighbours)
				{
					if (Neighbour.X < 0 || Neighbour.Y < 0 || Neighbour.X >= Raster.Across || Neighbour.Y >= Raster.Up)
					{
						continue;
					}

					const FFound& Theirs = Found[Neighbour.Y * Raster.Across + Neighbour.X];

					if (Theirs.Part >= 0)
					{
						Offer(Found[Texel], Raster.MiddleOf(Texel), Parts, Theirs.Part, Theirs.Piece);
					}
				}
			}
		}
	}

	void Fill(FSvgDrawing& Drawing, const TConstArrayView<FSvgPart> Parts)
	{
		const FSvgRaster Raster = RasterOf(Drawing.Whole.HalfWidth);
		TArray<FFound> Found;
		Found.Init(FFound(), Raster.Count());
		Seed(Found, Raster, Parts);

		for (int32 Round = 0; Round < 2; ++Round)
		{
			Pass(Found, Raster, Parts, false);
			Pass(Found, Raster, Parts, true);
		}

		Drawing.Field.Reset(Raster.Count());

		for (const FFound& Nearest : Found)
		{
			// A drawing whose every edge lies past the field has no glow in it.
			if (Nearest.Part < 0)
			{
				Drawing.Field.Add({.Distance = 1.0f});
				continue;
			}

			Drawing.Field.Add({.Distance = static_cast<float>(FMath::Max(Nearest.Distance, 0.0)), .Part = Nearest.Part});
		}

		for (int32 Part = 0; Part < Parts.Num(); ++Part)
		{
			if (Parts[Part].Part.Kind == StageDrawingStroke)
			{
				continue;
			}

			const TArray<int32> Windings = WindingsOf(Parts[Part], Raster);

			for (int32 Texel = 0; Texel < Raster.Count(); ++Texel)
			{
				// Within a surface the last one painted there gives the light, and how far its edge is counts below 0.
				if (IsWithin(Parts[Part], Windings[Texel]))
				{
					Drawing.Field[Texel].Distance = -FMath::Abs(Drawing.Field[Texel].Distance);
					Drawing.Field[Texel].Part = Part;
				}
			}
		}

		Drawing.Whole.FieldCorner = TextOf(Raster.Corner);
		Drawing.Whole.FieldAcross = Raster.Across;
		Drawing.Whole.FieldUp = Raster.Up;
		Drawing.Whole.FieldTexel = static_cast<float>(Raster.Size);
	}
}
