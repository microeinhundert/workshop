#include "Score.h"

#include "LaserBeams.h"
#include "Score/Envelope.h"
#include "Score/ScoreColors.h"
#include "Score/ScoreSteps.h"
#include "VenueLayout.h"

/**
 * The lasers' programme, as a laser operator would run this music: a few strong figures at a time, each from a bank or
 * two at full power, rather than every projector at once. Beams and fans stand on the beat and cross over the audience,
 * sheets and tunnels run toward it, since haze throws a laser's light forward and a figure that comes at the watcher is
 * the one that burns. Everything that passes over the audience keeps the projectors' clearance
 * (`FLaserPersonality::AudienceClearanceMetres`) by how it is aimed, so no safety zone has to blank it.
 */
namespace Perihelion::Score
{
	namespace
	{
		/**
		 * How much higher than the clearance a figure's lowest light passes over the back of the hall, metres: room for
		 * its breathing and for its plane's slope across the hall.
		 */
		constexpr double Headroom = 0.5;

		/**
		 * How long a look takes to come up at the start of a phrase, beats.
		 */
		constexpr double RiseBeats = 0.5;

		/**
		 * The middle of an answer cue, beats after it began: before it a cue at part of its level is coming, after it
		 * going.
		 */
		constexpr double AnswerMiddleBeat = 4.0;

		/**
		 * Whether a projector of the gap columns is its column's upper one.
		 */
		bool IsUpper(const FLaserProjector& Projector)
		{
			return (Projector.Index - ReferenceLaserProjectorCount) % Backdrop::ColumnProjectors == 1;
		}

		/**
		 * Which gap of its side a projector of the gap columns stands in, 0 innermost.
		 */
		int32 GapOf(const FLaserProjector& Projector)
		{
			return RigLayout::GapColumns()[Projector.Gap.Get(0)].Out;
		}

		/**
		 * The sine of a turn that takes some beats, from an offset of the turn.
		 */
		double Swing(const double Beat, const double Beats, const double Offset = 0.0)
		{
			return FMath::Sin(UE_DOUBLE_TWO_PI * (Beat / Beats + Offset));
		}

		/**
		 * The lowest elevation at which a projector's light still clears the audience everywhere, degrees: aimed at the
		 * clearance over the back of the raked stalls, which every line from the stage crosses last.
		 */
		double GrazingElevation(const FLaserProjector& Projector)
		{
			const FVector Aperture = Projector.Aperture();
			const double OverRake = (VenueLayout::BackWall - VenueLayout::RakeStart) * VenueLayout::RakeSlope;
			const double Clear = OverRake + LaserBeams::Personality.AudienceClearanceMetres + Headroom;

			return FMath::RadiansToDegrees(FMath::Atan((Clear - Aperture.Y) / (VenueLayout::BackWall - Aperture.Z)));
		}

		/**
		 * A look with its figure's centre aimed into the hall: the bearing off the line toward the audience, degrees,
		 * negative toward the centre line on either side of the stage, and the elevation.
		 */
		FLaserState Aimed(const FLaserProjector& Projector, const double Bearing, const double Elevation, FLaserState Look)
		{
			const double Across = FMath::DegreesToRadians(Projector.Side * Bearing);
			const double Up = FMath::DegreesToRadians(Elevation);
			const FVector2D Angles = LaserBeams::AnglesTo(Projector, FVector(FMath::Sin(Across) * FMath::Cos(Up), FMath::Sin(Up), FMath::Cos(Across) * FMath::Cos(Up)));
			Look.Pan = Angles.X;
			Look.Tilt = Angles.Y;

			return Look;
		}

		/**
		 * Act 0's opening: the low pair's fans swing up over the audience through the wing pair's, and one beam from
		 * every column's upper projector sways across them.
		 */
		TOptional<FLaserState> Rise(const FLaserProjector& Projector, const double Beat)
		{
			switch (Projector.Bank)
			{
				case ELaserBank::Low:
					return Aimed(Projector, -3.0, 14.0 + 7.0 * Swing(Beat, 16.0), {.Beams = 5, .Width = 34.0, .Level = 1.0});
				case ELaserBank::Wing:
					return Aimed(Projector, -20.0, 7.0 - 5.0 * Swing(Beat, 16.0), {.Beams = 3, .Width = 20.0, .Level = 0.7});
				case ELaserBank::Gaps:
					return IsUpper(Projector) ? Aimed(Projector, -8.0 + 14.0 * Swing(Beat, 16.0, 0.1 * GapOf(Projector)), 1.0 + 2.0 * GapOf(Projector), {.Level = 0.3}) : TOptional<FLaserState>();
				case ELaserBank::Upper:
					return {};
			}

			return {};
		}

