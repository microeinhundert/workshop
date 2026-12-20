#include "Props/MountMeshes.h"

#include "PropsLayout.h"

namespace Perihelion::MountMeshes
{
	FPlanModel Rigging()
	{
		FPlanModel Model = FPlanModel::ForProp();

		for (const double Side : {-1.0, 1.0})
		{
			const double X = Side * RigLayout::LadderX;
			Model.Block(FVector(X, 1.535, 0.18), FVector(1.42, 0.14, 1.48), 0.028, 0);

			for (const double Face : {-1.0, 1.0})
			{
				Model.Rod(FVector(X + Face * 0.61, 1.55, 0.18), FVector(X + Face * 0.26, 3.33, 0.46), 0.047, 0);
			}
		}

		// Each gap column's mast stands on a steel foot plate on the deck.
		for (const PropsLayout::FTrussPlacement& Mast : PropsLayout::MountTrusses())
		{
			if (Mast.Type.Section == VenueLayout::ETrussSection::Tower)
			{
				Model.Block(FVector(Mast.Placement.GetTranslation().X, PropsLayout::DeckTop + 0.01, Mast.Placement.GetTranslation().Z), FVector(0.6, 0.02, 0.6), 0.006, 0);
			}
		}

		for (const PropsLayout::FHeadShelf& Shelf : PropsLayout::HeadShelves())
		{
			const FVector& Centre = Shelf.Centre;
			const double Front = Centre.Z + Shelf.Depth / 2.0;
			Model.Block(Centre, FVector(0.77, Backdrop::ShelfThickness, Shelf.Depth), 0.018, 0);

			// Two braces from under the shelf's front half up to the mast's front face.
			for (const double Face : {-1.0, 1.0})
			{
				Model.Rod(FVector(Centre.X + Face * 0.26, Centre.Y - 0.005, Front - 0.2), FVector(Centre.X + Face * 0.26, Centre.Y + 0.425, Shelf.MastFace), 0.034, 0);
			}
		}

		const TArray<FVector> Projectors = PropsLayout::LaserProjectors();
		const TConstArrayView<FLaserProjector> Plot = RigLayout::LaserProjectors();

		for (int32 Projector = 0; Projector < Projectors.Num(); ++Projector)
		{
			const FVector Base = PropsLayout::LaserBase(Projectors[Projector]);
			const ELaserBank Bank = Plot[Projector].Bank;
			const double Side = FMath::Sign(Base.X);

			if (Bank == ELaserBank::Low)
			{
				Model.Block(FVector(Base.X, 1.534, Base.Z), FVector(1.02, 0.133, 0.98), 0.02, 0);
			}
			else if (Bank == ELaserBank::Gaps)
			{
				// A bracket from the base plate back to the column's mast.
				const double MastFace = Projectors[Projector].Z - PropsLayout::ColumnMastSetBack() + VenueLayout::TrussSection(VenueLayout::ETrussSection::Tower).Depth / 2.0;
				Model.Block(FVector(Base.X, Base.Y, (Base.Z + MastFace) / 2.0), FVector(0.3, 0.06, Base.Z - MastFace), 0.01, 0);
			}
			else if (Bank == ELaserBank::Wing)
			{
				// The cantilever from the ladder's mast, clear of the ladder's fixtures: an upper arm and a lower brace a side.
				for (const double Face : {-1.0, 1.0})
				{
					const FVector Tip(Base.X, Base.Y, Base.Z + 0.22 * Face);
					Model.Rod(FVector(Side * 22.7, Base.Y, 0.18 + 0.28 * Face), Tip, 0.039, 0);
					Model.Rod(FVector(Side * 22.7, Base.Y - 0.68, 0.18 + 0.28 * Face), Tip, 0.028, 0);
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
