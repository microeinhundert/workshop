#include "Screens/OpeningPictures.h"

#include "Score/Envelope.h"
#include "Score/Opening.h"
#include "Score/ScoreColors.h"
#include "Svg/SvgBuild.h"
#include "Svg/SvgDrawing.h"

namespace Perihelion::OpeningPictures
{
	namespace
	{
		/**
		 * How long the orbit is drawn out, 0 for a circle and 1 for a line: a comet's, near enough.
		 */
		constexpr double Eccentricity = 0.6;

		/**
		 * The lines the orbit is drawn with.
		 */
		constexpr int32 OrbitLines = 128;

		/**
		 * How far the orbit's axis leans from level, degrees.
		 */
		constexpr double OrbitLean = -14.0;

		/**
		 * Half the length of the orbit the light is first seen on, in half the wall's height: its far end lies out past
		 * the last wing.
		 */
		constexpr double WidestOrbit = 2.4;

		/**
		 * The same as the light falls into the sun, inside the sun's rim.
		 */
		constexpr double ClosestOrbit = 0.3;

		/**
		 * The size of the spark the opening begins with.
		 */
		constexpr double SparkScale = 0.14;

		/**
		 * The size of the sun the light falls into, before it rises.
		 */
		constexpr double WaitingScale = 0.34;

		/**
		 * How many times the light goes round until it does; the half ends it at its perihelion.
		 */
		constexpr double Turns = 3.5;

		/**
		 * How much later than even its turns come: it falls slowly at first and ever faster.
		 */
		constexpr double Haste = 1.9;

		/**
		 * The size of the show's first picture's sun (`ScreenPictures::LookOf`), which the opening's grows to, so that
		 * the hit turns one into the other.
		 */
		constexpr double SunScale = 1.2;

		/**
		 * The beats one letter takes to come up.
		 */
		constexpr double LetterBeats = 2.0;

		/**
		 * The most beats from the first letter to the last, whatever the name's length.
		 */
		constexpr double NameBeats = 5.0;

		/**
		 * The most beats from one letter to the next.
		 */
		constexpr double LetterStep = 0.5;

		/**
		 * How much the name has grown when the hit comes: a slow push in.
		 */
		constexpr double NamePush = 0.06;

		/**
		 * How large it is as it is gone.
		 */
		constexpr double NameFlown = 2.4;

		/**
		 * The beats it takes to fly.
		 */
		constexpr double FlightBeats = 3.0;

		/**
		 * The share of its light the picture behind a short name keeps.
		 */
		constexpr double BehindShortName = 0.35;

		/**
		 * The same behind a long one.
		 */
		constexpr double BehindLongName = 0.12;

		/**
		 * The most letters of a short name.
		 */
		constexpr double ShortName = 12.0;

		/**
		 * The fewest letters of a long one.
		 */
		constexpr double LongName = 60.0;

		/**
		 * The colour of the name, sRGB: the white of a lamp.
		 */
		constexpr uint32 LampWhite = 0xfff0d8;

		/**
		 * A share of a whole turn as a layer that stands still has it, whose cycle its phase alone moves.
		 */
		constexpr double PhaseOf(const double Run)
		{
			return 360.0 * Run;
		}

		/**
		 * A point of the orbit from the sun, by its angle at the middle of the ellipse, radians: its half length is 1,
		 * and an angle of 0 is the near end.
		 */
		FVector2D OrbitAt(const double Angle)
		{
			return FVector2D(FMath::Cos(Angle) - Eccentricity, FMath::Sqrt(1.0 - FMath::Square(Eccentricity)) * FMath::Sin(Angle));
		}

		/**
		 * The orbit as one closed line that begins at its near end, with the sun in the drawing's middle.
		 */
		TSharedPtr<const FSvgDrawing> MakeOrbit()
		{
			FSvgContour Line{.Start = OrbitAt(0.0), .bIsClosed = true};

			for (int32 Step = 1; Step <= OrbitLines; ++Step)
			{
				const FVector2D From = Line.Curves.IsEmpty() ? Line.Start : Line.Curves.Last().End;
				const FVector2D To = OrbitAt(UE_DOUBLE_TWO_PI * Step / OrbitLines);
				Line.Curves.Add({.First = From, .Second = To, .End = To, .bIsStraight = true});
			}

			FSvgPicture Picture{.HalfWidth = 1.0 + Eccentricity};
			FSvgShape& Shape = Picture.Shapes.AddDefaulted_GetRef();
			Shape.Contours.Add(MoveTemp(Line));
			Shape.Fill.Kind = ESvgPaint::Flat;
			TValueOrError<FSvgDrawing, FSvgRefusal> Drawing = SvgBuild::DrawingOf(Picture);
			check(Drawing.HasValue());

			return MakeShared<FSvgDrawing>(Drawing.StealValue());
		}

