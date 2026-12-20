#include "Score.h"

#include "Score/ScoreColors.h"

namespace Perihelion::Score
{
	namespace
	{
		/** The beats each fan pattern runs before the next takes over: four patterns in every act. */
		constexpr int32 PatternBeats = 8;

		/** The output of the lasers at full in the score's units: acts 0 and 3 run the low pair at full, act 2 at three quarters, acts 1, 4 and 5 keep them dark. */
		constexpr double FullOutput = 2.1;
		constexpr double ActTwoOutput = 1.55;

		/** The wing and upper pairs run a little under the low pair; a cue's look runs its pair a little under full. */
		constexpr double WingShare = 0.76;
		constexpr double UpperShare = 0.82;
		constexpr double CueOutput = 1.95;

		/** The part of the act's key colour the wing and upper pairs mix in. */
		constexpr float KeyColorShare = 0.35f;

		/** The low pair's turning cone lights every beam at a little over half. */
		constexpr double ConeShare = 0.55;

		/** The beam's place across its projector's fan, -1 to 1. */
		double Across(const FLaserProjector& Projector, const int32 Beam)
		{
			return static_cast<double>(Beam) / (Projector.Beams - 1) * 2.0 - 1.0;
		}

		/** Whether a pattern lights a pair at all. */
		bool IsLit(const ELaserPattern Pattern, const int32 Pair)
		{
			const bool bIsSwayOrTunnel = Pattern == ELaserPattern::Sway || Pattern == ELaserPattern::Tunnel;

			return Pair == 0 || (Pair == 1 ? bIsSwayOrTunnel : !bIsSwayOrTunnel);
		}

		/** Which pair a cue's laser look runs on. */
		TOptional<int32> CuedPair(const ELaserCue Cue)
		{
			switch (Cue)
			{
				case ELaserCue::Sheet:
					return 1;

				case ELaserCue::Split:
					return 2;

				case ELaserCue::Orbit:
					return 0;

				default:
					return {};
			}
		}

		/** A beam's bearing (radians off the line toward the audience, toward the projector's outside), its rise (the tangent of its elevation) and its share of the projector's output. */
		struct FBeamShape
		{
			double Bearing = 0.0;
			double Rise = 0.0;
			double Share = 0.0;
		};

		FBeamShape PatternShape(const FLaserState& Laser, const FLaserProjector& Projector, const int32 Beam)
		{
			const double Phase = FMath::DegreesToRadians(Laser.Phase);
			const double Offset = Across(Projector, Beam);
			const double Lit = Laser.Pattern == ELaserPattern::Tunnel ? ConeShare : 1.0;

			if (Projector.Pair == 1)
			{
				const bool bIsOn = Laser.Pattern == ELaserPattern::Sway ? Beam % 2 == 0 : Beam % 3 != 1;
				return FBeamShape{-0.49 + 0.39 * Offset + 0.11 * FMath::Sin(Phase), 0.083 + 0.134 * Offset * FMath::Cos(Phase) + 0.055 * FMath::Sin(Phase), bIsOn ? Lit : 0.0};
			}

			if (Projector.Pair == 2)
			{
				return FBeamShape{-0.32 + 0.41 * Offset + 0.09 * FMath::Cos(Phase), -0.19 + 0.078 * Offset * FMath::Sin(Phase) + 0.034 * FMath::Cos(Phase), Beam % 2 == 0 ? Lit : 0.0};
			}

			switch (Laser.Pattern)
			{
				case ELaserPattern::Sway:
					return FBeamShape{Offset * (0.54 + 0.12 * FMath::Sin(Phase)) - 0.34, 0.22 + 0.083 * FMath::Sin(Phase) + 0.117 * FMath::Cos(Phase) * Offset, Beam % 3 == 0 ? Lit : 0.0};

				case ELaserPattern::Comb:
					return FBeamShape{Offset * 0.64 - 0.31, 0.23 + 0.155 * Offset * FMath::Cos(Phase) + 0.092 * (Beam % 2), Beam % 4 < 2 ? Lit : 0.0};

				case ELaserPattern::Tunnel:
				{
					const double Around = Beam * UE_DOUBLE_TWO_PI / MaximumLaserBeams + Phase;
					return FBeamShape{FMath::Cos(Around) * 0.33 - 0.31, 0.285 + 0.208 * FMath::Sin(Around), Lit};
				}

				case ELaserPattern::Ladder:
					return FBeamShape{Offset * 0.55 - 0.38, 0.21 + 0.055 * FMath::Sin(Phase * 2.0) + 0.087 * (Beam % 2), Beam % 6 < 2 ? Lit : 0.0};
			}

			return FBeamShape();
		}

