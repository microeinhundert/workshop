#include "LaserBeams.h"

#include "VenueLayout.h"

namespace Perihelion::LaserBeams
{
	namespace
	{
		/** The distance along a ray to a plane it moves toward, or none where it moves along or away from it. */
		TOptional<double> ToPlane(const double Origin, const double Direction, const double Plane)
		{
			if (FMath::IsNearlyZero(Direction) || (Plane - Origin) / Direction <= 0.0)
			{
				return {};
			}

			return (Plane - Origin) / Direction;
		}
	}

	FVector Direction(const FLaserBeam& Beam)
	{
		const double Pan = FMath::DegreesToRadians(Beam.Pan);
		const double Tilt = FMath::DegreesToRadians(Beam.Tilt);

		return FVector(FMath::Sin(Pan) * FMath::Cos(Tilt), FMath::Sin(Tilt), FMath::Cos(Pan) * FMath::Cos(Tilt));
	}

	double ReachInHall(const FVector& Origin, const FVector& Direction)
	{
		using namespace VenueLayout;

		double Reach = TNumericLimits<double>::Max();
		const auto Nearer = [&Reach](const TOptional<double> Distance) {
			if (Distance)
			{
				Reach = FMath::Min(Reach, *Distance);
			}
		};

		Nearer(ToPlane(Origin.X, Direction.X, -SideWall));
		Nearer(ToPlane(Origin.X, Direction.X, SideWall));
		Nearer(ToPlane(Origin.Y, Direction.Y, CeilingHeight));
		Nearer(ToPlane(Origin.Z, Direction.Z, BackWall));
		Nearer(ToPlane(Origin.Z, Direction.Z, UpstageEnd));

		// The floor, level up to the rake, then the rake rising toward the back wall.
		if (const TOptional<double> Floor = ToPlane(Origin.Y, Direction.Y, 0.0); Floor && Origin.Z + *Floor * Direction.Z < RakeStart)
		{
			Nearer(Floor);
		}

		const double Closing = Direction.Y - Direction.Z * RakeSlope;

		if (Closing < 0.0)
		{
			const double Rake = ((Origin.Z - RakeStart) * RakeSlope - Origin.Y) / Closing;

			if (Rake > 0.0 && Origin.Z + Rake * Direction.Z >= RakeStart)
			{
				Nearer(Rake);
			}
		}

		// The LED wall and its wings, each a face in a plane across the stage.
		for (const FPanel& Screen : FramedScreens())
		{
			if (const TOptional<double> Face = ToPlane(Origin.Z, Direction.Z, Screen.Centre.Z))
			{
				const FVector Hit = Origin + *Face * Direction;

				if (FMath::Abs(Hit.X - Screen.Centre.X) <= Screen.Width / 2.0 && FMath::Abs(Hit.Y - Screen.Centre.Y) <= Screen.Height / 2.0)
				{
					Nearer(Face);
				}
			}
		}

		// The stage platform's deck, for a beam leaving above it.
		if (const TOptional<double> Deck = ToPlane(Origin.Y, Direction.Y, DeckTop))
		{
			const FVector Hit = Origin + *Deck * Direction;

			if (FMath::Abs(Hit.X) <= PlatformWidth / 2.0 && FMath::Abs(Hit.Z - PlatformCentreZ) <= PlatformDepth / 2.0)
			{
				Nearer(Deck);
			}
		}

		return Reach;
	}

	FBeamLine LineOf(const FShowFrame& Frame, const int32 Index)
	{
		const TConstArrayView<FLaserProjector> Projectors = RigLayout::LaserProjectors();
		const FLaserProjector* const Projector = Projectors.FindByPredicate([Index](const FLaserProjector& Each) {
			return Index >= Each.FirstBeam && Index < Each.FirstBeam + Each.Beams;
		});
		check(Projector);

		const FLaserBeam& Beam = Frame.LaserBeams[Index];
		const FVector Along = Direction(Beam);

		FBeamLine Line;
		Line.bIsLit = Beam.Level >= DarkLevel;
		Line.Start = Projector->Aperture;
		Line.End = Projector->Aperture + ReachInHall(Projector->Aperture, Along) * Along;
		Line.Flux = Line.bIsLit ? Frame.Lasers[Projector->Index].Color.CopyWithNewOpacity(1.0f) * FLinearColor(FVector3f(static_cast<float>(BeamFlux * Beam.Level))) : FLinearColor::Black;

		return Line;
	}
}
