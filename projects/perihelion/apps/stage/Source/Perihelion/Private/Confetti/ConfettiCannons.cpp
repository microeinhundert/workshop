#include "ConfettiCannons.h"

#include "ConfettiFall.h"
#include "VenueLayout.h"

namespace Perihelion::ConfettiCannons
{
	namespace
	{
		/**
		 * The roof's trusses the cannons hang on, counted from the one furthest upstage: over the stage's lip, and over
		 * the front and the middle of the audience's first half.
		 */
		constexpr int32 TrussRows[] = {2, 3, 4};

		/**
		 * How far off the centre line they hang: a throw apart, so the clouds of a row meet.
		 */
		constexpr double Slots[] = {-21.0, -7.0, 7.0, 21.0};
	}

	TConstArrayView<FVector> Cannons()
	{
		static const TArray<FVector> All = [] {
			const double Chord = VenueLayout::RoofHeight - VenueLayout::TrussSection(VenueLayout::ETrussSection::Standard).Height / 2.0;
			TArray<FVector> Hung;

			for (const int32 Row : TrussRows)
			{
				for (const double Slot : Slots)
				{
					Hung.Add(FVector(Slot, Chord, VenueLayout::FirstRoofTrussZ + VenueLayout::RoofTrussSpacing * Row));
				}
			}

			checkf(Hung.Num() == CannonCount, TEXT("Every row of cannons has as many."));
			return Hung;
		}();

		return All;
	}

	FBarrel BarrelOf(const double Side)
	{
		const double Splay = FMath::DegreesToRadians(Side * SplayDegrees);
		const double Dip = FMath::DegreesToRadians(DipDegrees);
		const FVector Aim(FMath::Sin(Splay) * FMath::Cos(Dip), -FMath::Sin(Dip), FMath::Cos(Splay) * FMath::Cos(Dip));

		return {.Muzzle = FVector(Side * BarrelOffset, -DropUnderChord, 0.0) + MuzzleAhead * Aim, .Aim = Aim};
	}

	TConstArrayView<FBarrel> Barrels()
	{
		static const TArray<FBarrel> All = [] {
			TArray<FBarrel> Aimed;

			for (const FVector& Hang : Cannons())
			{
				for (const double Side : {-1.0, 1.0})
				{
					const FBarrel Barrel = BarrelOf(Side);
					Aimed.Add({.Muzzle = Hang + Barrel.Muzzle, .Aim = Barrel.Aim});
				}
			}

			return Aimed;
		}();
		static_assert(CannonCount * BarrelCount == ConfettiLayout::ConfettiBarrels, "The shaders count the barrels as they hang.");

		return All;
	}
}
