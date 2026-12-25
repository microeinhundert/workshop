#include "Props/MountMeshes.h"

#include "PropsLayout.h"
#include "VenueLayout.h"

namespace Perihelion::MountMeshes
{
	namespace
	{
		/**
		 * How thick a laser projector's base plate is, metres.
		 */
		constexpr double LaserBaseThickness = 0.08;

		/**
		 * What hangs a laser projector's base plate from the bottom chords of the truss over it, one of the standard
		 * section: a half coupler round a chord near each of the plate's corners, bolted down through the plate, and a
		 * safety wire from an eye on the plate round the rear chord.
		 */
		void LaserHanger(FPlanModel& Model, const FVector& Base, const VenueLayout::FHangBar& Bar)
		{
			const VenueLayout::FTrussSection Section = VenueLayout::TrussSection(VenueLayout::ETrussSection::Standard);
			const double ChordY = Bar.Height - Section.Height / 2.0;
			const double Top = Base.Y + LaserBaseThickness / 2.0;
			const double Under = Base.Y - LaserBaseThickness / 2.0;

			for (const double Across : {-1.0, 1.0})
			{
				for (const double Chord : {-1.0, 1.0})
				{
					// The coupler's band round the chord, its foot on the plate, the bolt through both with its nut
					// under the plate, and the wing bolt that closes the band on the chord's outer side.
					const FVector OnChord(Base.X + 0.25 * Across, ChordY, Bar.Z + Chord * Section.Depth / 2.0);
					Model.Drum(OnChord, FVector::XAxisVector, Section.ChordRadius + 0.01, 0.05, 0.003, 0);
					Model.Block(FVector(OnChord.X, (Top + ChordY - Section.ChordRadius) / 2.0, OnChord.Z), FVector(0.05, ChordY - Section.ChordRadius - Top + 0.004, 0.058), 0.002, 0);
					Model.Drum(FVector(OnChord.X, Under - 0.0015, OnChord.Z), FVector::YAxisVector, 0.018, 0.003, 0.001, 0);
					Model.Drum(FVector(OnChord.X, Under - 0.009, OnChord.Z), FVector::YAxisVector, 0.011, 0.012, 0.002, 0);
					Model.Rod(FVector(OnChord.X, Under, OnChord.Z), FVector(OnChord.X, Under - 0.024, OnChord.Z), 0.006, 0);

					const FVector Closing = OnChord + FVector(0.0, 0.0, Chord * (Section.ChordRadius + 0.022));
					Model.Block(Closing, FVector(0.03, 0.03, 0.036), 0.003, 0);
					Model.Rod(Closing - FVector(0.0, 0.05, 0.0), Closing + FVector(0.0, 0.03, 0.0), 0.006, 0);
					Model.Block(Closing - FVector(0.0, 0.052, 0.0), FVector(0.042, 0.014, 0.005), 0.002, 0);
				}
			}

			const double WireX = Base.X + 0.34;
			const double RearZ = Bar.Z - Section.Depth / 2.0;
			const double Round = Section.ChordRadius + 0.006;
			Model.Ring(FVector(WireX, Top + 0.012, RearZ + 0.1), FVector::XAxisVector, 0.014, 0.0035, 0);
			Model.Cable({FVector(WireX, Top + 0.02, RearZ + 0.1), FVector(WireX, ChordY + 0.01, RearZ + Round + 0.004), FVector(WireX, ChordY + Round, RearZ), FVector(WireX, ChordY, RearZ - Round), FVector(WireX, ChordY - Round - 0.004, RearZ),
							FVector(WireX, Top + 0.016, RearZ + 0.09)},
				0.004, 0);
		}

