#include "Screens/ScreenPlaces.h"

#include "ScreenAtlas.h"

namespace Perihelion::ScreenPlaces
{
	namespace
	{
		/**
		 * About how many places there are, as far as no face goes without one.
		 */
		constexpr int32 About = 420;

		/**
		 * How far up a face each place lies from the one before it on the way across, as a part of its height: by the
		 * golden ratio, which spreads any number of them evenly.
		 */
		constexpr double Step = 0.6180339887498949;

		/**
		 * A face's area, square metres.
		 */
		double AreaOf(const ScreenAtlas::FFace& Face)
		{
			return Face.Panel.Width * Face.Panel.Height;
		}

		/**
		 * Spreads the places.
		 */
		TArray<FScreenPlace> Spread()
		{
			const TConstArrayView<ScreenAtlas::FFace> Faces = ScreenAtlas::Faces();
			double Area = 0.0;

			for (const ScreenAtlas::FFace& Face : Faces)
			{
				Area += AreaOf(Face);
			}

			TArray<FScreenPlace> Places;

			for (int32 Face = 0; Face < Faces.Num(); ++Face)
			{
				const double Share = AreaOf(Faces[Face]) / Area;
				const int32 Count = FMath::Max(FMath::RoundToInt32(About * Share), 1);

				for (int32 Place = 0; Place < Count; ++Place)
				{
					const FVector2D Along((Place + 0.5) / Count, FMath::Frac(0.5 + Place * Step));
					Places.Add({.Face = Face, .Within = 2.0 * Along - FVector2D::UnitVector, .Share = Share / Count});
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