		/**
		 * Act 0's second look: the low pair's tunnels breathe toward the audience, their floors grazing over it, and
		 * the wing pair's fans turn beside them.
		 */
		TOptional<FLaserState> Tunnels(const FLaserProjector& Projector, const double Beat)
		{
			switch (Projector.Bank)
			{
				case ELaserBank::Low:
				{
					const double Size = 24.0 + 5.0 * Swing(Beat, 8.0);
					return Aimed(Projector, -3.0, GrazingElevation(Projector) + Size / 2.0, {.Pattern = ELaserPattern::Circle, .Beams = 0, .Width = Size, .Height = Size, .Level = 1.0});
				}
				case ELaserBank::Wing:
					return Aimed(Projector, -16.0, 11.0, {.Beams = 4, .Width = 24.0, .Roll = Projector.Side * 360.0 * Beat / 16.0, .Level = 0.7});
				case ELaserBank::Upper:
				case ELaserBank::Gaps:
					return {};
			}

			return {};
		}

		/**
		 * Act 2's opening: waves roll over the audience, from the low pair and from the lower projectors of every other
		 * column.
		 */
		TOptional<FLaserState> Waves(const FLaserProjector& Projector, const double Beat)
		{
			const bool bIsColumn = Projector.Bank == ELaserBank::Gaps && !IsUpper(Projector) && GapOf(Projector) % 2 == 0;

			if (Projector.Bank != ELaserBank::Low && !bIsColumn)
			{
				return {};
			}

			const double Height = bIsColumn ? 5.0 : 8.0;
			const double Phase = Projector.Side * 360.0 * Beat / (bIsColumn ? 8.0 : 4.0);

			return Aimed(Projector, -4.0, GrazingElevation(Projector) + Height / 2.0 + (bIsColumn ? GapOf(Projector) : 0.0), {.Beams = 0, .Width = bIsColumn ? 36.0 : 42.0, .Height = Height, .Phase = Phase, .Level = 1.0});
		}

		/**
		 * Act 2's second look: beams step along the low pair's fans and up the columns' upright ones, a step on every
		 * beat.
		 */
		TOptional<FLaserState> Chase(const FLaserProjector& Projector, const double Beat)
		{
			const double Step = FMath::FloorToDouble(Beat);

			if (Projector.Bank == ELaserBank::Low)
			{
				return Aimed(Projector, -4.0, 17.0, {.Beams = 8, .Width = 42.0, .Fill = 0.25, .Phase = Projector.Side * 45.0 * Step, .Level = 1.0});
			}

			if (Projector.Bank == ELaserBank::Gaps && !IsUpper(Projector))
			{
				return Aimed(Projector, -6.0, GrazingElevation(Projector) + 14.0, {.Beams = 6, .Width = 26.0, .Roll = 90.0, .Fill = 0.34, .Phase = 60.0 * (Step + GapOf(Projector)), .Level = 0.6});
			}

			return {};
		}

		/**
		 * Act 3's opening: the upper pair's fans come down over the audience as the low pair's go up through them.
		 */
		TOptional<FLaserState> Crown(const FLaserProjector& Projector, const double Beat)
		{
			switch (Projector.Bank)
			{
				case ELaserBank::Low:
					return Aimed(Projector, -4.0, 20.0 + 9.0 * Swing(Beat, 8.0), {.Beams = 7, .Width = 42.0, .Level = 1.0});
				case ELaserBank::Upper:
					return Aimed(Projector, -6.0, GrazingElevation(Projector) + 7.0 - 6.0 * Swing(Beat, 8.0), {.Beams = 7, .Width = 42.0, .Level = 1.0});
				case ELaserBank::Wing:
				case ELaserBank::Gaps:
					return {};
			}

			return {};
		}

		/**
		 * Act 3's second look: upright sheets sweep across the audience, the low pair's against the wing pair's.
		 */
		TOptional<FLaserState> Blades(const FLaserProjector& Projector, const double Beat)
		{
			if (Projector.Bank != ELaserBank::Low && Projector.Bank != ELaserBank::Wing)
			{
				return {};
			}

			const bool bIsLow = Projector.Bank == ELaserBank::Low;
			const double Tall = bIsLow ? 30.0 : 22.0;

			return Aimed(Projector, bIsLow ? -10.0 - 14.0 * Swing(Beat, 8.0) : -20.0 + 14.0 * Swing(Beat, 8.0), GrazingElevation(Projector) + Tall / 2.0, {.Beams = 0, .Width = Tall, .Roll = 90.0, .Level = 1.0});
		}

		/**
		 * The act's look for a projector, none where the act or the projector plays none.
		 */
		TOptional<FLaserState> ActLook(const FShowClock& Clock, const FLaserProjector& Projector)
		{
			const bool bIsOpening = Clock.Phrase % (BeatsPerAct / BeatsPerPhrase) == 0;

			switch (Clock.Act)
			{
				case 0:
					return bIsOpening ? Rise(Projector, Clock.PhraseBeat) : Tunnels(Projector, Clock.PhraseBeat);
				case 2:
					return bIsOpening ? Waves(Projector, Clock.PhraseBeat) : Chase(Projector, Clock.PhraseBeat);
				case 3:
					return bIsOpening ? Crown(Projector, Clock.PhraseBeat) : Blades(Projector, Clock.PhraseBeat);
				default:
					return {};
			}
		}

