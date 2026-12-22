#include "LaserBeams.h"

#include "Backdrop.h"
#include "RigSolids.h"
#include "VenueLayout.h"

namespace Perihelion::LaserBeams
{
	namespace
	{
		/** The luminous efficacy of light at the eye's peak sensitivity, lumens a watt: the photopic curve's scale (the candela's definition). */
		constexpr double LumensPerWatt = 683.002;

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

		/**
		 * The angle the scanners travel between two points of the field, degrees: the two mirrors move at once, so the larger of the two
		 * turns.
		 */
		double Travel(const FVector2D& From, const FVector2D& To)
		{
			return FMath::Max(FMath::Abs(To.X - From.X), FMath::Abs(To.Y - From.Y));
		}

		/**
		 * The points a jump between two points of the field takes, blanked: the scanners' travel, growing with the root of the angle, and
		 * their settling; none where they do not move.
		 */
		double JumpPoints(const FVector2D& From, const FVector2D& To)
		{
			const double Degrees = Travel(From, To);

			return FMath::IsNearlyZero(Degrees) ? 0.0 : Personality.RatedJumpPoints * FMath::Sqrt(Degrees / Personality.RatedStepDegrees) + Personality.SettlePoints;
		}

		/**
		 * A point of a look's figure in the scan field, degrees off the projector's axis, by how far along the figure it lies, 0 to 1.
		 */
		FVector2D PointAt(const FLaserState& Look, const double Along)
		{
			const double Phase = FMath::DegreesToRadians(Look.Phase);
			FVector2D Point;

			switch (Look.Pattern)
			{
				case ELaserPattern::Line:
				{
					Point = FVector2D((Along - 0.5) * Look.Width, Look.Height / 2.0 * FMath::Sin(UE_DOUBLE_TWO_PI * WavesPerLine * Along + Phase));
					break;
				}
				case ELaserPattern::Circle:
				{
					const double Around = UE_DOUBLE_TWO_PI * Along + Phase;
					Point = FVector2D(Look.Width / 2.0 * FMath::Cos(Around), Look.Height / 2.0 * FMath::Sin(Around));
					break;
				}
			}

			return FVector2D(Look.Pan, Look.Tilt) + Point.GetRotated(Look.Roll);
		}

		/**
		 * Whether a point along a look's figure is in its lit stretch: on a line the stretch runs along with the phase, a circle carries it
		 * round as it turns.
		 */
		bool IsFilled(const FLaserState& Look, const double Along)
		{
			const double Start = Look.Pattern == ELaserPattern::Line ? Look.Phase / 360.0 : 0.0;

			return Look.Fill >= 1.0 || FMath::Frac(Along - Start) < Look.Fill;
		}

		/**
		 * A pass being drawn: its stretches with their time still in points, and where the scanners stand.
		 */
		struct FPass
		{
			FScan Scan;
			double Points = 0.0;

			/**
			 * Draws a stretch, blanked on the way to it where the scanners stand elsewhere.
			 */
			void Draw(const FStretch& Stretch)
			{
				Points += (Scan.Stretches.IsEmpty() ? 0.0 : JumpPoints(Scan.Stretches.Last().To, Stretch.From)) + Stretch.Share;
				Scan.Stretches.Add(Stretch);
			}

			/**
			 * Jumps back to the start, which closes the pass, and turns every stretch's points into its share of it.
			 */
			FScan Close() &&
			{
				if (!Scan.Stretches.IsEmpty())
				{
					Points += JumpPoints(Scan.Stretches.Last().To, Scan.Stretches[0].From);
				}

				for (FStretch& Stretch : Scan.Stretches)
				{
					Stretch.Share /= Points;
				}

				Scan.PassSeconds = Points / Personality.PointsPerSecond;

				return MoveTemp(Scan);
			}
		};

