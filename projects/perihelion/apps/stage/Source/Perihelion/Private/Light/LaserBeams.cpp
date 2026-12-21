#include "LaserBeams.h"

#include "Backdrop.h"
#include "VenueLayout.h"

namespace Perihelion::LaserBeams
{
	namespace
	{
		/** The luminous efficacy of light at the eye's peak sensitivity, lumens a watt: the photopic curve's scale (the candela's definition). */
		constexpr double LumensPerWatt = 683.002;

		/** How far apart the projectors' passes start, as a share of the longest offset: the golden ratio's fraction, so no two projectors run in step. */
		constexpr double PhaseStep = 0.6180339887498949;

		/** The longest offset between two projectors' passes, seconds: longer than any pass. */
		constexpr double LongestPhaseSeconds = 0.02;

		/** The distance along a ray to a plane it moves toward, or none where it moves along or away from it. */
		TOptional<double> ToPlane(const double Origin, const double Direction, const double Plane)
		{
			if (FMath::IsNearlyZero(Direction) || (Plane - Origin) / Direction <= 0.0)
			{
				return {};
			}

			return (Plane - Origin) / Direction;
		}

		/**
		 * Linear sRGB (Rec. 709 primaries, D65 white) for a CIE XYZ colour, keeping its luminance: a spectral line lies outside the gamut, so a colour with a negative channel is moved toward the
		 * grey of its luminance until its lowest channel is 0, the most saturated colour of its luminance the screen shows.
		 */
		FLinearColor FromXyz(const double X, const double Y, const double Z)
		{
			const double Red = 3.2404542 * X - 1.5371385 * Y - 0.4985314 * Z;
			const double Green = -0.9692660 * X + 1.8760108 * Y + 0.0415560 * Z;
			const double Blue = 0.0556434 * X - 0.2040259 * Y + 1.0572252 * Z;
			const double Lowest = FMath::Min3(Red, Green, Blue);
			const double Toward = Lowest < 0.0 && Y > 0.0 ? Y / (Y - Lowest) : 1.0;

			return FLinearColor(static_cast<float>(Y + (Red - Y) * Toward), static_cast<float>(Y + (Green - Y) * Toward), static_cast<float>(Y + (Blue - Y) * Toward));
		}

		/** The floor's height under a point of the hall, metres: level up to the rake, then rising toward the back wall. */
		double FloorUnder(const double Z)
		{
			return Z < VenueLayout::RakeStart ? 0.0 : (Z - VenueLayout::RakeStart) * VenueLayout::RakeSlope;
		}

		/** Whether a projector of the gap columns is its column's upper one. */
		bool IsUpper(const FLaserProjector& Projector)
		{
			return (Projector.Index - ReferenceLaserProjectorCount) % Backdrop::ColumnProjectors == 1;
		}

		/** The points a jump of an angle takes, blanked: the scanners' travel, growing with the root of the angle, and their settling; none where the next ray is where the last was. */
		double JumpPoints(const double Degrees)
		{
			return Degrees <= 0.0 ? 0.0 : Personality.RatedJumpPoints * FMath::Sqrt(Degrees / Personality.RatedStepDegrees) + Personality.SettlePoints;
		}

		/** The angle the scanners travel between two rays, degrees: the two mirrors move at once, so the larger of the two turns. */
		double Separation(const FLaserBeam& From, const FLaserBeam& To)
		{
			return FMath::Max(FMath::Abs(To.Pan - From.Pan), FMath::Abs(To.Tilt - From.Tilt));
		}

		/** The seconds of the exposure ending at a moment that fall in a ray's dwells, which start at `DwellStart` and every pass after. */
		double ExposedSeconds(const double DwellStart, const double Dwell, const double Pass, const double ExposureEnd)
		{
			if (Dwell >= Pass)
			{
				return ExposureSeconds;
			}

			const double From = ExposureEnd - ExposureSeconds - DwellStart;
			double Exposed = 0.0;

			for (double PassStart = FMath::FloorToDouble(From / Pass) * Pass; PassStart < From + ExposureSeconds; PassStart += Pass)
			{
				Exposed += FMath::Max(0.0, FMath::Min(From + ExposureSeconds, PassStart + Dwell) - FMath::Max(From, PassStart));
			}

			return Exposed;
		}

