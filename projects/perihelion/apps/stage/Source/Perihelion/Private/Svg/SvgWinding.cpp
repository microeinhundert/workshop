#include "Svg/SvgWinding.h"

namespace Perihelion
{
	TArray<int32> WindingsOf(const FSvgPart& Part, const FSvgRaster& Raster)
	{
		// What the winding changes by at each square of a row, from its right end on.
		TArray<int32> Windings;
		Windings.Init(0, Raster.Count());

		for (const FSvgPiece& Piece : Part.Pieces)
		{
			const FVector2D From = PointOf(Piece.Segment.From);
			const FVector2D To = PointOf(Piece.Segment.To);
			const int32 FirstRow = FMath::Max(FMath::FloorToInt32((FMath::Min(From.Y, To.Y) - Raster.Corner.Y) / Raster.Size - 0.5), 0);
			const int32 LastRow = FMath::Min(FMath::CeilToInt32((FMath::Max(From.Y, To.Y) - Raster.Corner.Y) / Raster.Size - 0.5), Raster.Up - 1);

			for (int32 Row = FirstRow; Row <= LastRow; ++Row)
			{
				const double Middle = Raster.MiddleOf(Row * Raster.Across).Y;

				if ((From.Y <= Middle) == (To.Y <= Middle))
				{
					continue;
				}

				const double Crossed = From.X + (Middle - From.Y) / (To.Y - From.Y) * (To.X - From.X);
				// Every square whose middle lies to the left of the crossing has the edge to its right.
				const int32 Column = FMath::Min(FMath::CeilToInt32((Crossed - Raster.Corner.X) / Raster.Size - 0.5) - 1, Raster.Across - 1);

				if (Column >= 0)
				{
					Windings[Row * Raster.Across + Column] += To.Y > From.Y ? 1 : -1;
				}
			}
		}

		for (int32 Row = 0; Row < Raster.Up; ++Row)
		{
			for (int32 Column = Raster.Across - 2; Column >= 0; --Column)
			{
				Windings[Row * Raster.Across + Column] += Windings[Row * Raster.Across + Column + 1];
			}
		}

		return Windings;
	}

	int32 TurnBetween(const FVector2D& First, const FVector2D& Second, const FSvgPiece& Piece)
	{
		// Along the first point's row, and then up or down to the second.
		const FVector2D From = PointOf(Piece.Segment.From);
		const FVector2D To = PointOf(Piece.Segment.To);
		int32 Turn = 0;

		if ((From.Y <= First.Y) != (To.Y <= First.Y))
		{
			const double Crossed = From.X + (First.Y - From.Y) / (To.Y - From.Y) * (To.X - From.X);
			const int32 Way = To.Y > From.Y ? 1 : -1;
			Turn += ((Crossed > Second.X ? 1 : 0) - (Crossed > First.X ? 1 : 0)) * Way;
		}

		if ((From.X <= Second.X) != (To.X <= Second.X))
		{
			const double Crossed = From.Y + (Second.X - From.X) / (To.X - From.X) * (To.Y - From.Y);
			const int32 Way = To.X > From.X ? -1 : 1;
			Turn += ((Crossed > Second.Y ? 1 : 0) - (Crossed > First.Y ? 1 : 0)) * Way;
		}

		return Turn;
	}

	bool IsWithin(const FSvgPart& Part, const int32 Winding)
	{
		return Part.Part.Kind == ScreenText::StageDrawingFillEvenOdd ? Winding % 2 != 0 : Winding != 0;
	}

	FSvgNearest::FSvgNearest(const FVector2D& Point, const FVector2D& From, const FVector2D& To)
	{
		const FVector2D Way = To - From;
		Share = FMath::Clamp(FVector2D::DotProduct(Point - From, Way) / FMath::Max(Way.SizeSquared(), 1e-24), 0.0, 1.0);
		Distance = (From + Share * Way - Point).Size();
	}
}