		/**
		 * A figure drawn as beams: the controller dwells on each and blanks the way to the next.
		 */
		FScan DrawBeams(const FLaserState& Look)
		{
			const int32 Beams = FMath::Min(Look.Beams, MaximumBeams);
			FPass Pass;

			for (int32 Beam = 0; Beam < Beams; ++Beam)
			{
				// A line's beams stand at its ends and evenly between them, a circle's evenly round it.
				const double Spacing = Look.Pattern == ELaserPattern::Line ? Beams - 1.0 : Beams;
				const FVector2D Point = PointAt(Look, Beams == 1 ? 0.5 : Beam / Spacing);

				if (IsFilled(Look, (Beam + 0.5) / Beams) && IsInField(Point))
				{
					Pass.Draw({.From = Point, .To = Point, .Share = Personality.DwellPoints});
				}
			}

			return MoveTemp(Pass).Close();
		}

		/**
		 * A figure scanned whole: every lit run of it unbroken, the beam held where the run starts and where it ends, and a circle that is
		 * lit all round without a start or an end.
		 */
		FScan DrawWhole(const FLaserState& Look)
		{
			const bool bIsFlat = Look.Pattern == ELaserPattern::Line && Look.Height == 0.0;
			const int32 Steps = bIsFlat ? FMath::Clamp(FMath::CeilToInt32(Look.Width / StretchDegrees - UE_DOUBLE_KINDA_SMALL_NUMBER), 1, MaximumSteps) : MaximumSteps;
			const auto IsLit = [&Look, Steps](const int32 Step) {
				return Step >= 0 && Step < Steps && IsFilled(Look, (Step + 0.5) / Steps) && IsInField(PointAt(Look, static_cast<double>(Step) / Steps)) && IsInField(PointAt(Look, (Step + 1.0) / Steps));
			};

			int32 Lit = 0;

			for (int32 Step = 0; Step < Steps; ++Step)
			{
				Lit += IsLit(Step) ? 1 : 0;
			}

			const bool bIsClosed = Look.Pattern == ELaserPattern::Circle && Lit == Steps;
			double Along = 0.0;
			FPass Pass;

			for (int32 Step = 0; Step < Steps; ++Step)
			{
				if (!IsLit(Step))
				{
					continue;
				}

				const FVector2D From = PointAt(Look, static_cast<double>(Step) / Steps);
				const FVector2D To = PointAt(Look, (Step + 1.0) / Steps);
				const double Points = FVector2D::Distance(From, To) * Personality.LinePointsPerDegree;

				if (!bIsClosed && !IsLit(Step - 1))
				{
					Pass.Draw({.From = From, .To = From, .Share = Personality.AnchorPoints, .FirstPoint = Along, .LastPoint = Along});
				}

				Pass.Draw({.From = From, .To = To, .Share = Points, .FirstPoint = Along, .LastPoint = Along + Points});
				Along += Points;

				if (!bIsClosed && !IsLit(Step + 1))
				{
					Pass.Draw({.From = To, .To = To, .Share = Personality.AnchorPoints, .FirstPoint = Along, .LastPoint = Along});
				}
			}

			return MoveTemp(Pass).Close();
		}

		/**
		 * One edge of a stretch of light in the hall.
		 */
		struct FEdge
		{
			/**
			 * Where it ends, metres.
			 */
			FVector End = FVector::ZeroVector;

			/**
			 * Where it would end with nothing of the rig in its way, metres.
			 */
			FVector InHall = FVector::ZeroVector;

			/**
			 * Whether the audience's safety zone lets it through.
			 */
			bool bIsClear = false;
		};

		/**
		 * How far round a camera a part of its zone reaches, metres, at a distance from the projector: the margin round
		 * the lens, and so many cells of the projector's attenuation map as they spread to there.
		 */
		double ZoneRadius(const double Distance, const double Cells)
		{
			return Personality.CameraMarginMetres + Distance * FMath::Tan(FMath::DegreesToRadians(Cells * Personality.ScanDegrees / Personality.ZoneMapCells));
		}