		/**
		 * How far along the orbit's line, 0 to 1 from the near end, the light is after a share of a turn from there: it
		 * sweeps equal areas in equal times, so it hangs at the far end and whips round the sun.
		 */
		double AlongOrbit(const double Turn)
		{
			// The length of the line up to each of its points.
			static const TArray<double> Lengths = []() {
				TArray<double> Sums = {0.0};

				for (int32 Step = 1; Step <= OrbitLines; ++Step)
				{
					Sums.Add(Sums.Last() + FVector2D::Distance(OrbitAt(UE_DOUBLE_TWO_PI * (Step - 1) / OrbitLines), OrbitAt(UE_DOUBLE_TWO_PI * Step / OrbitLines)));
				}

				return Sums;
			}();

			const double Mean = UE_DOUBLE_TWO_PI * FMath::Frac(Turn);
			double Angle = Mean;

			// Newton's way to the root of Kepler's equation: at this eccentricity a few steps from the mean anomaly
			// come closer than an LED.
			for (int32 Step = 0; Step < 8; ++Step)
			{
				Angle -= (Angle - Eccentricity * FMath::Sin(Angle) - Mean) / (1.0 - Eccentricity * FMath::Cos(Angle));
			}

			const double Place = FMath::Clamp(Angle / UE_DOUBLE_TWO_PI, 0.0, 1.0) * OrbitLines;
			const int32 Before = FMath::Min(FMath::FloorToInt32(Place), OrbitLines - 1);

			return FMath::Lerp(Lengths[Before], Lengths[Before + 1], Place - Before) / Lengths.Last();
		}

		/**
		 * How far the light has come on its way into the sun, 0 to 1.
		 */
		double FallenBy(const double Beat)
		{
			return FMath::Clamp((Beat - Opening::WallBeat) / (Opening::NameBeat - Opening::WallBeat), 0.0, 1.0);
		}

		/**
		 * How much of its light a picture keeps as everything but the name goes dark.
		 */
		double Kept(const double Beat)
		{
			return 1.0 - Envelope::SoftFade(Beat, Opening::PullBeat, Opening::BlackBeat);
		}

		/**
		 * The stars, which stand still at first and stream past ever faster as the fall goes on, at a share of their
		 * light.
		 */
		FScreenLayer Stars(const double Beat, const double Share)
		{
			const double Since = FMath::Max(Beat - Opening::WallBeat, 0.0);

			return {.Generator = EScreenGenerator::Starfield,
				.Palette = {ScoreColors::FromHex(Opening::Night), ScoreColors::FromHex(Opening::Ice)},
				.Beats = 0.0,
				.Phase = PhaseOf(0.01 * Since + 0.0009 * Since * Since),
				.Count = 9,
				.Seed = 4,
				.Density = 0.55,
				.Width = 0.3,
				.Softness = 0.5,
				.Glow = 0.3,
				.First = 0.65 * Envelope::SoftFade(Beat, Opening::LasersBeat - 8.0, Opening::NameBeat),
				.Level = 0.6 * Share * Envelope::SoftFade(Beat, Opening::WallBeat, Opening::WallBeat + 8.0) * Kept(Beat)};
		}

		/**
		 * How far the sun has risen, 0 to 1.
		 */
		double RisenBy(const double Beat)
		{
			return Envelope::SoftFade(Beat, Opening::NameBeat - 4.0, Opening::PullBeat);
		}

