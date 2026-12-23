#pragma once

#include "Containers/StaticArray.h"
#include "CoreMinimal.h"

#include "Crowd/CrowdLayout.h"
#include "PerihelionCrowd.h"
#include "ShowFrame.h"

/**
 * How the crowd moves to the show: a pool of animation tracks, each played on the GPU for every person who stands on
 * it, and the function that says what each track does at a moment of the show.
 *
 * The floor is cut into bands by distance from the stage. The music reaches each band later by the time sound takes to
 * travel there, so a band moves on the beat it hears: a cue ripples from the barrier to the back within a fraction of a
 * beat, as it does in a real hall. Each band has its own tracks, each with a character (its timing, its eagerness,
 * whether its people film on phones, whether it plays mirrored), and every person is put on one track of their band.
 * Everything here is a pure function of the show time and the desk's crowd state.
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
	 * The tracks of the whole floor.
	 */
	inline constexpr int32 TrackCount = BandCount * TracksPerBand;

	/**
	 * The speed of sound in the hall's air, metres a second.
	 */
	inline constexpr double SpeedOfSound = 343.0;

	/**
	 * Where the sound comes from along the floor: the PA's hangs at the stage's front edge.
	 */
	inline constexpr double SoundSourceZ = 5.5;

	/**
	 * How long a person takes to change from one motion to another, beats.
	 */
	inline constexpr double ChangeBeats = 0.5;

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
		 * Whether it plays every motion mirrored, left for right; never for phone holders, whose phone is in the right
		 * hand.
		 */
		bool bIsMirrored = false;

		/**
		 * Whether it bounces at half time, on every other beat.
		 */
		bool bIsHalfTime = false;

		/**
		 * Whether its people clap in a drop rather than throw their hands up.
		 */
		bool bClaps = false;

		/**
		 * Where its motions sit against the beat: whole beats into a clip, and the fraction by which its people are
		 * early (negative) or late.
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
	 * The character of a track, 0 to `TrackCount - 1`: band by band, the phone holders' tracks first.
	 */
	const FTrackCharacter& Character(int32 Track);

	/**
	 * The track each of the people of the layout plays on, in their order: one of their band's, a phone holder's track
	 * exactly when they hold a phone, and of those the one whose nearest player stands farthest, so nobody moves in
	 * step with a neighbour; someone at work, on the calmest.
	 */
	TArray<int32> TracksOf(TConstArrayView<CrowdLayout::FPerson> People);

	/**
	 * The tracks of one kind, phone holders' or not, of the whole floor: each crowd mesh, with a phone or without,
	 * plays only its own kind.
	 */
	constexpr int32 KindTrackCount(const bool bHoldsPhone)
	{
		return BandCount * (bHoldsPhone ? PhoneTracksPerBand : TracksPerBand - PhoneTracksPerBand);
	}

	/**
	 * A track's index among the tracks of its kind, 0 to `KindTrackCount - 1`, band by band: the index its kind's crowd
	 * mesh knows it by.
	 */
	int32 KindIndexOf(int32 Track);

	/**
	 * Where in a clip a layer is, seconds, for its place in the motion, beats: the motion loops every `LoopBeats` over
	 * the clip's `PlayLength` seconds.
	 */
	double ClipSeconds(double Beat, double LoopBeats, double PlayLength);

	/**
	 * The energy the music gives the crowd at a beat of the score, 0 to 1: high through the driving acts and higher in
	 * every drop (the phrase's second half) and as the flames fire; low through the quiet acts 1 and 4.
	 */
	double MusicEnergy(int32 Beat);

	/**
	 * What a track plays at a show time: what it decided at the beat its band hears now, changing over `ChangeBeats`
	 * from what it decided at the beat before, the change eased in and out. A body changing plays the motion it leaves
	 * on `PreviousBody`, fading out; arms changing from one motion to another play the one they leave on `FadingArms`,
	 * under the new one fading in.
	 */
	FTrackPose PoseAt(const FTrackCharacter& Track, double ShowSeconds, const FCrowdState& Desk);
}
