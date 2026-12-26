#include "ScreenAtlas.h"

namespace Perihelion::ScreenAtlas
{
	namespace
	{
		/**
		 * How far apart the strips of the carriers stand, texels: a strip of 18 by 2 tiles and its gutters, on the grid
		 * of the fourth mip.
		 */
		const FIntPoint StripStep(216, 40);

		/**
		 * How far apart the wings stand, texels.
		 */
		constexpr int32 WingStep = 72;

		/**
		 * Where the wall's row ends across, and where the carriers' rows begin down, texels.
		 */
		const FIntPoint WallCell(592, 392);

		/**
		 * How many battens share a row, each its front and its back.
		 */
		constexpr int32 BattensPerRow = 3;

		/**
		 * How many texels a length of whole tiles takes.
		 */
		int32 TexelsOf(const double Metres)
		{
			return FMath::RoundToInt32(Metres * ScreenAtlasLayout::ScreenAtlasTexelsPerMetre);
		}

		/**
		 * A face whose cell begins at a texel.
		 */
		FFace FaceAt(const VenueLayout::FPanel& Panel, const FIntPoint& Cell)
		{
			return {.Panel = Panel, .Corner = Cell + FIntPoint(Gutter), .Texels = FIntPoint(TexelsOf(Panel.Width), TexelsOf(Panel.Height))};
		}

		/**
		 * The cell of a carrier's strip.
		 */
		FIntPoint StripCell(const int32 Column, const int32 Row)
		{
			return FIntPoint(Column * StripStep.X, WallCell.Y + Row * StripStep.Y);
		}

		/**
		 * A carrier's face.
		 */
		FFace CarriedFace(const ECarrier Carrier, const int32 CarrierIndex, const bool bIsBack)
		{
			const bool bIsRail = Carrier == ECarrier::Rail;
			const FIntPoint Cell = bIsRail ? StripCell(2 * BattensPerRow, CarrierIndex) : StripCell(2 * (CarrierIndex % BattensPerRow) + (bIsBack ? 1 : 0), CarrierIndex / BattensPerRow);
			FFace Face = FaceAt(bIsRail ? VenueLayout::RailScreen() : VenueLayout::BattenScreen(), Cell);
			Face.Carrier = Carrier;
			Face.CarrierIndex = CarrierIndex;
			Face.bIsBack = bIsBack;

			if (bIsBack)
			{
				Face.Panel.Centre.Z = -Face.Panel.Centre.Z;
			}

			return Face;
		}
	}

	TConstArrayView<FFace> Faces()
	{
		static const TArray<FFace> Built = [] {
			TArray<FFace> Faces = {FaceAt(VenueLayout::LedWall(), FIntPoint::ZeroValue)};
			int32 Across = WallCell.X;

			for (const VenueLayout::FPanel& Wing : VenueLayout::Wings())
			{
				Faces.Add(FaceAt(Wing, FIntPoint(Across, 0)));
				Across += WingStep;
			}

			Faces.Add(FaceAt(VenueLayout::BoothScreen(), FIntPoint(Across, 0)));

			for (int32 Rail = 0; Rail < RailCount; ++Rail)
			{
				Faces.Add(CarriedFace(ECarrier::Rail, Rail, false));
			}

			for (int32 Batten = 0; Batten < FlownBattenCount; ++Batten)
			{
				Faces.Add(CarriedFace(ECarrier::FlownBatten, Batten, false));
				Faces.Add(CarriedFace(ECarrier::FlownBatten, Batten, true));
			}

			return Faces;
		}();

		return Built;
	}

	FBox2D Coordinates(const FFace& Face)
	{
		const FVector2D Whole(Size);

		return FBox2D(FVector2D(Face.Corner) / Whole, FVector2D(Face.Corner + Face.Texels) / Whole);
	}

	FVector2D CoordinatesAt(const FFace& Face, const FVector2D& Place)
	{
		// The texture runs down where the face runs up.
		return Coordinates(Face).GetCenter() + FVector2D(Place.X, -Place.Y) * ScreenAtlasLayout::ScreenAtlasTexelsPerMetre / FVector2D(Size);
	}

	FVector2D CarrierOffset(const ECarrier Carrier, const int32 CarrierIndex)
	{
		if (Carrier == ECarrier::Fixed)
		{
			return FVector2D::ZeroVector;
		}

		const FIntPoint Away = CarriedFace(Carrier, CarrierIndex, false).Corner - CarriedFace(Carrier, 0, false).Corner;

		return FVector2D(Away) / FVector2D(Size);
	}
}
