#include "HAL/IConsoleManager.h"

#include "Score.h"
#include "Score/FieldCue.h"
#include "Score/ScoreSteps.h"
#include "Stage/ShowAgain.h"
#include "StrobeField.h"

/**
 * The strobe field's programme: it is dark through the show but for the build's end and the
 * drop. Three chases run over the crowd to the back of the hall, a sparkle follows, the room
 * breathes in the dark, and the whole field strikes on the drop's first three beats and on
 * the accents after it. It builds by how many strobes flash and how wide, never by how fast.
 */
namespace Perihelion::Score
{
	namespace
	{
		/**
		 * The light of a hit, a share of the field's full light as it is trimmed: all of it, since light clothes in the
		 * crowd then show at a third of the picture's white, as under a real rig of this size. The haze under the roof
		 * goes pale with it; a smaller share leaves the roof darker behind the lamps, which burn out at any.
		 */
		TAutoConsoleVariable<float> HitLight(TEXT("Perihelion.Strobes.HitLight"), 1.0f, TEXT("The light of the strobe field's hits, a share of its full light, 0 to 1; the accents after the drop keep their share of a hit."), ShowsAgain());

		/**
		 * How long a beat of the score lasts, seconds.
		 */
		constexpr double SecondsPerBeat = 60.0 / Tempo;

		/**
		 * The tail of a chase's flashes, seconds: long enough that a row still
		 * glows as the next one strikes, so a band of light runs over the crowd.
		 */
		constexpr double ChaseTail = 0.25;

		/**
		 * The tail of a hit that the flames fire with, seconds: long enough that they have
		 * risen as it is over, and do not light the hall a second time right after it.
		 */
		constexpr double FlamesTail = 0.2;

		/**
		 * The cues, in the order they are struck. The hits fall on the gap
		 * columns' accents, and two more follow the drop's first.
		 */
		constexpr FFieldCue FieldCues[] = {
			{.Beat = 84.0, .Kind = EFieldCue::AlongTheHall, .Light = 0.1, .TailSeconds = ChaseTail, .Beats = 4.0},
			{.Beat = 88.0, .Kind = EFieldCue::AlongTheHall, .Light = 0.15, .TailSeconds = ChaseTail, .Beats = 2.0},
			{.Beat = 90.0, .Kind = EFieldCue::AlongTheHall, .Light = 0.25, .TailSeconds = ChaseTail, .Beats = 2.0},
			{.Beat = 92.0, .Kind = EFieldCue::Sparkle, .Light = 0.3, .Beats = 1.0},
			{.Beat = 96.0, .TailSeconds = FlamesTail},
			{.Beat = 97.0},
			{.Beat = 98.0},
			{.Beat = 104.0, .Light = 0.8},
			{.Beat = 112.0, .TailSeconds = FlamesTail},
			{.Beat = 116.0, .Kind = EFieldCue::ToTheMiddle, .Light = 0.3, .TailSeconds = ChaseTail, .Beats = 2.0},
			{.Beat = 120.0, .Light = 0.6},
		};

		/**
		 * The share of its full light the bar of an outer column is trimmed to: those strobes hang close over the upper
		 * tiers, which they would light six times as bright as the floor.
		 */
		constexpr double OuterTrim = 0.3;

		/**
		 * The cue the field plays on a beat, none where it is dark.
		 */
		const FFieldCue* CueOn(const double Beat)
		{
			const FFieldCue* Latest = nullptr;

			for (const FFieldCue& Cue : FieldCues)
			{
				if (Beat >= Cue.Beat && Beat < EndOf(Cue, SecondsPerBeat))
				{
					Latest = &Cue;
				}
			}

			return Latest;
		}
	}

	FStrobeState StrobeIn(const FFieldCue& Cue, const double BeatSeconds, const double Beat, const int32 Strobe)
	{
		const int32 Column = StrobeField::ColumnOf(Strobe);
		const bool bIsOuter = Column == 0 || Column == StrobeColumnCount - 1;
		const double Light = Cue.Kind == EFieldCue::Hit ? Cue.Light * FMath::Clamp(HitLight.GetValueOnAnyThread(), 0.0f, 1.0f) : Cue.Light;
		FStrobeState Look;
		Look.Intensity = FMath::Sqrt(Light * (bIsOuter ? OuterTrim : 1.0));
		Look.Plates = bIsOuter ? FMath::Sqrt(Light) : 0.0;
		Look.Mode = Cue.Kind == EFieldCue::Sparkle ? EStrobeMode::Sparkle : EStrobeMode::Flash;
		Look.TailSeconds = Cue.TailSeconds;
		Look.BeatSeconds = BeatSeconds;
		Look.SinceStart = (Beat - Cue.Beat) * BeatSeconds;

		if (Cue.Kind == EFieldCue::AlongTheHall || Cue.Kind == EFieldCue::Hit)
		{
			Look.SpreadAlong = Cue.Beats;
		}
		else if (Cue.Kind == EFieldCue::ToTheMiddle)
		{
			// The middle column is half the spread behind the outer ones, whichever side it is counted from.
			Look.SpreadAcross = (Column <= StrobeColumnCount / 2 ? 2.0 : -2.0) * Cue.Beats;
		}

		return Look;
	}

	FStrobeState StrobeAt(const FShowState& State, const int32 Strobe)
	{
		const FFieldCue* const Cue = CueOn(State.RoofBeat);

		return Cue ? StrobeIn(*Cue, SecondsPerBeat, State.RoofBeat, Strobe) : FStrobeState();
	}
}
