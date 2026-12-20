#include "Misc/AutomationTest.h"

#include "Crowd/CrowdLayout.h"
#include "Crowd/CrowdMotion.h"

#if WITH_DEV_AUTOMATION_TESTS

BEGIN_DEFINE_SPEC(FCrowdMotionSpec, "Perihelion.CrowdMotion", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

/** A beat of the score at 128 beats a minute, seconds. */
static constexpr double Beat = 60.0 / 128.0;

/** The first drop of the show: beat 8 of the first phrase, in act 0. */
static constexpr double FirstDrop = 8.0 * Beat;

/** A beat in the quiet act 1: beat 4 of its first phrase. */
static constexpr double QuietMoment = (32.0 + 4.0) * Beat;

/** The desk's crowd state when the programmer leaves the crowd to the music. */
const Perihelion::FCrowdState FollowsMusic;

/** A track of a band whose people throw their arms up in the first drop, if the band has one. */
int32 EagerTrack(const int32 Band) const
{
	using namespace Perihelion::CrowdMotion;

	for (int32 Track = Band * TracksPerBand; Track < (Band + 1) * TracksPerBand; ++Track)
	{
		if (PoseAt(Character(Track), FirstDrop + 2.0, FollowsMusic).ArmsWeight == 1.0)
		{
			return Track;
		}
	}

	return INDEX_NONE;
}

END_DEFINE_SPEC(FCrowdMotionSpec)

void FCrowdMotionSpec::Define()
{
	using namespace Perihelion;
	using namespace Perihelion::CrowdMotion;

	Describe(TEXT("The tracks"), [this]() {
		It(TEXT("cuts the floor into eight bands from the barrier back"), [this]() {
			TestEqual(TEXT("The barrier's band"), BandOf(7.0), 0);
			TestEqual(TEXT("A band 30 m back"), BandOf(36.0), 3);
			TestEqual(TEXT("The back's band"), BandOf(70.4), 7);
		});

		It(TEXT("puts every person on a track of their band, phone holders on phone tracks, and uses every track"), [this]() {
			const TArray<CrowdLayout::FPerson> Crowd = CrowdLayout::Lay(2026, {1.80, 1.67});
			TArray<int32> PeoplePerTrack;
			PeoplePerTrack.SetNumZeroed(TrackCount);

			for (int32 Index = 0; Index < Crowd.Num(); ++Index)
			{
				const int32 Track = TrackOf(Crowd[Index], Index);
				const FTrackCharacter& Character = CrowdMotion::Character(Track);

				if (Character.Band != BandOf(Crowd[Index].Position.Z) || Character.bHoldsPhone != Crowd[Index].bHoldsPhone)
				{
					AddError(FString::Printf(TEXT("Person %d at %.1f m on track %d of band %d"), Index, Crowd[Index].Position.Z, Track, Character.Band));

					return;
				}

				++PeoplePerTrack[Track];
			}

			for (int32 Track = 0; Track < TrackCount; ++Track)
			{
				TestTrue(FString::Printf(TEXT("Track %d plays for %d people"), Track, PeoplePerTrack[Track]), PeoplePerTrack[Track] > 0);
			}
		});

		It(TEXT("mirrors about half the tracks and times each a little off the beat"), [this]() {
			int32 Mirrored = 0;

			for (int32 Track = 0; Track < TrackCount; ++Track)
			{
				Mirrored += Character(Track).bIsMirrored ? 1 : 0;
				const double OffBeat = Character(Track).PhaseBeats - FMath::RoundToDouble(Character(Track).PhaseBeats);
				TestTrue(FString::Printf(TEXT("Track %d is %.3f beats off"), Track, OffBeat), FMath::Abs(OffBeat) <= 0.08);
			}

			TestTrue(FString::Printf(TEXT("%d of %d mirrored"), Mirrored, TrackCount), Mirrored >= TrackCount / 3 && Mirrored <= 2 * TrackCount / 3);
		});
	});

	Describe(TEXT("The music"), [this]() {
		It(TEXT("drives the crowd harder in a drop than before it, and lets it rest in the quiet acts"), [this]() {
			TestTrue(TEXT("The first drop over its verse"), MusicEnergy(8) > MusicEnergy(4));
			TestTrue(TEXT("Act 1 under act 0"), MusicEnergy(36) < MusicEnergy(4) - 0.2);
			TestTrue(TEXT("Act 4 under act 3"), MusicEnergy(132) < MusicEnergy(100) - 0.2);
		});

		It(TEXT("keeps the quiet acts' people on their feet and raises phones there"), [this]() {
			int32 PhonesUp = 0;

			for (int32 Track = 0; Track < TrackCount; ++Track)
			{
				const FTrackPose Pose = PoseAt(Character(Track), QuietMoment + 2.0 * Beat, FollowsMusic);
				TestTrue(FString::Printf(TEXT("Track %d's body in act 1 is not jumping"), Track), Pose.Body != EPerihelionCrowdMotion::Jump);
				PhonesUp += Pose.Arms == EPerihelionCrowdMotion::PhoneUp && Pose.ArmsWeight == 1.0 ? 1 : 0;

				if (!Character(Track).bHoldsPhone)
				{
					TestEqual(FString::Printf(TEXT("Track %d's screen, with no phone"), Track), Pose.ScreenLevel, 0.0);
				}
			}

			TestEqual(TEXT("Phones up in act 1"), PhonesUp, BandCount * PhoneTracksPerBand);
		});

		It(TEXT("sets some of the floor jumping in the last act's drop"), [this]() {
			int32 Jumping = 0;

			for (int32 Track = 0; Track < TrackCount; ++Track)
			{
				Jumping += PoseAt(Character(Track), (160.0 + 10.0) * Beat, FollowsMusic).Body == EPerihelionCrowdMotion::Jump ? 1 : 0;
			}

			TestTrue(FString::Printf(TEXT("%d tracks jumping"), Jumping), Jumping >= TrackCount / 4);
		});
	});

	Describe(TEXT("The ripple"), [this]() {
		It(TEXT("reaches the back of the floor by the time sound takes, within half a beat"), [this]() {
			TestEqual(TEXT("The barrier's delay"), HearingDelay(0), (6.81 + 4.0 - 5.5) / 343.0, 0.0001);
			TestTrue(FString::Printf(TEXT("%.3f s from front to back"), HearingDelay(7) - HearingDelay(0)), HearingDelay(7) - HearingDelay(0) > 0.1 && HearingDelay(7) - HearingDelay(0) < 0.5 * Beat);
		});

		It(TEXT("raises a band's arms only once the drop has reached it, and fully within the change"), [this]() {
			for (const int32 Band : {0, 7})
			{
				const int32 Track = EagerTrack(Band);

				if (!TestNotEqual(FString::Printf(TEXT("An eager track of band %d"), Band), Track, int32(INDEX_NONE)))
				{
					return;
				}

				const double Heard = FirstDrop + HearingDelay(Band);
				const FTrackPose Before = PoseAt(Character(Track), Heard - 0.01, FollowsMusic);
				const FTrackPose During = PoseAt(Character(Track), Heard + 0.5 * ChangeBeats * Beat, FollowsMusic);
				const FTrackPose After = PoseAt(Character(Track), Heard + ChangeBeats * Beat + 0.01, FollowsMusic);
				TestEqual(FString::Printf(TEXT("Band %d's arms before the drop reaches it"), Band), Before.ArmsWeight, 0.0);
				TestTrue(FString::Printf(TEXT("Band %d's arms rising, %.2f"), Band, During.ArmsWeight), During.ArmsWeight > 0.0 && During.ArmsWeight < 1.0);
				TestEqual(FString::Printf(TEXT("Band %d's arms after the change"), Band), After.ArmsWeight, 1.0);
			}
		});
	});

	Describe(TEXT("The desk"), [this]() {
		It(TEXT("stills the floor at a held energy of 0, phones up, and jumps it at 1"), [this]() {
			FCrowdState Still;
			Still.bIsEnergyHeld = true;
			Still.Energy = 0.0;
			FCrowdState Wild = Still;
			Wild.Energy = 1.0;

			for (int32 Track = 0; Track < TrackCount; ++Track)
			{
				const FTrackPose StillPose = PoseAt(Character(Track), FirstDrop + 2.0, Still);
				const FTrackPose WildPose = PoseAt(Character(Track), FirstDrop + 2.0, Wild);
				TestTrue(FString::Printf(TEXT("Track %d held still sways"), Track), StillPose.Body == EPerihelionCrowdMotion::IdleSway);
				TestEqual(FString::Printf(TEXT("Track %d held still, its arms"), Track), StillPose.ArmsWeight, Character(Track).bHoldsPhone ? 1.0 : 0.0);
				TestTrue(FString::Printf(TEXT("Track %d held wild jumps"), Track), WildPose.Body == EPerihelionCrowdMotion::Jump);
			}
		});
	});

	Describe(TEXT("A held moment"), [this]() {
		It(TEXT("gives every track the same pose at the same time"), [this]() {
			for (int32 Track = 0; Track < TrackCount; ++Track)
			{
				for (const double Seconds : {0.0, 16.25, 45.46, 89.99})
				{
					const FTrackPose First = PoseAt(Character(Track), Seconds, FollowsMusic);
					const FTrackPose Second = PoseAt(Character(Track), Seconds, FollowsMusic);
					TestTrue(
						FString::Printf(TEXT("Track %d at %.2f s"), Track, Seconds), First.Body == Second.Body && First.BodyBeat == Second.BodyBeat && First.Arms == Second.Arms && First.ArmsWeight == Second.ArmsWeight && First.BodyChange == Second.BodyChange);
				}
			}
		});

		It(TEXT("moves a bouncing track one bounce a beat"), [this]() {
			for (int32 Track = 0; Track < TrackCount; ++Track)
			{
				const FTrackPose Now = PoseAt(Character(Track), FirstDrop + 1.0, FollowsMusic);
				const FTrackPose Later = PoseAt(Character(Track), FirstDrop + 1.0 + Beat, FollowsMusic);

				if (Now.Body == EPerihelionCrowdMotion::Bounce && Later.Body == EPerihelionCrowdMotion::Bounce)
				{
					TestEqual(FString::Printf(TEXT("Track %d's bounce a beat later"), Track), Later.BodyBeat - Now.BodyBeat, Character(Track).bIsHalfTime ? 0.5 : 1.0, 1e-6);
				}
			}
		});
	});
}

#endif
