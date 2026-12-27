#pragma once

#include "CoreMinimal.h"

#include "Score.h"
#include "ShowFrame.h"

/**
 * The opening: what the stage plays before a show that is started from its beginning, a slow build out of the dark to
 * the artist's name on the LED wall and one hit, which is the show's first beat. It is counted on a clock of its own
 * from 0, in the score's beats, and it always plays in real time. A pure function of that clock, as the score is of the
 * show's. Whatever else keys to it, a voice or a bed of sound, keys to the beats below.
 */
namespace Perihelion::Opening
{
	/**
	 * How many beats it lasts: fourteen bars.
	 */
	inline constexpr int32 Beats = 56;

	/**
	 * How long it lasts, seconds: a whole number of the desk's steps.
	 */
	inline constexpr double LengthSeconds = Beats * 60.0 / Score::Tempo;

	/**
	 * The beat the light comes in on: small, on a long orbit round a sun far off, in a hall that has been dark but for
	 * that sun's spark on the LED wall and the runners under its roof.
	 */
	inline constexpr double WallBeat = 12.0;

	/**
	 * The beat the lasers open over the audience on, as the orbit tightens.
	 */
	inline constexpr double LasersBeat = 28.0;

	/**
	 * The beat the light falls into its sun on: the name comes up letter by letter as the sun rises behind it.
	 */
	inline constexpr double NameBeat = 40.0;

	/**
	 * The beat everything but the name starts to go dark on.
	 */
	inline constexpr double PullBeat = 48.0;

	/**
	 * The beat it is dark by: the name stands alone for the bar and more before the hit.
	 */
	inline constexpr double BlackBeat = 51.0;

	/**
	 * The beat the announcement's greeting starts on: the voice comes with the lasers.
	 */
	inline constexpr double GreetingBeat = LasersBeat;

	/**
	 * The beat its welcome starts on: a bar before the name, so the artist is named as the first letters come up, and
	 * the longest welcome ends before the dark.
	 */
	inline constexpr double WelcomeBeat = NameBeat - Score::BeatsPerBar;

	/**
	 * The blue of the night, sRGB: the shafts that stand in the dark.
	 */
	inline constexpr uint32 Night = 0x3a70ff;

	/**
	 * The pale blue of the lasers, the falling light and the stars, sRGB.
	 */
	inline constexpr uint32 Ice = 0x7ac4ff;

	/**
	 * The gold of the sun, sRGB.
	 */
	inline constexpr uint32 Gold = 0xffb347;

	/**
	 * How long what it struck on the show's first beat rings on in the show, beats: two bars, after which the show is
	 * as it is without an opening.
	 */
	inline constexpr int32 RingBeats = 2 * Score::BeatsPerBar;

	/**
	 * The same, seconds.
	 */
	inline constexpr double RingSeconds = RingBeats * 60.0 / Score::Tempo;

	/**
	 * The show's state at a moment of the opening, seconds since it began, and in the show it led into while it rings
	 * on.
	 */
	FShowState StateAt(double Seconds);

	/**
	 * Whether a state is one of the opening's own, before the show's first beat.
	 */
	bool IsPlaying(const FShowState& State);

	/**
	 * The rig's frame for a state of the opening's own, but for the light of the screens (`Score::RigFrom`).
	 */
	FShowFrame RigFrom(const FShowState& State);

	/**
	 * Lays what the opening struck over the first beats of the show it led into.
	 */
	void RingOn(FShowFrame& Frame);
}
