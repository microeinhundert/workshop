#pragma once

#include "CoreMinimal.h"

/**
 * What the opening's sound is built by: the moments of the opening its bed follows, for the Generator that computes it.
 */
namespace Perihelion::OpeningSound
{
	/**
	 * How loud the opening is: a multiple of the one mix its sounds are computed in, the heart, the bed, the
	 * brass that answers the name, the hit and the voice alike. So what each is beside the others is the
	 * mix's, and this the level: the most that leaves the hit 3 dB under full scale at the loudest View.
	 */
	inline constexpr double Level = 1.41;

	/**
	 * One stroke of the heart, as it is heard.
	 */
	struct FHeartBeat
	{
		/**
		 * The moment it falls on, seconds since the opening began.
		 */
		double Seconds = 0.0;

		/**
		 * How loud it is in the mix, a multiple of the beat's own level.
		 */
		double Gain = 0.0;

		/**
		 * Whether the glitch tears it: it is laid into the bed then, which stutters, and not over it.
		 */
		bool bIsTorn = false;
	};

	/**
	 * The strokes, each at the light's own beat and as strong as the light has it, softer
	 * where the sun has just come and under the name, where the bed beats with them.
	 */
	PERIHELION_API TArray<FHeartBeat> HeartBeats();

	/**
	 * One step of the glitch between the skin and the sun, as it is heard.
	 */
	struct FGlitchStep
	{
		/**
		 * The moment it starts at, seconds since the opening began.
		 */
		double From = 0.0;

		/**
		 * How long it lasts, seconds.
		 */
		double Seconds = 0.0;

		/**
		 * Whether any of the picture is torn: the bed stutters then.
		 */
		bool bIsTorn = false;

		/**
		 * Whether the sun is whole already.
		 */
		bool bIsSunWhole = false;
	};

	/**
	 * The moments of the opening its bed of sound follows, seconds since the opening began.
	 */
	struct FMarks
	{
		/**
		 * How long a beat lasts.
		 */
		double Beat = 0.0;

		/**
		 * The first beat of the star's skin, by which most of the LED wall has caught fire.
		 */
		double Skin = 0.0;

		/**
		 * How much later each pair of wings catches than the one within it.
		 */
		double SkinApart = 0.0;

		/**
		 * The steps of the glitch the skin breaks into the sun by.
		 */
		TArray<FGlitchStep> Glitch;

		/**
		 * The sun is whole.
		 */
		double Crossing = 0.0;

		/**
		 * The Earth has covered the sun, and the ring is all that is left.
		 */
		double Covered = 0.0;

		/**
		 * The name strikes.
		 */
		double Name = 0.0;

		/**
		 * How much later each pair of blades strikes than the one within it.
		 */
		double BladesApart = 0.0;

		/**
		 * The heart beats again, under the name.
		 */
		double HeartBack = 0.0;

		/**
		 * The longest announcement has ended: the last rise climbs from here.
		 */
		double Spoken = 0.0;

		/**
		 * Everything goes dark, and silent.
		 */
		double Black = 0.0;

		/**
		 * The hit, which is the show's first beat and the opening's end.
		 */
		double Hit = 0.0;

		/**
		 * How long the hit rings on in the show.
		 */
		double Ring = 0.0;

		/**
		 * How many pairs of wings there are.
		 */
		int32 Ranks = 0;
	};

	/**
	 * How long a welcome of an announcement may last, seconds: the room the bed leaves it, and with
	 * `WelcomeToleranceSeconds` the length the stage speaks a welcome up to. The Launcher measures each welcome it made
	 * and serves none longer than this (its `LONGEST_WELCOME`, which a test of the Launcher holds to this figure), so
	 * the stage's own bound is for whatever else serves an announcement.
	 */
	inline constexpr double LongestWelcomeSeconds = 5.0;

	/**
	 * How much longer than that a welcome may be and still be spoken, seconds: the bed
	 * takes a beat, nearly half a second, to come back after the longest welcome's
	 * end, so a welcome this much over is still spoken into the room the bed leaves.
	 */
	inline constexpr double WelcomeToleranceSeconds = 0.25;

	/**
	 * How long the brass lasts that answers the name, seconds.
	 */
	inline constexpr double AnswerSeconds = 3.6;

	/**
	 * The moment that brass begins to swell at, seconds since the opening began: just
	 * after the announcement's last word, whose moment is given, however long it is;
	 * or after the longest there may be, where none is known or none is spoken.
	 */
	PERIHELION_API double AnswerAt(TOptional<double> SpokenUntil = {});

	/**
	 * The opening's moments.
	 */
	PERIHELION_API FMarks Marks();
}