		/**
		 * What a projector's light may meet: the solids and the cameras that reach into the cone round its figure.
		 */
		class FObstacles
		{
		public:
			/**
			 * Keeps the solids and the cameras that reach into the cone of a half angle round the middle of a figure.
			 */
			FObstacles(const FRigSolids& Solids, const TConstArrayView<FVector> AllCameras, const FVector& InAperture, const FVector& Middle, const double HalfAngle) : Aperture(InAperture)
			{
				const double Sine = FMath::Sin(HalfAngle);
				const double Cosine = FMath::Cos(HalfAngle);

				// Inside the cone widened by the angle a sphere fills, whose sine is its radius over its distance: the
				// comparison is of cosines, by the rule for the cosine of a sum, since every projector looks at
				// everything.
				const auto Reaches = [Sine, Cosine, &Middle](const FVector& Away, const double Distance, const double Radius) {
					return Distance <= Radius || Away.Dot(Middle) >= Cosine * FMath::Sqrt(Distance * Distance - Radius * Radius) - Sine * Radius;
				};

				for (const FRigSolid& Solid : Solids.All())
				{
					const FVector Away = Solid.Centre - Aperture;
					const double Distance = Away.Size();
					const double Radius = Solid.HalfSize.Size();

					if (Reaches(Away, Distance, Radius))
					{
						Near.Add({.Solid = &Solid, .Away = Away, .Radius = Radius, .Outside = Distance * Distance - Radius * Radius});
					}
				}

				for (const FVector& Position : AllCameras)
				{
					const FVector Away = Position - Aperture;
					const double Distance = Away.Size();
					const FCamera Camera = {.Position = Position, .DarkWithin = ZoneRadius(Distance, Personality.ZoneDarkCells), .WholeFrom = ZoneRadius(Distance, Personality.ZoneDarkCells + Personality.ZoneFadeCells)};

					if (Reaches(Away, Distance, Camera.WholeFrom))
					{
						Cameras.Add(Camera);
					}
				}
			}

			/**
			 * The edge along a direction. The safety zone is judged by where the light would run with nothing of the rig in its way: the
			 * projector does not know where a batten hangs.
			 */
			FEdge EdgeAlong(const FVector& Along) const
			{
				const double InHall = ReachInHall(Aperture, Along);
				const TOptional<double> Clearance = AudienceClearance(Aperture, Aperture + InHall * Along);
				double Reach = InHall;

				for (const FNear& Candidate : Near)
				{
					// Most edges pass the sphere round a solid, or end before it, so only the few that do neither are turned into the solid's own axes.
					const double Nearest = Candidate.Away.Dot(Along);
					const bool bMeetsSphere = Candidate.Outside <= 0.0 || (Nearest > 0.0 && Nearest * Nearest >= Candidate.Outside);

					if (bMeetsSphere && Nearest - Candidate.Radius < Reach)
					{
						Reach = FMath::Min(Reach, Candidate.Solid->DistanceAlong(Aperture, Along).Get(Reach));
					}
				}

				return {.End = Aperture + Reach * Along, .InHall = Aperture + InHall * Along, .bIsClear = !Clearance || *Clearance >= Personality.AudienceClearanceMetres};
			}

			/**
			 * The share of the light between two edges that the cameras' zones let through, 0 to 1: none in a zone's
			 * dark middle, and more of it the farther out it passes, up to all of it past the zone. Judged as the
			 * audience's zone is, with nothing of the rig in its way.
			 */
			double SharePastCameras(const FEdge& From, const FEdge& To) const
			{
				double Share = 1.0;

				for (const FCamera& Camera : Cameras)
				{
					const bool bIsBeam = From.InHall == To.InHall;
					const FVector Closest = bIsBeam ? FMath::ClosestPointOnSegment(Camera.Position, Aperture, From.InHall) : FMath::ClosestPointOnTriangleToPoint(Camera.Position, Aperture, From.InHall, To.InHall);
					Share = FMath::Min(Share, FMath::SmoothStep(Camera.DarkWithin, Camera.WholeFrom, FVector::Distance(Camera.Position, Closest)));
				}

				return Share;
			}

		private:
			/**
			 * A camera with the zone round it as the aperture has it.
			 */
			struct FCamera
			{
				/**
				 * Where it stands, metres.
				 */
				FVector Position = FVector::ZeroVector;

				/**
				 * How near it no light passes, metres.
				 */
				double DarkWithin = 0.0;

				/**
				 * From how far off on all of the light passes, metres.
				 */
				double WholeFrom = 0.0;
			};

			/**
			 * A solid with the sphere round it as the aperture has it: where its centre lies, its radius, and the square of how far off the
			 * sphere is along a line that touches it, negative where the aperture is inside it.
			 */
			struct FNear
			{
				const FRigSolid* Solid = nullptr;
				FVector Away = FVector::ZeroVector;
				double Radius = 0.0;
				double Outside = 0.0;
			};

