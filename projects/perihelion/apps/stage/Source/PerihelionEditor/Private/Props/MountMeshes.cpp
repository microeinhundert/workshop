#include "Props/MountMeshes.h"

#include "PropsLayout.h"

namespace Perihelion::MountMeshes
{
	FPlanModel Rigging()
	{
		using PropsLayout::DeckHeight;
		using PropsLayout::LadderMastZ;

		// A mast's chords: the standard section stood upright, its height across the stage and its depth along it.
		const VenueLayout::FTrussSection Mast = VenueLayout::TrussSection(VenueLayout::ETrussSection::Standard);
		const double ChordAcross = Mast.Height / 2.0;
		const double ChordAlong = Mast.Depth / 2.0;
		FPlanModel Model = FPlanModel::ForProp();

		for (const double Side : {-1.0, 1.0})
		{
			const double X = Side * RigLayout::LadderX;
			Model.Block(FVector(X, DeckHeight + 0.14 / 2.0, LadderMastZ), FVector(1.42, 0.14, 1.48), 0.028, 0);

			for (const double Face : {-1.0, 1.0})
			{
				Model.Rod(FVector(X + Face * 0.61, DeckHeight + 0.08, LadderMastZ), FVector(X + Face * ChordAcross, 3.33, LadderMastZ + ChordAlong), 0.047, 0);
			}
		}

		for (const FVector& Shelf : PropsLayout::LadderShelves())
		{
			Model.Block(Shelf, FVector(0.77, 0.094, 1.142), 0.018, 0);

			for (const double Face : {-1.0, 1.0})
			{
				Model.Rod(FVector(Shelf.X + Face * 0.26, Shelf.Y - 0.005, 1.1), FVector(Shelf.X + Face * 0.26, Shelf.Y + 0.425, 0.46), 0.034, 0);
			}
		}

		const TArray<FVector> Projectors = PropsLayout::LaserProjectors();

		for (int32 Projector = 0; Projector < Projectors.Num(); ++Projector)
		{
			const FVector Base = PropsLayout::LaserBase(Projectors[Projector]);
			const int32 Bank = Projector / 2;
			const double Side = FMath::Sign(Base.X);

			if (Bank == 0)
			{
				Model.Block(FVector(Base.X, DeckHeight + 0.133 / 2.0, Base.Z), FVector(1.02, 0.133, 0.98), 0.02, 0);
			}
			else if (Bank == 1)
			{
				// The cantilever from the mast's inner chords, clear of the ladder's fixtures: an upper arm and a lower brace a side.
				const double ChordX = Side * (RigLayout::LadderX - ChordAcross);

				for (const double Face : {-1.0, 1.0})
				{
					const FVector Tip(Base.X, Base.Y, Base.Z + 0.22 * Face);
					Model.Rod(FVector(ChordX, Base.Y, LadderMastZ + ChordAlong * Face), Tip, 0.039, 0);
					Model.Rod(FVector(ChordX, Base.Y - 0.68, LadderMastZ + ChordAlong * Face), Tip, 0.028, 0);
				}
			}

			Model.Block(Base, FVector(0.742, 0.08, 0.632), 0.013, 0);

			for (const double Face : {-1.0, 1.0})
			{
				Model.Drum(Base + FVector(0.202 * Face, 0.048, 0.0), FVector::YAxisVector, 0.024, 0.051, 0.004, 0);
			}
		}

		return Model;
	}
}
