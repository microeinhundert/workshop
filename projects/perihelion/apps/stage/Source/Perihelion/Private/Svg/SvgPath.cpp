#include "Svg/SvgPath.h"

#include "Svg/SvgScanner.h"

namespace Perihelion::SvgPath
{
	namespace
	{
		/**
		 * The most of an ellipse that one curve follows, radians: it leaves it by a few millionths of the radius then.
		 */
		constexpr double MostArc = UE_DOUBLE_HALF_PI / 2.0;

		/**
		 * Adds a straight line.
		 */
		void AddLine(FSvgContour& Contour, const FVector2D& From, const FVector2D& To)
		{
			Contour.Curves.Add({.First = From, .Second = To, .End = To, .bIsStraight = true});
		}

		/**
		 * Adds a part of an ellipse, from one angle over a turn, both in the ellipse's own space.
		 */
		void AddArc(FSvgContour& Contour, const FSvgMatrix& Ellipse, const double From, const double Turn)
		{
			const int32 Count = FMath::Max(FMath::CeilToInt32(FMath::Abs(Turn) / MostArc - 1e-9), 1);
			const double Step = Turn / Count;
			const double Handle = 4.0 / 3.0 * FMath::Tan(0.25 * Step);

			for (int32 Index = 0; Index < Count; ++Index)
			{
				const double Start = From + Index * Step;
				const double End = Start + Step;
				const FVector2D First(FMath::Cos(Start), FMath::Sin(Start));
				const FVector2D Last(FMath::Cos(End), FMath::Sin(End));
				Contour.Curves.Add({.First = Ellipse.Placed(First + Handle * FVector2D(-First.Y, First.X)), .Second = Ellipse.Placed(Last - Handle * FVector2D(-Last.Y, Last.X)), .End = Ellipse.Placed(Last)});
			}
		}

		/**
		 * An arc as a path gives it.
		 */
		struct FArc
		{
			/**
			 * The ellipse's radii.
			 */
			FVector2D Radii = FVector2D(0.0, 0.0);

			/**
			 * How far it is turned, radians.
			 */
			double Turned = 0.0;

			/**
			 * Whether the longer way round is meant.
			 */
			bool bIsLong = false;

			/**
			 * Whether it runs clockwise as an SVG sees it.
			 */
			bool bIsClockwise = false;
		};

		/**
		 * Adds an arc between two points, as the SVG standard's notes on its implementation work it out.
		 */
		void AddArc(FSvgContour& Contour, const FVector2D& From, const FVector2D& To, const FArc& Arc)
		{
			if (From == To)
			{
				return;
			}

			FVector2D Radii(FMath::Abs(Arc.Radii.X), FMath::Abs(Arc.Radii.Y));
			const FVector2D Way(FMath::Cos(Arc.Turned), FMath::Sin(Arc.Turned));
			const FVector2D Half = 0.5 * (From - To);
			// Half the way back, in the ellipse's axes and its radii.
			const FVector2D Within(FVector2D::DotProduct(Half, Way) / Radii.X, (Half.Y * Way.X - Half.X * Way.Y) / Radii.Y);
			const double Squared = Within.SizeSquared();

			if (Radii.X <= 0.0 || Radii.Y <= 0.0 || !FMath::IsFinite(Squared) || Squared <= 0.0)
			{
				AddLine(Contour, From, To);

				return;
			}

			// An ellipse too small to reach both points is sized until it does.
			const double Grown = FMath::Max(FMath::Sqrt(Squared), 1.0);
			Radii = Grown * Radii;
			const FVector2D Start = 1.0 / Grown * Within;
			const double Rest = FMath::Sqrt(FMath::Max(1.0 / Start.SizeSquared() - 1.0, 0.0)) * (Arc.bIsLong == Arc.bIsClockwise ? -1.0 : 1.0);
			const FVector2D Middle(Rest * Start.Y, -Rest * Start.X);
			const FVector2D Leaves = Start - Middle;
			const FVector2D Arrives = FVector2D(-Start.X, -Start.Y) - Middle;
			const double First = FMath::Atan2(Leaves.Y, Leaves.X);
			double Turn = FMath::Atan2(Arrives.Y, Arrives.X) - First;

			if (Arc.bIsClockwise && Turn < 0.0)
			{
				Turn += UE_DOUBLE_TWO_PI;
			}
			else if (!Arc.bIsClockwise && Turn > 0.0)
			{
				Turn -= UE_DOUBLE_TWO_PI;
			}

			FSvgMatrix Ellipse{.Across = Radii.X * Way, .Along = Radii.Y * FVector2D(-Way.Y, Way.X), .Origin = 0.5 * (From + To)};
			Ellipse.Origin = Ellipse.Placed(Middle);
			AddArc(Contour, Ellipse, First, Turn);
			Contour.Curves.Last().End = To;
		}

