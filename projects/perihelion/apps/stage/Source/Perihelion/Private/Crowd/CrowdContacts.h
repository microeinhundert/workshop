#pragma once

#include "Containers/StaticArray.h"
#include "CoreMinimal.h"

#if WITH_EDITOR

#include "Crowd/BodyVolumes.h"
#include "Crowd/PersonLife.h"
#include "Score.h"
#include "ShowFrame.h"

class UPerihelionCrowd;

namespace Perihelion
{
	class FCrowdPose;
	class FMusic;

	namespace CrowdMotion
	{
		struct FTrackPose;
	}
}

/**
 * Who of the crowd passes through whom, and through what of the hall, over the whole loop of the built-in score, which
 * its floor is settled for: every person as bars (`BodyVolumes`) in the pose their track gives them, moment by moment.
 */
namespace Perihelion::CrowdContacts
{
	/**
	 * How often a moment is looked at, a second: four times in each of the clips' own frames. The fastest hand goes
	 * under a hand's thickness from one to the next, so none passes through anything unseen.
	 */
	inline constexpr int32 MomentsPerSecond = 128;

	/**
	 * What of two bodies met, the parts of `EBodyPart` told apart as the eye does.
	 */
	enum class EGroup : uint8
	{
		/**
		 * The head and the neck.
		 */
		Head,

		/**
		 * The trunk.
		 */
		Trunk,

		/**
		 * An arm down to the wrist.
		 */
		Arm,

		/**
		 * A hand, or the phone in it.
		 */
		Hand,

		/**
		 * A leg or a foot.
		 */
		Leg,

		/**
		 * The hair.
		 */
		Hair,
	};

	/**
	 * The groups of `EGroup`.
	 */
	inline constexpr int32 GroupCount = 6;

	/**
	 * The group a part belongs to.
	 */
	EGroup GroupOf(EBodyPart Part);

	/**
	 * Where a person of the crowd stands and which track moves them.
	 */
	struct FStanding
	{
		/**
		 * From their mesh's space to Unreal's world.
		 */
		FTransform Placement = FTransform::Identity;

		/**
		 * Which body of the cast they are.
		 */
		int32 Body = 0;

		/**
		 * Whether they hold a phone.
		 */
		bool bHoldsPhone = false;

		/**
		 * The track they play on.
		 */
		int32 Track = 0;

		/**
		 * Which of the crowd's people they are, by which they look about, breathe and lean on their own (`PersonLife`),
		 * as whoever stands near a lens does; `INDEX_NONE` leaves them to their track.
		 */
		int32 Person = INDEX_NONE;

		/**
		 * How far to their left of the way they face the stage lies, degrees.
		 */
		double StageYaw = 0.0;
	};

	/**
	 * The deepest that a group of one person went into a group of another.
	 */
	struct FMeeting
	{
		/**
		 * The person whose group is named first.
		 */
		int32 First = 0;

		/**
		 * The other person.
		 */
		int32 Second = 0;

		/**
		 * What of the first.
		 */
		EGroup FirstGroup = EGroup::Head;

		/**
		 * What of the other.
		 */
		EGroup SecondGroup = EGroup::Head;

		/**
		 * How deep at the deepest, centimetres.
		 */
		float Depth = 0.0f;

		/**
		 * When, seconds of the show.
		 */
		float Seconds = 0.0f;

		/**
		 * For how many moments deeper than asked.
		 */
		int32 Moments = 0;

		/**
		 * Where, in Unreal's world, centimetres.
		 */
		FVector3f Where = FVector3f::ZeroVector;

		/**
		 * The way the first would have to go to come free, of unit length.
		 */
		FVector3f Away = FVector3f::ZeroVector;

		/**
		 * The Views that saw it large enough to tell, a bit each in `EPerihelionView`'s order.
		 */
		uint32 SeenBy = 0;
	};

	/**
	 * What to look for.
	 */
	struct FQuestion
	{
		/**
		 * How deep two people may press into each other unremarked, centimetres.
		 */
		double Allowed = 0.0;

		/**
		 * The moments a second.
		 */
		int32 MomentsPerSecond = CrowdContacts::MomentsPerSecond;

		/**
		 * From when, seconds of the show.
		 */
		double From = 0.0;

		/**
		 * Until when: the whole loop unless asked otherwise.
		 */
		double Until = Score::LoopSeconds;