		FBeamShape CueShape(const FLaserState& Laser, const FLaserProjector& Projector, const int32 Beam)
		{
			const double Phase = FMath::DegreesToRadians(Laser.CuePhase);
			const double Offset = Across(Projector, Beam);

			switch (Laser.Cue)
			{
				case ELaserCue::Sheet:
					return FBeamShape{-0.53 + 0.47 * Offset, 0.04 + 0.105 * FMath::Sin(Phase), 1.0};

				case ELaserCue::Split:
					return FBeamShape{-0.35 + 0.42 * Offset, -0.22 + 0.12 * Offset * FMath::Cos(Phase), Beam % 3 == 1 ? 0.0 : 1.0};

				case ELaserCue::Orbit:
				{
					const double Around = Beam * UE_DOUBLE_TWO_PI / Projector.Beams + Phase;
					return FBeamShape{-0.23 + 0.46 * FMath::Cos(Around), 0.27 + 0.16 * FMath::Sin(Around * 2.0), 0.61};
				}

				default:
					return FBeamShape();
			}
		}
	}

	FLaserState LaserAt(const FShowState& State, const FLaserProjector& Projector)
	{
		const FShowClock& Clock = State.Clock;
		const int32 Act = Clock.Act;
		const double Output = Act == 1 || Act >= 4 ? 0.0 : Act == 2 ? ActTwoOutput : FullOutput;
		const double PairShare = Projector.Pair == 0 ? 1.0 : Projector.Pair == 2 ? UpperShare : WingShare;
		const TOptional<int32> CuedOn = CuedPair(State.Cue.Cue.Laser);

		FLaserState Laser;
		Laser.Pattern = static_cast<ELaserPattern>(FMath::FloorToInt32(FMath::Fmod(Clock.Beat, static_cast<double>(BeatsPerAct)) / PatternBeats) % 4);
		Laser.Phase = FMath::Fmod(Clock.Beat * 360.0 / BeatsPerPhrase, 360.0);
		Laser.bIsCued = CuedOn.IsSet() && *CuedOn == Projector.Pair;
		Laser.Cue = State.Cue.Cue.Laser;
		Laser.CueLevel = State.Cue.Level;
		Laser.CuePhase = State.Cue.Beat * 360.0 / 8.0;

		const double Base = IsLit(Laser.Pattern, Projector.Pair) ? Output * PairShare : 0.0;
		Laser.Level = (Base * (1.0 - Laser.CueLevel) + (Laser.bIsCued ? CueOutput * Laser.CueLevel : 0.0)) / FullOutput;

		const FLinearColor ActColor = ScoreColors::FromHex(Act == 0 ? ScoreColors::LaserGreen : Act == 2 ? ScoreColors::LaserRed : ScoreColors::LaserOrange);
		const FLinearColor PairColor = Projector.Pair == 0 ? ActColor : FMath::Lerp(ActColor, State.Palette.Primary, KeyColorShare);
		Laser.Color = FMath::Lerp(PairColor, State.Cue.Cue.Gel, static_cast<float>(Laser.CueLevel));

		return Laser;
	}

	FLaserBeam LaserBeamAt(const FLaserState& Laser, const FLaserProjector& Projector, const int32 Beam)
	{
		FBeamShape Shape = PatternShape(Laser, Projector, Beam);

		if (Laser.bIsCued && Laser.CueLevel > 0.0)
		{
			const FBeamShape Cue = CueShape(Laser, Projector, Beam);
			Shape.Bearing = FMath::Lerp(Shape.Bearing, Cue.Bearing, Laser.CueLevel);
			Shape.Rise = FMath::Lerp(Shape.Rise, Cue.Rise, Laser.CueLevel);
			Shape.Share = FMath::Lerp(Shape.Share, Cue.Share, Laser.CueLevel);
		}

		FLaserBeam Result;
		Result.Pan = Projector.Side * FMath::RadiansToDegrees(Shape.Bearing);
		Result.Tilt = FMath::RadiansToDegrees(FMath::Atan(Shape.Rise));
		Result.Level = Laser.Level * Shape.Share;

		return Result;
	}
}