		/**
		 * Reads a path command by command.
		 */
		class FReader
		{
		public:
			/**
			 * A reader at the start of a path.
			 */
			explicit FReader(const FStringView Text) : Scanner(Text)
			{
			}

			/**
			 * Reads all of it.
			 */
			TOptional<TArray<FSvgContour>> Read()
			{
				Scanner.SkipSpace();
				TCHAR Command = TEXT('\0');

				while (!Scanner.IsAtEnd())
				{
					const TCHAR Next = Scanner.Peek();
					const bool bIsCommand = (Next >= TEXT('a') && Next <= TEXT('z')) || (Next >= TEXT('A') && Next <= TEXT('Z'));

					if (bIsCommand)
					{
						Command = Next;
						Scanner.Skip(Next);
						Scanner.SkipSpace();
					}
					else if (Command == TEXT('M'))
					{
						Command = TEXT('L');
					}
					else if (Command == TEXT('m'))
					{
						Command = TEXT('l');
					}
					else if (Command == TEXT('Z') || Command == TEXT('z'))
					{
						return {};
					}

					const bool bIsMove = Command == TEXT('M') || Command == TEXT('m');

					if ((!bHasPoint && !bIsMove) || !Run(Command))
					{
						return {};
					}

					Scanner.SkipComma();
				}

				return MoveTemp(Contours);
			}

		private:
			/**
			 * Runs a command with one set of its numbers.
			 */
			bool Run(const TCHAR Command)
			{
				const bool bIsRelative = Command >= TEXT('a');
				const FVector2D From = bIsRelative ? At : FVector2D(0.0, 0.0);

				switch (bIsRelative ? Command - TEXT('a') + TEXT('A') : Command)
				{
					case TEXT('M'):
						return Move(From);
					case TEXT('L'):
						return ReadPoint(From) && Line(Point);
					case TEXT('H'):
						return ReadNumber() && Line(FVector2D(From.X + Number, At.Y));
					case TEXT('V'):
						return ReadNumber() && Line(FVector2D(At.X, From.Y + Number));
					case TEXT('C'):
						return Curve(From, true);
					case TEXT('S'):
						return Curve(From, false);
					case TEXT('Q'):
						return ReadPoint(From) && Bend(Point, From);
					case TEXT('T'):
						return Bend(bIsAfterBend ? 2.0 * At - Handle : At, From);
					case TEXT('A'):
						return Arc(From);
					case TEXT('Z'):
						return Close();
					default:
						return false;
				}
			}

			/**
			 * Reads a number.
			 */
			bool ReadNumber()
			{
				const TOptional<double> Read = Scanner.Number();
				Number = Read.Get(0.0);
				Scanner.SkipComma();

				return Read.IsSet();
			}

			/**
			 * Reads a point as it lies from another.
			 */
			bool ReadPoint(const FVector2D& From)
			{
				const bool bHasAcross = ReadNumber();
				const double Across = Number;
				const bool bHasDown = bHasAcross && ReadNumber();
				Point = From + FVector2D(Across, Number);

				return bHasDown;
			}

