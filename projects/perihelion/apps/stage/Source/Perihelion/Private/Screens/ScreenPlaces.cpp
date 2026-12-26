#include "Screens/ScreenPlaces.h"

#include "ScreenAtlas.h"

namespace Perihelion::ScreenPlaces
{
	namespace
	{
		/**
		 * The area a place answers for, m². With more to a place, a thin line that runs over the screens lights a place
		 * and leaves it again by itself, and the room's light flashes where the picture's does not. Against the
		 * picture at its full resolution, this much misses none of the show's flashes and adds about one in a run of
		 * it.
		 */
		constexpr double PlaceArea = 1.5;

		/**
		 * How far one face's places lie along it from those of the face before it, a share of their spacing, so faces
		 * that show one window onto the canvas take it at places of their own: the plastic number's inverse, whose
		 * multiples keep clear of each other.
		 */
		constexpr double FaceStep = 0.754878;

		/**
		 * How far a place lies across its face from the one before it, a share of the face: the golden ratio's, which
		 * spreads any number of places evenly in every direction.
		 */
		constexpr double PlaceStep = 0.618034;

		/**
		 * The places of every face. On each they stand evenly along its longer side and run on across it.
		 */
		TArray<FScreenPlace> Spread()
		{
			const TConstArrayView<ScreenAtlas::FFace> Faces = ScreenAtlas::Faces();
			double WholeArea = 0.0;

			for (const ScreenAtlas::FFace& Face : Faces)
			{
				WholeArea += Face.Panel.Width * Face.Panel.Height;
			}

			TArray<FScreenPlace> Places;

			for (int32 Index = 0; Index < Faces.Num(); ++Index)
			{
				const VenueLayout::FPanel& Panel = Faces[Index].Panel;
				const double Area = Panel.Width * Panel.Height;
				const int32 Count = FMath::Max(FMath::RoundToInt32(Area / PlaceArea), 1);

				for (int32 Place = 0; Place < Count; ++Place)
				{
					const double Along = (Place + FMath::Frac(Index * FaceStep)) / Count;
					const double Across = FMath::Frac(0.5 + Places.Num() * PlaceStep);
					const FVector2D Share = Panel.Width > Panel.Height ? FVector2D(Along, Across) : FVector2D(Across, Along);
					Places.Add({.Face = Index, .Within = 2.0 * Share - FVector2D::UnitVector, .Share = Area / WholeArea / Count});
				}
			}

			return Places;
		}
	}

	TConstArrayView<FScreenPlace> All()
	{
		static const TArray<FScreenPlace> Places = Spread();

		return Places;
	}
}