		/**
		 * What the desk does with the crowd: it leaves it to the music unless asked otherwise.
		 */
		FCrowdState Desk;
	};

	/**
	 * The bodies of a crowd as the measure sees them, and every track's pose at any moment.
	 */
	class FBodies
	{
	public:
		/**
		 * Reads a crowd the Generator has written.
		 */
		explicit FBodies(const UPerihelionCrowd& Crowd);

		/**
		 * The bars of a body of the cast, with a phone or without.
		 */
		const TArray<FBodyVolume>& Volumes(const int32 Body, const bool bHoldsPhone) const
		{
			return ByMesh[2 * Body + (bHoldsPhone ? 1 : 0)];
		}

		/**
		 * The most bars any body has.
		 */
		int32 MostVolumes() const
		{
			return Most;
		}

		/**
		 * What poses the tracks, one for each thread that asks.
		 */
		TUniquePtr<FCrowdPose> Poser() const;

		/**
		 * Writes one pose's bones in the mesh's space, `BoneCount` of them.
		 */
		void Pose(FCrowdPose& Poser, const CrowdMotion::FTrackPose& Pose, bool bIsMirrored, TArrayView<FTransform> Bones) const;

		/**
		 * Writes the bones of somebody who lives on their own at a moment of the show: their track's pose with what
		 * they do themselves laid over it, as the stage draws whoever stands near the lens.
		 */
		void PoseAlive(FCrowdPose& Poser, const FStanding& Person, const FMusic& Music, double ShowSeconds, const FCrowdState& Desk, TArrayView<FTransform> Bones) const;

		/**
		 * Writes every track's bones in the mesh's space at a moment of the show, track
		 * by track, `BoneCount` each, the crowd left to the music or held by the desk.
		 */
		void PosesAt(FCrowdPose& Poser, const FMusic& Music, double ShowSeconds, TArray<FTransform>& Poses, const FCrowdState& Desk = {}) const;

		/**
		 * The bones of the cast's skeleton.
		 */
		int32 BoneCount() const
		{
			return Parents.Num();
		}

	private:
		/**
		 * Takes the bones of a pose from their parents' space to the mesh's.
		 */
		void ToMesh(TArrayView<FTransform> Bones) const;

		/**
		 * The crowd, which its owner keeps.
		 */
		const UPerihelionCrowd& Crowd;

		/**
		 * What lays a person's own life over a pose.
		 */
		PersonLife::FLaidOver Life;

		/**
		 * The bars by body, empty-handed and with a phone.
		 */
		TArray<TArray<FBodyVolume>> ByMesh;

		/**
		 * Each bone's parent.
		 */
		TArray<int32> Parents;

		/**
		 * The most bars any body has.
		 */
		int32 Most = 0;
	};

	/**
	 * Every meeting of the standing people over the loop, the deepest
	 * of each pair of groups of each pair of people, the deepest first.
	 */
	TArray<FMeeting> Find(const FBodies& Bodies, TConstArrayView<FStanding> People, const FQuestion& Question);

	/**
	 * The deepest that a body went into itself.
	 */
	struct FSelfMeeting
	{
		/**
		 * The one part.
		 */
		EBodyPart First = EBodyPart::Head;

		/**
		 * The other.
		 */
		EBodyPart Second = EBodyPart::Head;

		/**
		 * How deep, centimetres of a body as its mesh has it.
		 */
		float Depth = 0.0f;

		/**
		 * The track that moved it.
		 */
		int32 Track = 0;

		/**
		 * The body of the cast.
		 */
		int32 Body = 0;

		/**
		 * When, seconds of the show.
		 */
		float Seconds = 0.0f;
	};

	/**
	 * The deepest one posed body goes into itself: a forearm, a hand or a phone into anything but its own arm.
	 */
	FSelfMeeting Within(TConstArrayView<FBodyVolume> Volumes, TConstArrayView<FPosedVolume> Posed);

	/**
	 * Every track on every body of the cast that goes into itself deeper than allowed at any moment of the show, the
	 * deepest of each, the deepest first. It does not depend on who stands where, so it holds for everyone at once.
	 */
	TArray<FSelfMeeting> FindWithin(const FBodies& Bodies, int32 BodyCount, double Allowed);
}

#endif