			/**
			 * The path that is being drawn, a new one where the last has closed.
			 */
			FSvgContour& Drawn()
			{
				if (!bIsOpen)
				{
					Contours.Add({.Start = At});
					bIsOpen = true;
				}

				return Contours.Last();
			}

			/**
			 * Lifts the pen and sets it down at another point.
			 */
			bool Move(const FVector2D& From)
			{
				if (!ReadPoint(From))
				{
					return false;
				}

				At = Point;
				bIsOpen = false;
				bHasPoint = true;
				Forget();
				Drawn();

				return true;
			}

			/**
			 * Draws a line.
			 */
			bool Line(const FVector2D& To)
			{
				AddLine(Drawn(), At, To);
				At = To;
				Forget();

				return true;
			}

			/**
			 * Draws a cubic curve, whose first handle goes on from the last curve's where it is not given.
			 */
			bool Curve(const FVector2D& From, const bool bIsGiven)
			{
				FVector2D First = bIsAfterCurve ? 2.0 * At - Handle : At;

				if (bIsGiven)
				{
					if (!ReadPoint(From))
					{
						return false;
					}

					First = Point;
				}

				if (!ReadPoint(From))
				{
					return false;
				}

				const FVector2D Second = Point;

				if (!ReadPoint(From))
				{
					return false;
				}

				Drawn().Curves.Add({.First = First, .Second = Second, .End = Point});
				At = Point;
				Forget();
				Handle = Second;
				bIsAfterCurve = true;

				return true;
			}

			/**
			 * Draws a quadratic curve about a point, which is a copy since the next one is read over it, to the next
			 * one.
			 */
			bool Bend(const FVector2D About, const FVector2D& From)
			{
				if (!ReadPoint(From))
				{
					return false;
				}

				Drawn().Curves.Add({.First = At + 2.0 / 3.0 * (About - At), .Second = Point + 2.0 / 3.0 * (About - Point), .End = Point});
				At = Point;
				Forget();
				Handle = About;
				bIsAfterBend = true;

				return true;
			}

			/**
			 * Draws a part of an ellipse.
			 */
			bool Arc(const FVector2D& From)
			{
				if (!ReadPoint(FVector2D(0.0, 0.0)))
				{
					return false;
				}

				FArc Arc{.Radii = Point};

				if (!ReadNumber())
				{
					return false;
				}

				Arc.Turned = FMath::DegreesToRadians(FMath::Fmod(Number, 360.0));
				const TOptional<bool> Long = Scanner.Flag();
				Scanner.SkipComma();
				const TOptional<bool> Clockwise = Scanner.Flag();
				Scanner.SkipComma();

				if (!Long.IsSet() || !Clockwise.IsSet() || !ReadPoint(From))
				{
					return false;
				}

				Arc.bIsLong = Long.GetValue();
				Arc.bIsClockwise = Clockwise.GetValue();
				AddArc(Drawn(), At, Point, Arc);
				At = Point;
				Forget();

				return true;
			}

			/**
			 * Joins the path's end to its start.
			 */
			bool Close()
			{
				FSvgContour& Contour = Drawn();

				if (At != Contour.Start)
				{
					AddLine(Contour, At, Contour.Start);
				}

				Contour.bIsClosed = true;
				At = Contour.Start;
				bIsOpen = false;
				Forget();

				return true;
			}

			/**
			 * Forgets the last curve's handle.
			 */
			void Forget()
			{
				bIsAfterCurve = false;
				bIsAfterBend = false;
			}

			/**
			 * What reads the numbers.
			 */
			FSvgScanner Scanner;

			/**
			 * The paths so far.
			 */
			TArray<FSvgContour> Contours;

			/**
			 * Where the pen stands.
			 */
			FVector2D At = FVector2D(0.0, 0.0);

			/**
			 * The point read last.
			 */
			FVector2D Point = FVector2D(0.0, 0.0);

			/**
			 * The number read last.
			 */
			double Number = 0.0;

			/**
			 * The point the last curve arrived from.
			 */
			FVector2D Handle = FVector2D(0.0, 0.0);