		/**
		 * An answer cue's look for a projector, by the beats since the cue began, none where the cue calls none of it.
		 */
		TOptional<FLaserState> CueLook(const ELaserCue Cue, const FLaserProjector& Projector, const double Beat)
		{
			const bool bIsColumn = Projector.Bank == ELaserBank::Gaps;

			switch (Cue)
			{
				case ELaserCue::Sheet:
				{
					if (Projector.Bank == ELaserBank::Low)
					{
						// Right over the heads, breathing slowly.
						return Aimed(Projector, -4.0, GrazingElevation(Projector) + 0.3 + 0.3 * Swing(Beat, 8.0), {.Beams = 0, .Width = 44.0, .Level = 1.0});
					}

					if (bIsColumn && !IsUpper(Projector) && GapOf(Projector) % 2 == 0)
					{
						// Each a little above the one inside it, with air between them for the lower ones to be seen
						// against.
						const double Above = 0.8 + 0.8 * GapOf(Projector) + 0.4 * Swing(Beat, 8.0, 0.2 * GapOf(Projector));
						return Aimed(Projector, -6.0, GrazingElevation(Projector) + Above, {.Beams = 0, .Width = 34.0, .Level = 1.0});
					}

					return {};
				}
				case ELaserCue::Split:
				{
					// From in over the centre line out to the sides.
					const double Out = Envelope::SoftFade(Beat, 0.0, 8.0);

					if (Projector.Bank == ELaserBank::Upper)
					{
						return Aimed(Projector, FMath::Lerp(-18.0, 6.0, Out), GrazingElevation(Projector) + 1.5, {.Beams = 5, .Width = 16.0, .Level = 1.0});
					}

					return bIsColumn && IsUpper(Projector) ? Aimed(Projector, FMath::Lerp(-20.0, 8.0, Out), 1.0 + GapOf(Projector), {.Beams = 3, .Width = 12.0, .Level = 0.6}) : TOptional<FLaserState>();
				}
				case ELaserCue::Orbit:
				{
					if (Projector.Bank == ELaserBank::Low)
					{
						const double Size = 28.0 + 3.0 * Swing(Beat, 4.0);
						return Aimed(Projector, -4.0 + 4.0 * Swing(Beat, 8.0), GrazingElevation(Projector) + Size / 2.0, {.Pattern = ELaserPattern::Circle, .Beams = 0, .Width = Size, .Height = Size, .Level = 1.0});
					}

					if (bIsColumn && IsUpper(Projector) && GapOf(Projector) == 0)
					{
						const double Size = 10.0 - 2.0 * Swing(Beat, 4.0);
						return Aimed(Projector, -8.0 - 4.0 * Swing(Beat, 8.0), GrazingElevation(Projector) + Size / 2.0, {.Pattern = ELaserPattern::Circle, .Beams = 0, .Width = Size, .Height = Size, .Level = 0.8});
					}

					return {};
				}
				case ELaserCue::Off:
					return {};
			}

			return {};
		}

		/**
		 * An act's laser colour: green, the line the eye sees best, for the opening, red, and orange.
		 */
		uint32 ActColor(const int32 Act)
		{
			switch (Act)
			{
				case 0:
					return ScoreColors::LaserGreen;
				case 2:
					return ScoreColors::LaserRed;
				default:
					return ScoreColors::LaserOrange;
			}
		}
	}

	FLaserState LaserAt(const FShowState& State, const FLaserProjector& Projector)
	{
		const FCueState& Cue = State.Cue;
		const bool bIsCued = Cue.Level > 0.5;
		FLaserState Look = (bIsCued ? CueLook(Cue.Cue.Laser, Projector, Cue.Beat) : ActLook(State.Clock, Projector)).Get(FLaserState());

		// The act's look comes up on the downbeat and fades out over the first half of the cue's rise, and the cue's
		// fades in over the second, so one figure never turns into the other in sight. As the cue goes, its look fades
		// out and nothing follows it: the lasers stay dark until the next downbeat.
		const bool bIsOver = !bIsCued && Cue.Level > 0.0 && Cue.Beat > AnswerMiddleBeat;
		const double Rising = bIsCued ? 1.0 : Envelope::Fade(State.Clock.PhraseBeat, 0.0, RiseBeats);
		Look.Level *= bIsOver ? 0.0 : Rising * FMath::Abs(2.0 * Cue.Level - 1.0);

		// Two colours at a time: the act's laser colour beside its key colour, and under a cue the gel beside the act's
		// accent.
		const bool bIsKey = Projector.Bank == ELaserBank::Wing || Projector.Bank == ELaserBank::Upper;
		const FLinearColor InAct = bIsKey ? State.Palette.Primary : ScoreColors::FromHex(ActColor(State.Clock.Act));
		const FLinearColor InCue = Projector.Bank == ELaserBank::Gaps ? State.Palette.Secondary : Cue.Cue.Gel;
		Look.Color = bIsCued ? InCue : InAct;

		return Look;
	}
}
