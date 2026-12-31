#pragma once

#include "Containers/StaticArray.h"
#include "CoreMinimal.h"

#include "Crowd/CrowdLayout.h"
#include "PerihelionCrowd.h"
#include "ShowFrame.h"

namespace Perihelion
{
	class FMusic;
}

/**
 * How the crowd moves to the show: a pool of animation tracks, each played on the GPU for every person who stands on
 * it, and the function that says what each track does at a moment of the show.
 *
 * The floor is cut into bands by distance from the stage. The music reaches each band later by the time sound takes to
 * travel there, so a band moves on the beat it hears: a cue ripples from the barrier to the back within a fraction of a
 * beat, as it does in a real hall. Each band has its own tracks, each with a character (its timing, its eagerness,
 * whether its people film on phones, whether it plays mirrored), and every person is put on one track of their band.
 * Everything here is a pure function of the music that plays, the time in it and the desk's crowd state.
 */
namespace Perihelion::CrowdMotion
{
	/**
	 * The bands the floor is cut into, front to back.
	 */
	inline constexpr int32 BandCount = 8;

	/**
	 * How deep each band is, metres.
	 */
	inline constexpr double BandDepth = 8.0;

	/**
	 * The tracks of a band, the phone holders' first.
	 */
	inline constexpr int32 TracksPerBand = 12;

	/**
	 * How many of a band's tracks play the phone holders.
	 */
	inline constexpr int32 PhoneTracksPerBand = 3;

	/**
	 * The tracks, after the bands', of the people who stand at the
	 * barrier and hold its rail, empty-handed and in the first band.
	 */
	inline constexpr int32 RailTrackCount = 3;

	/**
	 * The first of them.
	 */
	inline constexpr int32 FirstRailTrack = BandCount * TracksPerBand;

	/**
	 * The tracks of the whole floor.
	 */
	inline constexpr int32 TrackCount = FirstRailTrack + RailTrackCount;

	/**
	 * The speed of sound in the hall's air, metres a second.
	 */
	inline constexpr double SpeedOfSound = 343.0;

	/**
	 * Where the sound comes from along the floor: the PA's hangs at the stage's front edge.
	 */
	inline constexpr double SoundSourceZ = 5.5;

	/**
	 * How long a person takes to change from one motion of the whole body to another, beats.
	 */
	inline constexpr double ChangeBeats = 0.5;

	/**
	 * How long their arms take to change, beats: long enough to be
	 * brought up over the head, or down from it, close by the body.
	 */
	inline constexpr double ArmsChangeBeats = 1.0;

	/**
	 * What one track is like: fixed for the whole show.
	 */
	struct FTrackCharacter
	{
		/**
		 * The band it plays in.
		 */
		int32 Band = 0;

		/**
		 * Whether its people hold phones.
		 */
		bool bHoldsPhone = false;

		/**
		 * Whether it plays every motion mirrored, left for right;
		 * never for phone holders, whose phone is in the right hand.
		 */
		bool bIsMirrored = false;

		/**
		 * Whether its people hold the barrier's rail where others stand
		 * or bounce with their hands before them; they never jump.
		 */
		bool bHoldsRail = false;

		/**
		 * Whether it bounces at half time, on every other beat.
		 */
		bool bIsHalfTime = false;

		/**
		 * What the arms of its people do in a drop: one hand up or both, open,
		 * pointing or as fists, or clapping before the chin or over the head.
		 */
		EPerihelionCrowdMotion Drop = EPerihelionCrowdMotion::HandsUp;

		/**
		 * What they do as the flames fire: thrown up wide on a few
		 * tracks, whose people need the room, close on the others.
		 */
		EPerihelionCrowdMotion Cheer = EPerihelionCrowdMotion::HandsUp;

		/**
		 * How its people hold a phone up: before the face, or over the heads before them.
		 */
		EPerihelionCrowdMotion Filming = EPerihelionCrowdMotion::PhoneUp;

		/**
		 * Whether they film the drops of the music too, while everyone round them jumps, and the flames after them.
		 */
		bool bFilmsDrops = false;

		/**
		 * Where its motions sit against the beat: whole beats into a clip,
		 * and the fraction by which its people are early (negative) or late.
		 */
		double PhaseBeats = 0.0;

		/**
		 * How readily its people join in, 0 to 1: it shifts the energy each of them feels by up to a fifth either way.
		 */
		double Eagerness = 0.5;
	};

	/**
	 * What one layer of a track plays (`CrowdAssets::ELayer`).
	 */
	struct FLayerPose
	{
		/**
		 * The motion it plays, of the crowd's repertoire.
		 */
		EPerihelionCrowdMotion Motion = EPerihelionCrowdMotion::IdleSway;

		/**
		 * Where in the motion the layer is, beats, counted on from loop to loop (`ClipSeconds`).
		 */
		double Beat = 0.0;

