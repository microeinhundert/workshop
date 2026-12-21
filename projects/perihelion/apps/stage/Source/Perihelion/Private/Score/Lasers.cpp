#include "Score.h"

#include "Score/ScoreColors.h"
#include "Score/ScoreSteps.h"

namespace Perihelion::Score
{
	namespace
	{
		/** The beats each fan pattern runs before the next takes over: four patterns in every act. */
		constexpr int32 PatternBeats = 8;

		/** The output of the lasers at full in the score's units: acts 0 and 3 run the low pair at full, act 2 at three quarters, acts 1, 4 and 5 keep them dark. */
		constexpr double FullOutput = 2.1;
		constexpr double ActTwoOutput = 1.55;

		/** The wing and upper pairs run a little under the low pair, the gap columns' projectors a little under those; a cue's look runs its bank a little under full. */
		constexpr double WingShare = 0.76;
		constexpr double UpperShare = 0.82;
		constexpr double GapShare = 0.7;
		constexpr double CueOutput = 1.95;

		/** The part of the act's key colour the wing and upper pairs mix in, and the gap columns' projectors of the act's second colour. */
		constexpr float KeyColorShare = 0.35f;

		/** The Tunnel lights every beam at a little over half: the low pair's turning cone and the others' fans. */
		constexpr double ConeShare = 0.55;

		/** The beats the Ladder pattern's light stays in one gap of each side before it moves one gap out. */
		constexpr double GapStepBeats = 2.0;

		/** The beam's place across its projector's fan, -1 to 1. */
		double Across(const FLaserProjector& Projector, const int32 Beam)
		{
			return static_cast<double>(Beam) / (Projector.Beams - 1) * 2.0 - 1.0;
		}

		/** Whether a projector of the gap columns is its column's upper one. */
		bool IsUpper(const FLaserProjector& Projector)
		{
			return (Projector.Index - ReferenceLaserProjectorCount) % Backdrop::ColumnProjectors == 1;
		}

		/** Whether a pattern lights a projector at all. */
		bool IsLit(const ELaserPattern Pattern, const FLaserProjector& Projector)
		{
			const bool bIsSwayOrTunnel = Pattern == ELaserPattern::Sway || Pattern == ELaserPattern::Tunnel;

			switch (Projector.Bank)
			{
				case ELaserBank::Low:
					return true;
				case ELaserBank::Wing:
					return bIsSwayOrTunnel;
				case ELaserBank::Upper:
					return !bIsSwayOrTunnel;
				case ELaserBank::Gaps:
					return Pattern == ELaserPattern::Comb || Pattern == ELaserPattern::Ladder || IsUpper(Projector) == (Pattern == ELaserPattern::Tunnel);
			}

			return false;
		}

		/** Whether a cue's laser look runs on a projector: the bank it names, and the gap columns' projectors with it, the lower ones in the sheet and the upper ones in the split. */
		bool IsCued(const ELaserCue Cue, const FLaserProjector& Projector)
		{
			switch (Cue)
			{
				case ELaserCue::Sheet:
					return Projector.Bank == ELaserBank::Wing || (Projector.Bank == ELaserBank::Gaps && !IsUpper(Projector));
				case ELaserCue::Split:
					return Projector.Bank == ELaserBank::Upper || (Projector.Bank == ELaserBank::Gaps && IsUpper(Projector));
				case ELaserCue::Orbit:
					return Projector.Bank == ELaserBank::Low || Projector.Bank == ELaserBank::Gaps;
				case ELaserCue::Off:
					return false;
			}

			return false;
		}

		/** A beam's bearing (radians off the line toward the audience, toward the projector's outside), its rise (the tangent of its elevation) and its share of the projector's output. */
		struct FBeamShape
		{
			double Bearing = 0.0;
			double Rise = 0.0;
			double Share = 0.0;
		};

		/** A gap column projector's fan in a pattern: flat sheets and crossing fans just over the audience's heads, the uppers aiming in, and an upright fan in the Ladder that steps out a gap at a time. */
		FBeamShape GapPatternShape(const FLaserState& Laser, const FLaserProjector& Projector, const int32 Beam, const double Phase, const double Lit)
		{
			const double Offset = Across(Projector, Beam);
			const double Height = IsUpper(Projector) ? 1.0 : -1.0;

			switch (Laser.Pattern)
			{
				case ELaserPattern::Sway:
					return FBeamShape{0.36 * Offset + 0.21 * FMath::Sin(Phase), 0.035 + 0.02 * FMath::Cos(Phase), Lit};

				case ELaserPattern::Comb:
					return FBeamShape{0.3 * Offset - 0.08 + 0.12 * Height * FMath::Sin(Phase), 0.06 + 0.05 * Height + 0.04 * Offset * Height, Beam % 2 == 0 ? Lit : 0.0};

				case ELaserPattern::Tunnel:
					return FBeamShape{-0.31 + 0.22 * Offset + 0.06 * FMath::Cos(Phase), 0.11 + 0.05 * FMath::Sin(Phase + Offset), Lit};

				case ELaserPattern::Ladder:
				{
					// Out from the wall to the outermost gap and back in, a gap every two beats: eight steps, one phrase.
					const int32 Out = RigLayout::GapColumns()[Projector.Gap.Get(0)].Out;
					const int32 Step = FMath::FloorToInt32(Laser.Phase / 360.0 * BeatsPerPhrase / GapStepBeats) % (2 * Backdrop::WingsPerSide - 2);
					const int32 LitOut = Step < Backdrop::WingsPerSide ? Step : 2 * Backdrop::WingsPerSide - 2 - Step;
					return FBeamShape{0.05 * FMath::Sin(Phase), 0.04 + 0.21 * (Offset + 1.0) / 2.0 + 0.05 * Height, Out == LitOut ? Lit : 0.0};
				}
			}

			return FBeamShape();
		}