		/** Whether a projector draws a ray: lit and within its scan field. */
		bool IsDrawn(const FLaserProjector& Projector, const FLaserBeam& Beam)
		{
			return Beam.Level >= DarkLevel && IsInScan(Projector, Beam);
		}

		/** A projector's pass in a frame, with where each drawn ray's dwell starts in it, seconds, in `Starts` (one per ray of the projector, 0 for one not drawn). */
		FScan ScanWithStarts(const FShowFrame& Frame, const FLaserProjector& Projector, const TArrayView<double> Starts)
		{
			const double PointSeconds = 1.0 / Personality.PointsPerSecond;
			const double Dwell = Personality.DwellPoints * PointSeconds;
			const FLaserBeam* Last = nullptr;
			const FLaserBeam* First = nullptr;
			FScan Scan;

			for (int32 Ray = 0; Ray < Projector.Beams; ++Ray)
			{
				const FLaserBeam& Beam = Frame.LaserBeams[Projector.FirstBeam + Ray];
				Starts[Ray] = 0.0;

				if (!IsDrawn(Projector, Beam))
				{
					continue;
				}

				Scan.PassSeconds += Last ? JumpPoints(Separation(*Last, Beam)) * PointSeconds : 0.0;
				Starts[Ray] = Scan.PassSeconds;
				Scan.PassSeconds += Dwell;
				First = First ? First : &Beam;
				Last = &Beam;
				++Scan.Drawn;
			}

			// The jump back from the last ray to the first closes the pass.
			if (Scan.Drawn > 1)
			{
				Scan.PassSeconds += JumpPoints(Separation(*Last, *First)) * PointSeconds;
			}

			Scan.OnShare = Scan.Drawn == 0 ? 0.0 : Scan.Drawn * Dwell / Scan.PassSeconds;

			return Scan;
		}

		/** The rays of one projector as drawn, into its slice of the lines. */
		void ProjectorLines(const FShowFrame& Frame, const FLaserProjector& Projector, const TArrayView<FBeamLine> Lines)
		{
			TArray<double, TInlineAllocator<MaximumLaserBeams>> Starts;
			Starts.SetNumZeroed(Projector.Beams);
			const FScan Scan = ScanWithStarts(Frame, Projector, Starts);
			const double Dwell = Personality.DwellPoints / Personality.PointsPerSecond;
			const double Phase = FMath::Frac(Projector.Index * PhaseStep) * LongestPhaseSeconds;
			const FLinearColor Drawn = DrawnFlux(Frame.Lasers[Projector.Index].Color);

			for (int32 Ray = 0; Ray < Projector.Beams; ++Ray)
			{
				const FLaserBeam& Beam = Frame.LaserBeams[Projector.FirstBeam + Ray];
				const FVector Along = Direction(Beam);
				const double Reach = ReachInHall(Projector.Aperture, Along);

				FBeamLine& Line = Lines[Ray];
				Line = FBeamLine();
				Line.Start = Projector.Aperture;
				Line.End = Projector.Aperture + Reach * Along;

				if (Beam.Level < DarkLevel)
				{
					continue;
				}

				if (!IsInScan(Projector, Beam))
				{
					Line.Dark = EBeamDark::OutOfScan;
					continue;
				}

				if (const TOptional<double> Clearance = AudienceClearance(Line.Start, Line.End); Clearance && *Clearance < Personality.AudienceClearanceMetres)
				{
					Line.Dark = EBeamDark::Masked;
					continue;
				}

				const FLinearColor Peak = Drawn * static_cast<float>(Beam.Level);
				const double Exposed = ExposedSeconds(Phase + Starts[Ray], Dwell, Scan.PassSeconds, Frame.Show.Clock.Seconds);
				Line.Flux = Peak * static_cast<float>(Exposed / ExposureSeconds);
				Line.MeanFlux = Peak * static_cast<float>(Scan.OnShare / Scan.Drawn);
				Line.bIsLit = Exposed > 0.0;
				Line.Dark = Line.bIsLit ? EBeamDark::None : EBeamDark::Unlit;
			}
		}

