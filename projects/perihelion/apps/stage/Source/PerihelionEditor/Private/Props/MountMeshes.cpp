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

		// Each gap column's mast stands on a 2 cm steel foot plate on the deck, its corners bolted down through washers.
		for (const PropsLayout::FTrussPlacement& Column : PropsLayout::MountTrusses())
		{
			if (Column.Type.Section == VenueLayout::ETrussSection::Tower)
			{
				const FVector Foot(Column.Placement.GetTranslation().X, PropsLayout::DeckTop, Column.Placement.GetTranslation().Z);
				Model.Block(Foot + FVector(0.0, 0.01, 0.0), FVector(0.6, 0.02, 0.6), 0.006, 0);

				for (const double Across : {-1.0, 1.0})
				{
					for (const double Along : {-1.0, 1.0})
					{
						const FVector Bolt = Foot + FVector(0.25 * Across, 0.02, 0.25 * Along);
						Model.Drum(Bolt + FVector(0.0, 0.0015, 0.0), FVector::YAxisVector, 0.02, 0.003, 0.001, 0);
						Model.Drum(Bolt + FVector(0.0, 0.009, 0.0), FVector::YAxisVector, 0.012, 0.012, 0.002, 0);
					}
				}
			}
		}

		// Each shelf is a welded frame: four box rails as deep as the shelf, a 6 mm deck plate on them, and two braces from under its front half to the mast, each ending in a plate
		// bolted to the mast's face.
		for (const PropsLayout::FHeadShelf& Shelf : PropsLayout::HeadShelves())
		{
			const FVector& Centre = Shelf.Centre;
			const double Width = 0.77;
			const double Rail = 0.04;
			const double Front = Centre.Z + Shelf.Depth / 2.0;
			const double Top = Centre.Y + Backdrop::ShelfThickness / 2.0;
			Model.Block(FVector(Centre.X, Top - 0.003, Centre.Z), FVector(Width, 0.006, Shelf.Depth), 0.002, 0);

			for (const double Face : {-1.0, 1.0})
			{
				Model.Block(FVector(Centre.X + Face * (Width - Rail) / 2.0, Centre.Y - 0.003, Centre.Z), FVector(Rail, Backdrop::ShelfThickness - 0.006, Shelf.Depth), 0.004, 0);
				Model.Block(FVector(Centre.X, Centre.Y - 0.003, Centre.Z + Face * (Shelf.Depth - Rail) / 2.0), FVector(Width - 2.0 * Rail, Backdrop::ShelfThickness - 0.006, Rail), 0.004, 0);

				const FVector Under(Centre.X + Face * 0.26, Centre.Y - 0.005, Front - 0.2);
				const FVector AtMast(Centre.X + Face * 0.26, Centre.Y + 0.425, Shelf.MastFace + 0.01);
				Model.Rod(Under, AtMast, 0.034, 0);
				Model.Block(AtMast + FVector(0.0, 0.0, -0.005), FVector(0.12, 0.16, 0.01), 0.003, 0);

				for (const double Row : {-1.0, 1.0})
				{
					Model.Drum(AtMast + FVector(0.0, 0.05 * Row, 0.003), FVector::ZAxisVector, 0.011, 0.008, 0.002, 0);
				}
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
				Model.Block(FVector(Base.X, DeckHeight + 0.133 / 2.0, Base.Z), FVector(1.02, 0.133, 0.98), 0.02, 0);
			}
			else if (Bank == ELaserBank::Gaps)
			{
				// A bracket from the base plate back to the column's mast: two box arms under the plate, a diagonal strut under each, and a plate bolted to the mast's face.
				const double MastFace = Projectors[Projector].Z - PropsLayout::ColumnMastSetBack() + VenueLayout::TrussSection(VenueLayout::ETrussSection::Tower).Depth / 2.0;
				const double Reach = Base.Z - MastFace;

				for (const double Face : {-1.0, 1.0})
				{
					const double X = Base.X + 0.12 * Face;
					Model.Block(FVector(X, Base.Y - 0.06, MastFace + Reach / 2.0), FVector(0.04, 0.04, Reach), 0.004, 0);
					Model.Rod(FVector(X, Base.Y - 0.08, Base.Z - 0.05), FVector(X, Base.Y - 0.32, MastFace + 0.01), 0.014, 0);
				}

				Model.Block(FVector(Base.X, Base.Y - 0.17, MastFace + 0.005), FVector(0.34, 0.34, 0.01), 0.003, 0);

				for (const double Across : {-1.0, 1.0})
				{
					for (const double Up : {-1.0, 1.0})
					{
						Model.Drum(FVector(Base.X + 0.13 * Across, Base.Y - 0.17 + 0.13 * Up, MastFace + 0.013), FVector::ZAxisVector, 0.011, 0.008, 0.002, 0);
					}
				}
			}
			else if (Bank == ELaserBank::Wing)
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