		FBeamShape PatternShape(const FLaserState& Laser, const FLaserProjector& Projector, const int32 Beam)
		{
			const double Phase = FMath::DegreesToRadians(Laser.Phase);
			const double Offset = Across(Projector, Beam);
			const double Lit = Laser.Pattern == ELaserPattern::Tunnel ? ConeShare : 1.0;

			switch (Projector.Bank)
			{
				case ELaserBank::Wing:
				{
					const bool bIsOn = Laser.Pattern == ELaserPattern::Sway ? Beam % 2 == 0 : Beam % 3 != 1;
					return FBeamShape{-0.49 + 0.39 * Offset + 0.11 * FMath::Sin(Phase), 0.083 + 0.134 * Offset * FMath::Cos(Phase) + 0.055 * FMath::Sin(Phase), bIsOn ? Lit : 0.0};
				}

				case ELaserBank::Upper:
					return FBeamShape{-0.32 + 0.41 * Offset + 0.09 * FMath::Cos(Phase), -0.19 + 0.078 * Offset * FMath::Sin(Phase) + 0.034 * FMath::Cos(Phase), Beam % 2 == 0 ? Lit : 0.0};

				case ELaserBank::Gaps:
					return GapPatternShape(Laser, Projector, Beam, Phase, Lit);

				case ELaserBank::Low:
					break;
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

		/** A gap column projector's look in a cue: a flat sheet from the lower ones, a fan split into two from the upper ones, and a small orbit from each in the Orbit. */
		FBeamShape GapCueShape(const FLaserState& Laser, const FLaserProjector& Projector, const int32 Beam, const double Phase)
		{
			const double Offset = Across(Projector, Beam);

			switch (Laser.Cue)
			{
				case ELaserCue::Sheet:
					return FBeamShape{-0.12 + 0.44 * Offset, 0.025 + 0.06 * FMath::Sin(Phase), 1.0};

				case ELaserCue::Split:
					return FBeamShape{-0.2 + 0.5 * Offset, 0.12 + 0.09 * FMath::Abs(Offset) * FMath::Cos(Phase), Beam == Projector.Beams / 2 ? 0.0 : 1.0};

				case ELaserCue::Orbit:
				{
					const double Around = Beam * UE_DOUBLE_TWO_PI / Projector.Beams + Phase;
					return FBeamShape{-0.1 + 0.18 * FMath::Cos(Around), 0.12 + 0.09 * FMath::Sin(Around), 0.61};
				}

				case ELaserCue::Off:
					return FBeamShape();
			}

			return FBeamShape();
		}

		FBeamShape CueShape(const FLaserState& Laser, const FLaserProjector& Projector, const int32 Beam)
		{
			const double Phase = FMath::DegreesToRadians(Laser.CuePhase);
			const double Offset = Across(Projector, Beam);

			if (Projector.Bank == ELaserBank::Gaps)
			{
				return GapCueShape(Laser, Projector, Beam, Phase);
			}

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

		/** A bank's share of the act's output. */
		double BankShare(const ELaserBank Bank)
		{
			switch (Bank)
			{
				case ELaserBank::Low:
					return 1.0;
				case ELaserBank::Wing:
					return WingShare;
				case ELaserBank::Upper:
					return UpperShare;
				case ELaserBank::Gaps:
					return GapShare;
			}

			return 0.0;
		}
	}

	FLaserState LaserAt(const FShowState& State, const FLaserProjector& Projector)
	{
		const FShowClock& Clock = State.Clock;
		const int32 Act = Clock.Act;
		const double Output = Act == 1 || Act >= 4 ? 0.0 : Act == 2 ? ActTwoOutput : FullOutput;

		FLaserState Laser;
		Laser.Pattern = static_cast<ELaserPattern>(FMath::FloorToInt32(FMath::Fmod(Clock.Beat, static_cast<double>(BeatsPerAct)) / PatternBeats) % 4);
		Laser.Phase = FMath::Fmod(Clock.Beat * 360.0 / BeatsPerPhrase, 360.0);
		Laser.bIsCued = IsCued(State.Cue.Cue.Laser, Projector);
		Laser.Cue = State.Cue.Cue.Laser;
		Laser.CueLevel = State.Cue.Level;
		Laser.CuePhase = State.Cue.Beat * 360.0 / 8.0;

		const double Base = IsLit(Laser.Pattern, Projector) ? Output * BankShare(Projector.Bank) : 0.0;
		Laser.Level = (Base * (1.0 - Laser.CueLevel) + (Laser.bIsCued ? CueOutput * Laser.CueLevel : 0.0)) / FullOutput;

		const FLinearColor ActColor = ScoreColors::FromHex(Act == 0 ? ScoreColors::LaserGreen : Act == 2 ? ScoreColors::LaserRed : ScoreColors::LaserOrange);
		const FLinearColor BankColor = Projector.Bank == ELaserBank::Low ? ActColor : FMath::Lerp(ActColor, Projector.Bank == ELaserBank::Gaps ? State.Palette.Secondary : State.Palette.Primary, KeyColorShare);
		Laser.Color = FMath::Lerp(BankColor, State.Cue.Cue.Gel, static_cast<float>(Laser.CueLevel));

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