		/**
		 * The 2 cm steel plate a gap column's mast stands on, its corners bolted down to the deck through washers.
		 */
		void FootPlate(FPlanModel& Model, const FVector& Foot)
		{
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

		/**
		 * A head's shelf, a welded frame: four box rails as deep as the shelf, a 6 mm deck plate on them, and two
		 * braces from under its front half to the mast, each ending in a plate bolted to the mast's face.
		 */
		void HeadShelf(FPlanModel& Model, const PropsLayout::FHeadShelf& Shelf)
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

		/**
		 * The bracket from a gap projector's base plate back to its column's mast: two box arms under the plate, a
		 * diagonal strut under each, and a plate bolted to the mast's face.
		 */
		void GapBracket(FPlanModel& Model, const FLaserProjector& Projector, const FVector& Base)
		{
			const double MastFace = Projector.Housing.Z - PropsLayout::ColumnMastSetBack() + VenueLayout::TrussSection(VenueLayout::ETrussSection::Tower).Depth / 2.0;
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

		/**
		 * The cantilever that carries a wing projector's base plate from the inner chords of a ladder's mast, clear of
		 * the ladder's fixtures: an upper arm and a lower brace a side.
		 */
		void WingCantilever(FPlanModel& Model, const VenueLayout::FTrussSection& Mast, const FVector& Base)
		{
			const double ChordX = FMath::Sign(Base.X) * (RigLayout::LadderX - Mast.Height / 2.0);

			for (const double Face : {-1.0, 1.0})
			{
				const FVector Tip(Base.X, Base.Y, Base.Z + 0.22 * Face);
				const double ChordZ = PropsLayout::LadderMastZ + Mast.Depth / 2.0 * Face;
				Model.Rod(FVector(ChordX, Base.Y, ChordZ), Tip, 0.039, 0);
				Model.Rod(FVector(ChordX, Base.Y - 0.68, ChordZ), Tip, 0.028, 0);
			}
		}
	}

	FPlanModel Rigging()
	{
		using PropsLayout::LadderMastZ;
		using VenueLayout::DeckTop;

		// A mast's chords: the standard section stood upright, its height across the stage and its depth along it.
		const VenueLayout::FTrussSection Mast = VenueLayout::TrussSection(VenueLayout::ETrussSection::Standard);
		FPlanModel Model = FPlanModel::ForProp();

		for (const double Side : {-1.0, 1.0})
		{
			const double X = Side * RigLayout::LadderX;
			Model.Block(FVector(X, DeckTop + 0.14 / 2.0, LadderMastZ), FVector(1.42, 0.14, 1.48), 0.028, 0);

			for (const double Face : {-1.0, 1.0})
			{
				Model.Rod(FVector(X + Face * 0.61, DeckTop + 0.08, LadderMastZ), FVector(X + Face * Mast.Height / 2.0, 3.33, LadderMastZ + Mast.Depth / 2.0), 0.047, 0);
			}
		}

		for (const PropsLayout::FTrussPlacement& Column : PropsLayout::MountTrusses())
		{
			if (Column.Type.Section == VenueLayout::ETrussSection::Tower)
			{
				FootPlate(Model, FVector(Column.Placement.GetTranslation().X, DeckTop, Column.Placement.GetTranslation().Z));
			}
		}

		for (const PropsLayout::FHeadShelf& Shelf : PropsLayout::HeadShelves())
		{
			HeadShelf(Model, Shelf);
		}

		for (const FLaserProjector& Projector : RigLayout::LaserProjectors())
		{
			const FVector Base = PropsLayout::LaserBase(Projector);
			const ELaserBank Bank = Projector.Bank;

			if (Bank == ELaserBank::Low)
			{
				Model.Block(FVector(Base.X, DeckTop + 0.133 / 2.0, Base.Z), FVector(1.02, 0.133, 0.98), 0.02, 0);
			}
			else if (Bank == ELaserBank::Gaps)
			{
				GapBracket(Model, Projector, Base);
			}
			else if (Bank == ELaserBank::Wing)
			{
				WingCantilever(Model, Mast, Base);
			}
			else if (Bank == ELaserBank::Upper)
			{
				LaserHanger(Model, Base, VenueLayout::HangBars().Last());
			}

			Model.Block(Base, FVector(0.742, LaserBaseThickness, 0.632), 0.013, 0);
			const double TowardHousing = FMath::Sign(Projector.Housing.Y - Base.Y);

			for (const double Face : {-1.0, 1.0})
			{
				Model.Drum(Base + FVector(0.202 * Face, 0.048 * TowardHousing, 0.0), FVector::YAxisVector, 0.024, 0.051, 0.004, 0);
			}
		}

		return Model;
	}
}