		/**
		 * How much of it shows over the layers below, 0 to 1: the body layer always 1, a layer that plays nothing 0.
		 */
		double Weight = 0.0;

		/**
		 * Whether two layers play the same, field for field.
		 */
		bool operator==(const FLayerPose& Other) const = default;
	};

	/**
	 * The pose a track plays at one moment: its layers, and its phones' screens.
	 */
	struct FTrackPose
	{
		/**
		 * The layers, indexed by `CrowdAssets::ELayer`.
		 */
		TStaticArray<FLayerPose, CrowdAssets::LayerCount> Layers;

		/**
		 * How bright a raised phone's screen is, 0 to 1.
		 */
		double ScreenLevel = 0.0;

		/**
		 * What the track plays on one of its layers.
		 */
		const FLayerPose& Layer(const CrowdAssets::ELayer Which) const
		{
			return Layers[static_cast<int32>(Which)];
		}
	};

	/**
	 * Whether a motion holds a phone up to film.
	 */
	bool IsFilming(EPerihelionCrowdMotion Motion);

	/**
	 * How far a pose has carried its people away, 0 (standing, listening) to 1 (jumping, arms up).
	 */
	double Excitement(const FTrackPose& Pose);

	/**
	 * The band of a point of the floor, by its distance along the floor.
	 */
	int32 BandOf(double Z);

	/**
	 * How long the music takes to reach the middle of a band, seconds.
	 */
	double HearingDelay(int32 Band);

	/**
	 * The character of a track, 0 to `TrackCount - 1`: band by band,
	 * the phone holders' tracks first, and those at the rail last.
	 */
	const FTrackCharacter& Character(int32 Track);

	/**
	 * The track each of the people of the layout plays on, in their order: one of their band's, a
	 * phone holder's track exactly when they hold a phone, and of those the one whose nearest player
	 * stands farthest, so nobody moves in step with a neighbour; someone at work, on the calmest.
	 */
	TArray<int32> TracksOf(TConstArrayView<CrowdLayout::FPerson> People);

	/**
	 * The tracks of one kind, phone holders' or not, of the whole floor:
	 * each crowd mesh, with a phone or without, plays only its own kind.
	 */
	constexpr int32 KindTrackCount(const bool bHoldsPhone)
	{
		return bHoldsPhone ? BandCount * PhoneTracksPerBand : BandCount * (TracksPerBand - PhoneTracksPerBand) + RailTrackCount;
	}

	/**
	 * A track's index among the tracks of its kind, 0 to `KindTrackCount - 1`, band by
	 * band and those at the rail last: the index its kind's crowd mesh knows it by.
	 */
	int32 KindIndexOf(int32 Track);

	/**
	 * Where in a clip a layer is, seconds, for its place in the motion, beats:
	 * the motion loops every `LoopBeats` over the clip's `PlayLength` seconds.
	 */
	double ClipSeconds(double Beat, double LoopBeats, double PlayLength);

	/**
	 * Whether a beat of the music, 0 to its last, is one the audience stands
	 * waiting for the show through (`FCrowdState::StoodBeats`).
	 */
	bool IsWaitingBeat(const FMusic& Music, int32 Beat, const FCrowdState& Desk);

	/**
	 * The beat of the music from which on a hall whose show is over (`FCrowdState::EndSeconds`) comes to rest,
	 * the first whole one from its end on: a change of motion starts on a beat. None while the show is not over.
	 */
	TOptional<double> RestBeat(const FMusic& Music, const FCrowdState& Desk);

	/**
	 * The beat of the music at a time of it, seconds, which runs on past the end of a show that is over.
	 */
	double BeatAt(const FMusic& Music, double ShowSeconds, const FCrowdState& Desk);

	/**
	 * The energy the hall has at a beat of the music, 0 to 1: the desk's where it holds one, that of an audience that
	 * waits, in which everyone stands and looks and the phones are up, and the music's otherwise.
	 */
	double EnergyAt(const FMusic& Music, int32 Beat, const FCrowdState& Desk);

	/**
	 * What a track plays at a time of the music: what it decided at the beat its band hears now, changing from
	 * what it decided at the beat before, the change eased in and out. A body changing plays the motion it
	 * leaves on `PreviousBody`, fading out over `ChangeBeats`; arms change over `ArmsChangeBeats`, those
	 * that go over the head or come from there by the raise recorded for them, those that a body takes up
	 * from its sides by `TakeUpHands`, the one they leave on `FadingArms` under the new one fading in.
	 * Once the show is over everyone lets their arms down and stands, as each band hears it end.
	 */
	FTrackPose PoseAt(const FTrackCharacter& Track, const FMusic& Music, double ShowSeconds, const FCrowdState& Desk);
}
