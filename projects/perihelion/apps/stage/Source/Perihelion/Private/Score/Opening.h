#pragma once

#include "CoreMinimal.h"

#include "PanelsLight.h"
#include "Score.h"
#include "ShowFrame.h"

namespace Perihelion
{
	class FMusic;
	class IScoreSource;
}

/**
 * The opening: what the stage plays before a show that is started from its beginning, a star that comes
 * out of the dark, the Earth that covers it, the artist's name on the ring it leaves, and one hit, which
 * is the show's first beat. It is counted on a clock of its own from 0, in beats of a tempo of its own
 * whatever score it leads into, and it always plays in real time. A pure function of that clock, as the score
 * is of the show's. Whatever else keys to it, a voice or a bed of sound, keys to the beats below.
 */
namespace Perihelion::Opening
{
	/**
	 * How many beats it lasts: fourteen bars.
	 */
	inline constexpr int32 Beats = 56;

	/**
	 * Its tempo, beats per minute.
	 */
	inline constexpr double Tempo = 128.0;

	/**
	 * How long it lasts, seconds: a whole number of the desk's steps.
	 */
	inline constexpr double LengthSeconds = Beats * 60.0 / Tempo;

	/**
	 * The unit the shots that run across the hall were drawn in, a share of the picture
	 * plane's, which is half the LED wall's height: 7.56 m, 152 px of the still they were drawn over.
	 */
	inline constexpr double ShotUnit = 0.889;

	/**
	 * The beat of the cut to the star's skin, close over its flowing surface.
	 */
	inline constexpr double SkinBeat = 12.0;

	/**
	 * The beat of the cut to the crossing, the whole sun in haze.
	 */
	inline constexpr double CrossingBeat = 20.0;

	/**
	 * The beat the Earth has covered the sun on, and of the cut to the ring that is left.
	 */
	inline constexpr double CoveredBeat = 30.2;

	/**
	 * The beat the name strikes on, whole, right across the ring. From
	 * here on the pictures follow from it, so it must be drawn by then.
	 */
	inline constexpr double NameBeat = 40.2;

	/**
	 * The beat everything goes dark on, the name too: the breath held before the hit.
	 */
	inline constexpr double BlackBeat = Beats - 1.0;

	/**
	 * How fast the front of the hit runs out from the LED wall's middle, metres a
	 * beat: over every screen and to the back of the hall within a beat and a half.
	 */
	inline constexpr double FrontSpeed = 55.0;

	/**
	 * The beat the announcement's greeting starts on, as the sun narrows to a crescent.
	 */
	inline constexpr double GreetingBeat = 28.0;

	/**
	 * The beat its welcome starts on: a bar before the name, so the artist
	 * is named as it comes, and the longest welcome ends before the dark.
	 */
	inline constexpr double WelcomeBeat = 36.0;

	/**
	 * The ember, linear: the one colour of the opening's light, which its hottest places run to white from.
	 */
	inline const FLinearColor Ember(1.0f, 0.235f, 0.045f);

	/**
	 * How long what it struck on the show's first beat rings on in the show,
	 * beats: two bars, after which the show is as it is without an opening.
	 */
	inline constexpr int32 RingBeats = 2 * Score::BeatsPerBar;

	/**
	 * The same, seconds.
	 */
	inline constexpr double RingSeconds = RingBeats * 60.0 / Tempo;

	/**
	 * The ember as a lamp or a pixel shows it in the hottest of the fire, sRGB: what the hit strikes everything in.
	 */
	inline constexpr uint32 Fire = 0xffa865;

	/**
	 * Seconds in beats.
	 */
	constexpr double BeatsOf(const double Seconds)
	{
		return Seconds * Tempo / 60.0;
	}

	/**
	 * Through how many of the last beats of the music it leads into the audience stands: those
	 * the show's clock runs through as the opening plays, all of them where it plays longer.
	 */
	int32 StoodBeatsOf(const FMusic& Music);

	/**
	 * The show's state at a moment of an opening that leads into a score, seconds
	 * since it began, and in that score's show from its first beat on.
	 */
	FShowState StateInto(const IScoreSource& Into, double Seconds);

	/**
	 * The state of the opening that leads into the built-in score and shows no name, as its source plays it.
	 */
	FShowState StateAt(double Seconds);

	/**
	 * Whether a state is one of the opening's own, before the show's first beat.
	 */
	bool IsPlaying(const FShowState& State);

	/**
	 * Hangs the trusses for a state of the opening's own: rising to the pose the score it leads into begins in.
	 */
	void Hang(const IScoreSource& Into, FShowFrame& Frame);

	/**
	 * Lights the heads for a state of the opening's own, each on its truss as that hangs and
	 * turning onto the mark the score it leads into begins with, and has the audience stand.
	 */
	void Light(const IScoreSource& Into, FShowFrame& Frame);

	/**
	 * The rig's frame for a state that `StateAt` gave, but for the light of the screens.
	 */
	FShowFrame RigFrom(const FShowState& State);

	/**
	 * How much of the lens's flares a state keeps, 0 to 1: none as the hit falls, since the ghosts of the strobes over
	 * the stage would stand in a row on the screens, and all of them again once it has rung out.
	 */
	double FlaresAt(const FShowState& State);

	/**
	 * How much of the lens's glare round every light a state keeps, 0 to 1: none while the name stands, so that nothing
	 * glows round a letter. It goes in the quarter of a beat before the name strikes, and is back with the hit.
	 */
	double GlareAt(const FShowState& State);

	/**
	 * The light the screens throw into the hall about them, linear, 1 for a panel's full white: the only light
	 * the opening has for its front rows and its haze. None in the show, whose lamps outshine it.
	 */
	struct FScreenGlow
	{
		/**
		 * The LED wall's.
		 */
		FLinearColor Wall = FLinearColor::Black;

		/**
		 * The wings'.
		 */
		FLinearColor Wings = FLinearColor::Black;

		/**
		 * The share of it the wings on the left have, 0 to 1: less as the Earth comes over them.
		 */
		double OnLeft = 1.0;

		/**
		 * The share of the wall's the haze beside it glows with, 0 or 1:
		 * none beside the ring and the name, whose black is the picture.
		 */
		double InHaze = 1.0;

		/**
		 * How many times over the front rows take the wall's: more under the sun, whose
		 * disc is far brighter than the wall's mean that this light is taken from.
		 */
		double WallOnRows = 1.0;

		/**
		 * The same of the wings': more as their fire climbs, and less under the sun, which lights the middle.
		 */
		double WingsOnRows = 1.0;

		/**
		 * Whether two are the same.
		 */
		bool operator==(const FScreenGlow& Other) const = default;
	};

	/**
	 * That light for a state whose panels give a light.
	 */
	FScreenGlow GlowAt(const FShowState& State, const FPanelsLight& Light);
}
