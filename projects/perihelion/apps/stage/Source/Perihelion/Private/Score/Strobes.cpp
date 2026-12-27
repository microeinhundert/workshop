#include "HAL/IConsoleManager.h"

#include "Score.h"
#include "Score/ScoreSteps.h"
#include "Stage/ShowAgain.h"
#include "StrobeField.h"

/**
 * The strobe field's programme: it is dark through the show but for the build's end and the drop. Three chases run over
 * the crowd to the back of the hall, a sparkle follows, the room breathes in the dark, and the whole field strikes on
 * the drop's first three beats and on the accents after it. It builds by how many strobes flash and how wide, never by
 * how fast.
 */
namespace Perihelion::Score
{
	namespace
	{
		/**
		 * How the field plays one of its cues.
		 */
		enum class EFieldCue : uint8
		{
			/**
			 * Every strobe at once.
			 */
			Hit,

			/**
			 * Row after row, from the stage to the back of the hall.
			 */
			AlongTheHall,

			/**
			 * Column after column, from both sides to the middle.
			 */
			ToTheMiddle,

			/**
			 * A few strobes at a time, all over the field.
			 */
			Sparkle
		};

		/**
		 * The light of a hit, a share of the field's full light as it is trimmed: all of it, since light clothes in the
		 * crowd then show at a third of the picture's white, as under a real rig of this size. The haze under the roof
		 * goes pale with it; a smaller share leaves the roof darker behind the lamps, which burn out at any.
		 */
		TAutoConsoleVariable<float> HitLight(TEXT("Perihelion.Strobes.HitLight"), 1.0f, TEXT("The light of the strobe field's hits, a share of its full light, 0 to 1; the accents after the drop keep their share of a hit."), ShowsAgain());

		/**
		 * One cue of the field.
		 */
		struct FFieldCue
		{
			/**
			 * The beat it is struck on.
			 */
			double Beat = 0.0;

			/**
			 * What it does.
			 */
			EFieldCue Kind = EFieldCue::Hit;

			/**
			 * Its light: a hit's a share of `HitLight`, another's of the field's full light as it is trimmed.
			 */
			double Light = 1.0;

			/**
			 * How long the light takes to die away, seconds.
			 */
			double TailSeconds = 0.0;

			/**
			 * How long a chase or a sparkle runs, or the opening's hit down the hall, beats.
			 */
			double Beats = 0.0;
		};

		/**
		 * The tail of a chase's flashes, seconds: long enough that a row still glows as the next one strikes, so a band
		 * of light runs over the crowd.
		 */
		constexpr double ChaseTail = 0.25;

		/**
		 * The cues, in the order they are struck. The hits fall on the gap columns' accents, two more follow the drop's
		 * first, and it alone has a tail, with the smoke and the confetti in the air.
		 */
		constexpr FFieldCue FieldCues[] = {
			{.Beat = 84.0, .Kind = EFieldCue::AlongTheHall, .Light = 0.1, .TailSeconds = ChaseTail, .Beats = 4.0},
			{.Beat = 88.0, .Kind = EFieldCue::AlongTheHall, .Light = 0.15, .TailSeconds = ChaseTail, .Beats = 2.0},
			{.Beat = 90.0, .Kind = EFieldCue::AlongTheHall, .Light = 0.25, .TailSeconds = ChaseTail, .Beats = 2.0},
			{.Beat = 92.0, .Kind = EFieldCue::Sparkle, .Light = 0.3, .Beats = 1.0},
			{.Beat = 96.0, .TailSeconds = 0.2},
			{.Beat = 97.0},
			{.Beat = 98.0},
			{.Beat = 104.0, .Light = 0.8},
			{.Beat = 112.0},
			{.Beat = 116.0, .Kind = EFieldCue::ToTheMiddle, .Light = 0.3, .TailSeconds = ChaseTail, .Beats = 2.0},
			{.Beat = 120.0, .Light = 0.6},
		};

		/**
		 * The hit a show that comes out of the opening begins with: the whole field once, row after row with the front
		 * that runs down the hall, with a tail that dies away in the fireballs' light.
		 */
		constexpr FFieldCue OpeningHit = {.TailSeconds = 0.3, .Beats = 1.0};

		/**
		 * The share of its full light the bar of an outer column is trimmed to: those strobes hang close over the upper
		 * tiers, which they would light six times as bright as the floor.
		 */
		constexpr double OuterTrim = 0.3;

		/**
		 * The beat a cue is over on, its last flash and its tail played out.
		 */
		constexpr double EndOf(const FFieldCue& Cue)
		{
			constexpr double FlashSeconds = 0.05;

			return Cue.Kind == EFieldCue::Sparkle ? Cue.Beat + Cue.Beats : Cue.Beat + Cue.Beats + (FlashSeconds + Cue.TailSeconds) * Tempo / 60.0 + 0.1;
		}

		/**
		 * The cue the field plays on a beat, none where it is dark.
		 */
		const FFieldCue* CueOn(const double Beat)
		{
			const FFieldCue* Latest = nullptr;

			for (const FFieldCue& Cue : FieldCues)
			{
				if (Beat >= Cue.Beat && Beat < EndOf(Cue))
				{
					Latest = &Cue;
				}
			}

			return Latest;
		}
	}

	FStrobeState StrobeAt(const FShowState& State, const int32 Strobe)
	{
		FStrobeState Look;
		const bool bIsOpeningHit = State.OpeningSeconds && State.RoofBeat < EndOf(OpeningHit);
		const FFieldCue* const Cue = bIsOpeningHit ? &OpeningHit : CueOn(State.RoofBeat);

		if (!Cue)
		{
			return Look;
		}

		const int32 Column = StrobeField::ColumnOf(Strobe);
		const bool bIsOuter = Column == 0 || Column == StrobeColumnCount - 1;
		const double Light = Cue->Kind == EFieldCue::Hit ? Cue->Light * FMath::Clamp(HitLight.GetValueOnAnyThread(), 0.0f, 1.0f) : Cue->Light;
		Look.Intensity = FMath::Sqrt(Light * (bIsOuter ? OuterTrim : 1.0));
		Look.Plates = bIsOuter ? FMath::Sqrt(Light) : 0.0;
		Look.Mode = Cue->Kind == EFieldCue::Sparkle ? EStrobeMode::Sparkle : EStrobeMode::Flash;
		Look.TailSeconds = Cue->TailSeconds;
		Look.SinceStart = (State.RoofBeat - Cue->Beat) * 60.0 / Tempo;

		if (Cue->Kind == EFieldCue::AlongTheHall || bIsOpeningHit)
		{
			Look.SpreadAlong = Cue->Beats;
		}
		else if (Cue->Kind == EFieldCue::ToTheMiddle)
		{
			// The middle column is half the spread behind the outer ones, whichever side it is counted from.
			Look.SpreadAcross = (Column <= StrobeColumnCount / 2 ? 2.0 : -2.0) * Cue->Beats;
		}

		return Look;
	}
}