		/** The projector a beam belongs to. */
		const FLaserProjector& ProjectorOf(const int32 Index)
		{
			const FLaserProjector* const Projector = RigLayout::LaserProjectors().FindByPredicate([Index](const FLaserProjector& Each) {
				return Index >= Each.FirstBeam && Index < Each.FirstBeam + Each.Beams;
			});
			check(Projector);

			return *Projector;
		}
	}

	FScanAim AimOf(const FLaserProjector& Projector)
	{
		// The middle of each bank's looks, over every pattern and cue at every phase (bearings toward the centre line negative).
		switch (Projector.Bank)
		{
			case ELaserBank::Low:
				return {.Bearing = -19.2, .Elevation = 15.3};
			case ELaserBank::Wing:
				return {.Bearing = -28.4, .Elevation = 4.6};
			case ELaserBank::Upper:
				return {.Bearing = -18.4, .Elevation = -12.4};
			case ELaserBank::Gaps:
				return IsUpper(Projector) ? FScanAim{.Bearing = -10.3, .Elevation = 9.2} : FScanAim{.Bearing = 0.0, .Elevation = 5.0};
		}

		return {};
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

	FLinearColor DrawnFlux(const FLinearColor& Channels)
	{
		const float Modulations[] = {Channels.R, Channels.G, Channels.B};
		double X = 0.0;
		double Y = 0.0;
		double Z = 0.0;

		for (int32 Line = 0; Line < UE_ARRAY_COUNT(Modulations); ++Line)
		{
			const FLaserLine& Diode = Personality.Lines[Line];
			const double Lumens = FMath::Clamp(static_cast<double>(Modulations[Line]), 0.0, 1.0) * Diode.Watts * LumensPerWatt;
			X += Lumens * Diode.X;
			Y += Lumens * Diode.Y;
			Z += Lumens * Diode.Z;
		}

		return FromXyz(X, Y, Z);
	}

	bool IsInScan(const FLaserProjector& Projector, const FLaserBeam& Beam)
	{
		const FScanAim Aim = AimOf(Projector);
		const double Half = Personality.ScanDegrees / 2.0;

		return FMath::Abs(Beam.Pan - Projector.Side * Aim.Bearing) <= Half && FMath::Abs(Beam.Tilt - Aim.Elevation) <= Half;
	}

	TOptional<double> AudienceClearance(const FVector& Start, const FVector& End)
	{
		using namespace VenueLayout;

		TOptional<double> Least;
		const auto Over = [&Least, &Start, &End](const double Along) {
			const FVector Point = FMath::Lerp(Start, End, Along);

			if (Point.Z >= ApronEdge && FMath::Abs(Point.X) <= SideWall)
			{
				const double Height = Point.Y - FloorUnder(Point.Z);
				Least = Least ? FMath::Min(*Least, Height) : Height;
			}
		};

		// The height over the floor runs straight between the line's ends and where it crosses the apron's edge or the rake's foot, so its least is at one of them.
		Over(0.0);
		Over(1.0);

		for (const double Plane : {ApronEdge, RakeStart})
		{
			if (Start.Z != End.Z)
			{
				const double Along = (Plane - Start.Z) / (End.Z - Start.Z);

				if (Along > 0.0 && Along < 1.0)
				{
					Over(Along);
				}
			}
		}

		return Least;
	}

	FScan ScanOf(const FShowFrame& Frame, const FLaserProjector& Projector)
	{
		TArray<double, TInlineAllocator<MaximumLaserBeams>> Starts;
		Starts.SetNumZeroed(Projector.Beams);

		return ScanWithStarts(Frame, Projector, Starts);
	}

	void LinesOf(const FShowFrame& Frame, const TArrayView<FBeamLine> Lines)
	{
		check(Lines.Num() == LaserBeamCount);

		for (const FLaserProjector& Projector : RigLayout::LaserProjectors())
		{
			ProjectorLines(Frame, Projector, Lines.Slice(Projector.FirstBeam, Projector.Beams));
		}
	}

	FBeamLine LineOf(const FShowFrame& Frame, const int32 Index)
	{
		const FLaserProjector& Projector = ProjectorOf(Index);
		TArray<FBeamLine, TInlineAllocator<MaximumLaserBeams>> Lines;
		Lines.SetNum(Projector.Beams);
		ProjectorLines(Frame, Projector, Lines);

		return Lines[Index - Projector.FirstBeam];
	}
}