			FVector Aperture;
			TArray<FNear, TInlineAllocator<64>> Near;

			/**
			 * The cameras whose zones reach into the cone.
			 */
			TArray<FCamera, TInlineAllocator<ViewCount>> Cameras;
		};

		/**
		 * One projector's stretches of light, added to the lines.
		 */
		void AddLines(const FLaserProjector& Projector, const FLaserState& Look, const FRigSolids& Solids, const TConstArrayView<FVector> Cameras, TArray<FBeamLine>& Lines)
		{
			const FScan Scan = ScanOf(Look);
			const FVector Aperture = Projector.Aperture();
			const FVector Middle = Direction(Projector, FVector2D(Look.Pan, Look.Tilt));
			double Widest = 1.0;

			for (const FStretch& Stretch : Scan.Stretches)
			{
				Widest = FMath::Min(Widest, Middle.Dot(Direction(Projector, Stretch.To)));
			}

			const FObstacles Obstacles(Solids, Cameras, Aperture, Middle, FMath::Acos(FMath::Clamp(Widest, -1.0, 1.0)) + FMath::DegreesToRadians(StretchDegrees));
			const FLinearColor Full = DrawnFlux(Look.Color) * static_cast<float>(Look.Level);
			TOptional<FVector2D> LastPoint;
			FEdge Last;
			const auto EdgeAt = [&Projector, &Obstacles, &LastPoint, &Last](const FVector2D& Point) {
				// A stretch starts where the last one ended, or is held at one point.
				if (!LastPoint || *LastPoint != Point)
				{
					Last = Obstacles.EdgeAlong(Direction(Projector, Point));
					LastPoint = Point;
				}

				return Last;
			};

			for (const FStretch& Stretch : Scan.Stretches)
			{
				const FEdge From = EdgeAt(Stretch.From);
				const FEdge To = EdgeAt(Stretch.To);

				if (const double Past = From.bIsClear && To.bIsClear ? Obstacles.SharePastCameras(From, To) : 0.0; Past > 0.0)
				{
					Lines.Add({.Start = Aperture, .FromEnd = From.End, .ToEnd = To.End, .Flux = Full * static_cast<float>(Past * Stretch.Share), .FirstPoint = Stretch.FirstPoint, .LastPoint = Stretch.LastPoint});
				}
			}
		}
	}

	FScan ScanOf(const FLaserState& Look)
	{
		return Look.Beams > 0 ? DrawBeams(Look) : DrawWhole(Look);
	}

	void LinesOf(const FShowFrame& Frame, const FRigSolids& Solids, const TConstArrayView<FVector> Cameras, TArray<FBeamLine>& Lines)
	{
		Lines.Reset();

		if (Frame.Show.bIsSolo)
		{
			return;
		}

		for (const FLaserProjector& Projector : RigLayout::LaserProjectors())
		{
			if (const FLaserState& Look = Frame.Lasers[Projector.Index]; Look.Level >= DarkLevel)
			{
				AddLines(Projector, Look, Solids, Cameras, Lines);
			}
		}
	}

	FVector Direction(const FLaserProjector& Projector, const FVector2D& Angles)
	{
		return Projector.Mount.RotateVector(FVector(FMath::Tan(FMath::DegreesToRadians(Angles.X)), FMath::Tan(FMath::DegreesToRadians(Angles.Y)), 1.0).GetSafeNormal());
	}

	FVector2D AnglesTo(const FLaserProjector& Projector, const FVector& Direction)
	{
		const FVector InField = Projector.Mount.UnrotateVector(Direction);
		checkf(InField.Z > 0.0, TEXT("A projector's scanners reach only what lies ahead of it."));

		return FVector2D(FMath::RadiansToDegrees(FMath::Atan(InField.X / InField.Z)), FMath::RadiansToDegrees(FMath::Atan(InField.Y / InField.Z)));
	}

	bool IsInField(const FVector2D& Angles)
	{
		const double Half = Personality.ScanDegrees / 2.0 + UE_DOUBLE_KINDA_SMALL_NUMBER;

		return FMath::Abs(Angles.X) <= Half && FMath::Abs(Angles.Y) <= Half;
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
}