		/**
		 * The sun at a level: a spark in the dark that grows as the light comes near, and with the name a burning ring
		 * behind it.
		 */
		FScreenLayer Sun(const FScreenState& Screens, const double Beat, const double Level)
		{
			const double Risen = RisenBy(Beat);
			const double Near = Envelope::SoftFade(Beat, Opening::LasersBeat - 4.0, Opening::NameBeat);

			return {.Generator = EScreenGenerator::Corona,
				.Palette = {Screens.Secondary, Screens.Primary, FMath::Lerp(Screens.Primary, FLinearColor::White, 0.5f)},
				.Beats = 8.0,
				.Detail = 5,
				.Seed = 13,
				.Width = 0.6,
				.Glow = 1.0,
				.Distortion = 0.5,
				.First = 0.6 * Risen,
				.Scale = FMath::Lerp(FMath::Lerp(SparkScale, WaitingScale, Near), SunScale, Risen),
				.Level = Level * Kept(Beat)};
		}

		/**
		 * The level of the sun on the LED wall: it flares up with the first beat and burns on, and stronger as it
		 * rises.
		 */
		double WallSunLevel(const double Beat)
		{
			const double Burning = FMath::Lerp(0.9, 0.55, Envelope::SoftFade(Beat, 1.0, 6.0));

			return Envelope::Fade(Beat, 0.0, 1.0) * FMath::Lerp(Burning, 0.65, RisenBy(Beat));
		}

		/**
		 * A stretch of the orbit that ends in the light: how long it is, 0 to 1 of the whole, how wide, LEDs, and how
		 * bright.
		 */
		FScreenLayer Fall(const double Beat, const double Stretch, const double Leds, const double Level, const uint32 Hex)
		{
			static const TSharedPtr<const FSvgDrawing> Orbit = MakeOrbit();
			const double Fallen = FallenBy(Beat);
			const double Shown = Envelope::SoftFade(Beat, Opening::WallBeat, Opening::WallBeat + 3.0) * (1.0 - Envelope::SoftFade(Beat, Opening::NameBeat - 2.0, Opening::NameBeat + 1.0));

			return {.Generator = EScreenGenerator::Drawing,
				.Palette = {ScoreColors::FromHex(Hex)},
				.Beats = 0.0,
				.Phase = PhaseOf(AlongOrbit(TurnsAt(Beat) + 0.5)),
				.Glow = 0.7,
				.Scale = WidestOrbit * FMath::Pow(ClosestOrbit / WidestOrbit, FMath::Pow(Fallen, 1.5)),
				.Rotation = OrbitLean,
				.Drawing = Orbit,
				.DrawingLook = {.Paint = EScreenDrawingPaint::Palette, .Trace = Stretch, .Outline = Leds, .Fill = 0.0},
				.Level = Level * Shown};
		}

		/**
		 * Adds the light's way round as a hair, the tail it draws and its head, while it falls.
		 */
		void AddFall(TArray<FScreenLayer>& Layers, const double Beat)
		{
			if (Beat <= Opening::WallBeat || Beat >= Opening::NameBeat + 1.0)
			{
				return;
			}

			Layers.Add(Fall(Beat, 1.0, 0.6, 0.08, Opening::Ice));
			Layers.Add(Fall(Beat, 0.22, 2.0, 0.5, Opening::Ice));
			Layers.Add(Fall(Beat, 0.02, 4.0, 1.0, LampWhite));
		}

		/**
		 * The name, its edges or its surfaces, each letter as far as it has come up. It throws no glow of its own: the
		 * camera's bloom gives its hard edges a rim.
		 */
		FScreenLayer Name(const FScreenState& Screens, const double Beat, const bool bIsEdges)
		{
			const int32 LetterCount = Screens.OpeningName->Names.Num();
			FScreenDrawingLook Look{.Paint = EScreenDrawingPaint::Palette, .Outline = bIsEdges ? 1.5 : 0.0, .Fill = bIsEdges ? 0.0 : 1.0};

			for (int32 Letter = 0; Letter < LetterCount; ++Letter)
			{
				const double Risen = LetterAt(Beat, Letter, LetterCount);
				// A light runs round the letter first, and it fills as the light comes back to where it began.
				Look.Elements.Add({.Id = Screens.OpeningName->Names[Letter].Id, .Level = bIsEdges ? FMath::Min(4.0 * Risen, 1.0) : Envelope::Fade(Risen, 0.4, 1.0), .Draw = bIsEdges ? FMath::Min(1.5 * Risen, 1.0) : 1.0});
			}

			return {.Generator = EScreenGenerator::Drawing,
				.Palette = {ScoreColors::FromHex(LampWhite)},
				.Beats = 0.0,
				.Glow = 0.0,
				.Scale = 1.0 + NamePush * FMath::Clamp((Beat - Opening::NameBeat) / (Opening::Beats - Opening::NameBeat), 0.0, 1.0),
				.Drawing = Screens.OpeningName,
				.DrawingLook = MoveTemp(Look),
				.Blend = bIsEdges ? EScreenBlend::Max : EScreenBlend::Normal,
				.Level = 0.8};
		}
	}

