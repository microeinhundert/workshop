#pragma once

#include "CoreMinimal.h"

#include "Crowd/CrowdLayout.h"
#include "PerihelionCrowd.h"
#include "ShowFrame.h"

/**
 * How the crowd moves to the show: a pool of animation tracks, each played on the GPU for every person who stands on it, and the function that says what each track does at a moment of the show.
 *
 * The floor is cut into bands by distance from the stage. The music reaches each band later by the time sound takes to travel there, so a band moves on the beat it hears: a cue ripples from the
 * barrier to the back within a fraction of a beat, as it does in a real hall. Each band has its own tracks, each with a character (its timing, its eagerness, whether its people film on phones,
 * whether it plays mirrored), and every person is put on one track of their band. Everything here is a pure function of the show time and the desk's crowd state.
 */
namespace Perihelion::CrowdMotion
{
	/** The bands the floor is cut into, front to back, and how deep each is, metres. */
	inline constexpr int32 BandCount = 8;
	inline constexpr double BandDepth = 8.0;

	/** The tracks of a band: the first `PhoneTracksPerBand` play the phone holders. */
	inline constexpr int32 TracksPerBand = 12;
	inline constexpr int32 PhoneTracksPerBand = 3;

	/** The tracks of the whole floor. */
	inline constexpr int32 TrackCount = BandCount * TracksPerBand;

	/** The speed of sound in the hall's air, metres a second. */
	inline constexpr double SpeedOfSound = 343.0;

	/** Where the sound comes from along the floor: the PA's hangs at the stage's front edge. */
	inline constexpr double SoundSourceZ = 5.5;

	/** How long a person takes to change from one motion to another, beats. */
	inline constexpr double ChangeBeats = 0.5;

	/** What one track is like: fixed for the whole show. */
	struct FTrackCharacter
	{
		/** The band it plays in. */
		int32 Band = 0;

		/** Whether its people hold phones. */
		bool bHoldsPhone = false;

		/** Whether it plays every motion mirrored, left for right; never for phone holders, whose phone is in the right hand. */
		bool bIsMirrored = false;

		/** Whether it bounces at half time, on every other beat. */
		bool bIsHalfTime = false;

		/** Whether its people clap in a drop rather than throw their hands up. */
		bool bClaps = false;

		/** Where its motions sit against the beat: whole beats into a clip, and the fraction by which its people are early (negative) or late. */
		double PhaseBeats = 0.0;

		/** How readily its people join in, 0 to 1: it shifts the energy each of them feels by up to a fifth either way. */
		double Eagerness = 0.5;
	};

	/** The pose a track plays at one moment. */
	struct FTrackPose
	{
		/** The whole-body motion, and where in it the track is, beats. */
		EPerihelionCrowdMotion Body = EPerihelionCrowdMotion::IdleSway;
		double BodyBeat = 0.0;

		/** The whole-body motion it is changing from, and how far the change has gone, 0 to 1 (1 when it is not changing). */
		EPerihelionCrowdMotion PreviousBody = EPerihelionCrowdMotion::IdleSway;
		double BodyChange = 1.0;

		/** The arm layer's motion, where in it the track is, beats, and how much of it shows over the body, 0 to 1. */
		EPerihelionCrowdMotion Arms = EPerihelionCrowdMotion::HandsUp;
		double ArmsBeat = 0.0;
		double ArmsWeight = 0.0;

		/** How bright a raised phone's screen is, 0 to 1. */
		double ScreenLevel = 0.0;
	};

	/** The band of a point of the floor, by its distance along the floor. */
	int32 BandOf(double Z);

	/** How long the music takes to reach the middle of a band, seconds. */
	double HearingDelay(int32 Band);

	/** The character of a track, 0 to `TrackCount - 1`: band by band, the phone holders' tracks first. */
	const FTrackCharacter& Character(int32 Track);

	/** The track a person of the layout plays on: one of their band's, a phone holder's track exactly when they hold a phone, spread evenly over the band's tracks of that kind. */
	int32 TrackOf(const CrowdLayout::FPerson& Person, int32 PersonIndex);

	/**
	 * The energy the music gives the crowd at a beat of the score, 0 to 1: high through the driving acts and higher in every drop (the phrase's second half) and as the flames fire; low through
	 * the quiet acts 1 and 4.
	 */
	double MusicEnergy(int32 Beat);

	/** What a track plays at a show time: what it decided at the beat its band hears now, changing over `ChangeBeats` from what it decided at the beat before. */
	FTrackPose PoseAt(const FTrackCharacter& Track, double ShowSeconds, const FCrowdState& Desk);
}