			/**
			 * Whether the last command drew a cubic curve.
			 */
			bool bIsAfterCurve = false;

			/**
			 * Whether it drew a quadratic one.
			 */
			bool bIsAfterBend = false;

			/**
			 * Whether a path is being drawn.
			 */
			bool bIsOpen = false;

			/**
			 * Whether the pen has been set down at all.
			 */
			bool bHasPoint = false;
		};
	}

	TOptional<TArray<FSvgContour>> ContoursOf(const FStringView Text)
	{
		return FReader(Text).Read();
	}

	TOptional<TArray<FSvgContour>> PointsOf(const FStringView Text, const bool bIsClosed)
	{
		FSvgScanner Scanner(Text);
		TArray<FSvgContour> Contours;
		FVector2D Last(0.0, 0.0);
		Scanner.SkipSpace();

		while (!Scanner.IsAtEnd())
		{
			const TOptional<double> Across = Scanner.Number();
			Scanner.SkipComma();
			const TOptional<double> Down = Scanner.Number();
			Scanner.SkipComma();

			if (!Across.IsSet() || !Down.IsSet())
			{
				return {};
			}

			const FVector2D Point(Across.GetValue(), Down.GetValue());

			if (Contours.IsEmpty())
			{
				Contours.Add({.Start = Point});
			}
			else
			{
				AddLine(Contours[0], Last, Point);
			}

			Last = Point;
		}

		if (bIsClosed && !Contours.IsEmpty())
		{
			AddLine(Contours[0], Last, Contours[0].Start);
			Contours[0].bIsClosed = true;
		}

		return Contours;
	}

	FSvgContour EllipseOf(const FVector2D& Middle, const FVector2D& Radii)
	{
		FSvgContour Contour{.Start = Middle + FVector2D(Radii.X, 0.0), .bIsClosed = true};
		AddArc(Contour, {.Across = FVector2D(Radii.X, 0.0), .Along = FVector2D(0.0, Radii.Y), .Origin = Middle}, 0.0, UE_DOUBLE_TWO_PI);
		Contour.Curves.Last().End = Contour.Start;

		return Contour;
	}

	FSvgContour RectOf(const FVector2D& Corner, const FVector2D& Size, const FVector2D& Radii)
	{
		const FVector2D Far = Corner + Size;
		const bool bIsRound = Radii.X > 0.0 && Radii.Y > 0.0;
		const FVector2D Round = bIsRound ? Radii : FVector2D(0.0, 0.0);
		FSvgContour Contour{.Start = FVector2D(Corner.X + Round.X, Corner.Y), .bIsClosed = true};
		// Each side, then the corner after it, from the upper left clockwise as an SVG sees it.
		const FVector2D Ends[] = {FVector2D(Far.X - Round.X, Corner.Y), FVector2D(Far.X, Far.Y - Round.Y), FVector2D(Corner.X + Round.X, Far.Y), FVector2D(Corner.X, Corner.Y + Round.Y)};
		const FVector2D Middles[] = {FVector2D(Far.X - Round.X, Corner.Y + Round.Y), Far - Round, FVector2D(Corner.X + Round.X, Far.Y - Round.Y), Corner + Round};
		FVector2D At = Contour.Start;

		for (int32 Side = 0; Side < 4; ++Side)
		{
			AddLine(Contour, At, Ends[Side]);
			At = Ends[Side];

			if (bIsRound)
			{
				AddArc(Contour, {.Across = FVector2D(Round.X, 0.0), .Along = FVector2D(0.0, Round.Y), .Origin = Middles[Side]}, (Side - 1) * UE_DOUBLE_HALF_PI, UE_DOUBLE_HALF_PI);
				At = Contour.Curves.Last().End;
			}
		}

		return Contour;
	}

	FSvgContour LineOf(const FVector2D& From, const FVector2D& To)
	{
		FSvgContour Contour{.Start = From};
		AddLine(Contour, From, To);

		return Contour;
	}
}