	TArray<FScreenLayer> LayersAt(const FScreenState& Screens, const double Beat)
	{
		TArray<FScreenLayer> Layers = {Stars(Beat, 1.0)};

		if (const double Risen = RisenBy(Beat); Risen > 0.0 && Beat < Opening::BlackBeat)
		{
			Layers.Add(Sun(Screens, Beat, 0.65 * Risen));
		}

		AddFall(Layers, Beat);

		return Layers;
	}

	TArray<FScreenLayer> WallAt(const FScreenState& Screens, const double Beat)
	{
		const double Behind = BehindNameAt(Screens, Beat);
		TArray<FScreenLayer> Layers = {Stars(Beat, Behind)};

		if (Beat < Opening::BlackBeat)
		{
			Layers.Add(Sun(Screens, Beat, Behind * WallSunLevel(Beat)));
		}

		AddFall(Layers, Beat);

		if (Screens.OpeningName && Beat > Opening::NameBeat)
		{
			Layers.Add(Name(Screens, Beat, false));
			Layers.Add(Name(Screens, Beat, true));
		}

		return Layers;
	}

	double BehindNameAt(const FScreenState& Screens, const double Beat)
	{
		if (!Screens.OpeningName)
		{
			return 1.0;
		}

		const double Behind = FMath::Lerp(BehindShortName, BehindLongName, FMath::Clamp((Screens.OpeningName->Names.Num() - ShortName) / (LongName - ShortName), 0.0, 1.0));
		const double Flown = Envelope::SoftFade(Beat, Opening::Beats, Opening::Beats + FlightBeats);

		return FMath::Lerp(1.0, Behind, Envelope::SoftFade(Beat, Opening::NameBeat - 1.0, Opening::NameBeat + 5.0) * (1.0 - Flown));
	}

	TArray<FScreenLayer> RingAt(const double Beat)
	{
		const double Since = Beat - Opening::Beats;
		TArray<FScreenLayer> Layers;

		if (Since < 0.0 || Since >= Opening::RingBeats)
		{
			return Layers;
		}

		Layers.Add({.Generator = EScreenGenerator::Burst,
			.Palette = {ScoreColors::FromHex(Opening::Gold), ScoreColors::FromHex(LampWhite)},
			.Beats = 0.0,
			.Phase = PhaseOf(Since / Opening::RingBeats),
			.Count = 24,
			.Seed = 3,
			.Density = 0.8,
			.Width = 0.35,
			.Softness = 0.4,
			.Glow = 0.5,
			.First = 0.5,
			.Level = 1.0 - Envelope::SoftFade(Since, 0.5 * Opening::RingBeats, Opening::RingBeats)});

		return Layers;
	}

	TArray<FScreenLayer> FlightAt(const FScreenState& Screens, const double Beat)
	{
		const double Since = Beat - Opening::Beats;
		TArray<FScreenLayer> Layers;

		if (Screens.OpeningName && Since >= 0.0 && Since < FlightBeats)
		{
			const double Flown = Since / FlightBeats;
			FScreenLayer Flying = Name(Screens, Opening::Beats, false);
			Flying.Scale = FMath::Lerp(1.0 + NamePush, NameFlown, Flown * Flown);
			Flying.Level *= 1.0 - Envelope::Fade(Flown, 0.0, 1.0);
			Layers.Add(MoveTemp(Flying));
		}

		return Layers;
	}

	double TurnsAt(const double Beat)
	{
		return Turns * FMath::Pow(FallenBy(Beat), Haste);
	}

	double LetterAt(const double Beat, const int32 Letter, const int32 LetterCount)
	{
		const double Step = FMath::Min(LetterStep, NameBeats / FMath::Max(LetterCount - 1, 1));
		const double Start = Opening::NameBeat + Step * Letter;

		return Envelope::Fade(Beat, Start, Start + LetterBeats);
	}
}
