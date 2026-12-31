#include "Misc/AutomationTest.h"

#include "Crowd/CrowdLayout.h"
#include "Crowd/CrowdMotion.h"
#include "Tests/BuiltInMusic.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * How the crowd's tracks move to the show: what the music makes them do, when each band of the floor hears it, how one
 * motion changes into the next and how the desk holds the crowd's energy.
 */
BEGIN_DEFINE_SPEC(FCrowdMotionSpec, "Perihelion.CrowdMotion", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

private:
/**
 * A beat of the score at 128 beats a minute, seconds.
 */
static constexpr double Beat = 60.0 / 128.0;

/**
 * The show's beats.
 */
static constexpr int32 ShowBeats = 192;

/**
 * The first drop of the show: beat 8 of the first phrase, in act 0.
 */
static constexpr double FirstDrop = 8.0 * Beat;

/**
 * A beat in the quiet act 1: beat 4 of its first phrase.
 */
static constexpr double QuietMoment = (32.0 + 4.0) * Beat;

/**
 * The desk's crowd state when the programmer leaves the crowd to the music.
 */
const Perihelion::FCrowdState FollowsMusic;

/**
 * The energy the music gives the crowd at a beat of the show.
 */
static double MusicEnergy(const int32 ShowBeat)
{
	return Perihelion::BuiltInMusic().MomentAt(ShowBeat).Energy;
}

/**
 * A layer of a track's pose at a show time.
 */
static Perihelion::CrowdMotion::FLayerPose LayerAt(const int32 Track, const double Seconds, const Perihelion::CrowdAssets::ELayer Layer, const Perihelion::FCrowdState& Desk)
{
	using namespace Perihelion;
	using namespace Perihelion::CrowdMotion;

	return PoseAt(Character(Track), BuiltInMusic(), Seconds, Desk).Layer(Layer);
}

/**
 * A track of a band whose people throw their arms up in the first drop, if the band has one.
 */
int32 EagerTrack(const int32 Band) const
{
	using namespace Perihelion;
	using namespace Perihelion::CrowdMotion;

	for (int32 Track = Band * TracksPerBand; Track < (Band + 1) * TracksPerBand; ++Track)
	{
		if (LayerAt(Track, FirstDrop + 2.0, CrowdAssets::ELayer::Arms, FollowsMusic).Weight == 1.0)
		{
			return Track;
		}
	}

	return INDEX_NONE;
}

/**
 * Whether a motion takes arms from rest to over the head, or a phone before the face.
 */
static bool IsRaise(const EPerihelionCrowdMotion Motion)
{
	return Motion == EPerihelionCrowdMotion::RaiseBoth || Motion == EPerihelionCrowdMotion::RaiseOne || Motion == EPerihelionCrowdMotion::RaisePhone || Motion == EPerihelionCrowdMotion::LiftPhone || Motion == EPerihelionCrowdMotion::RaiseFromRail;
}

END_DEFINE_SPEC(FCrowdMotionSpec)

void FCrowdMotionSpec::Define()
{
	using namespace Perihelion;
	using namespace Perihelion::CrowdMotion;
	using CrowdAssets::ELayer;

	Describe(TEXT("The tracks"), [this]() {
		It(TEXT("cuts the floor into eight bands from the barrier back"), [this]() {
			TestEqual(TEXT("The barrier's band"), BandOf(7.0), 0);
			TestEqual(TEXT("A band 30 m back"), BandOf(36.0), 3);
			TestEqual(TEXT("The back's band"), BandOf(70.4), 7);
		});

		It(TEXT("puts every person on a track of their band, phone holders on phone tracks, and uses every track of the bands"), [this]() {
			const TArray<CrowdLayout::FPerson> Crowd = CrowdLayout::Lay(2026, {1.80, 1.67});
			const TArray<int32> Tracks = TracksOf(Crowd);
			TArray<int32> PeoplePerTrack;
			PeoplePerTrack.SetNumZeroed(TrackCount);

			for (int32 Index = 0; Index < Crowd.Num(); ++Index)
			{
				const int32 Track = Tracks[Index];
				const FTrackCharacter& Character = CrowdMotion::Character(Track);

				if (Character.Band != BandOf(Crowd[Index].Position.Z) || Character.bHoldsPhone != Crowd[Index].bHoldsPhone)
				{
					AddError(FString::Printf(TEXT("Person %d at %.1f m on track %d of band %d"), Index, Crowd[Index].Position.Z, Track, Character.Band));

					return;
				}

				++PeoplePerTrack[Track];
			}

			for (int32 Track = 0; Track < FirstRailTrack; ++Track)
			{
				TestTrue(FString::Printf(TEXT("Track %d plays for %d people"), Track, PeoplePerTrack[Track]), PeoplePerTrack[Track] > 0);
			}
		});

		// The design sheet's crowd: two people within reach of each other
		// who do the same thing in the same instant read as copies.
		It(TEXT("puts no two people who could touch on the same track, but for a few among the phones"), [this]() {
			const TArray<CrowdLayout::FPerson> Crowd = CrowdLayout::Lay(2026, {1.80, 1.67});
			const TArray<int32> Tracks = TracksOf(Crowd);
			int32 InStep = 0;
			int32 InStepWithPhones = 0;

			for (int32 First = 0; First < Crowd.Num(); ++First)
			{
				for (int32 Second = First + 1; Second < Crowd.Num(); ++Second)
				{
					if (Tracks[First] == Tracks[Second] && FVector::DistSquared(Crowd[First].Position, Crowd[Second].Position) < FMath::Square(0.9))
					{
						++(Crowd[First].bHoldsPhone ? InStepWithPhones : InStep);
					}
				}
			}

			TestEqual(TEXT("Pairs in step within 0.9 m"), InStep, 0);
			TestTrue(FString::Printf(TEXT("%d pairs of phones in step within 0.9 m, at most 30"), InStepWithPhones), InStepWithPhones <= 30);
		});

		It(TEXT("numbers each kind's tracks from 0 without a gap, as its crowd mesh knows them"), [this]() {
			for (const bool bHoldsPhone : {false, true})
			{
				TArray<int32> Seen;
				Seen.SetNumZeroed(KindTrackCount(bHoldsPhone));

				for (int32 Track = 0; Track < TrackCount; ++Track)
				{
					if (Character(Track).bHoldsPhone == bHoldsPhone)
					{
						const int32 Index = KindIndexOf(Track);

						if (!TestTrue(FString::Printf(TEXT("Track %d's index %d among its kind"), Track, Index), Index >= 0 && Index < Seen.Num()))
						{
							return;
						}

						++Seen[Index];
					}
				}

				for (int32 Index = 0; Index < Seen.Num(); ++Index)
				{
					TestEqual(FString::Printf(TEXT("Tracks at index %d of the %s kind"), Index, bHoldsPhone ? TEXT("phone") : TEXT("empty-handed")), Seen[Index], 1);
				}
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

	Describe(TEXT("A clip"), [this]() {
		It(TEXT("loops a motion over its clip: a beat's place in the loop, scaled to the clip's length"), [this]() {
			TestEqual(TEXT("Beat 1 of a 4-beat loop over 2 s"), ClipSeconds(1.0, 4.0, 2.0), 0.5, 1e-9);
			TestEqual(TEXT("Beat 9 of a 4-beat loop over 2 s"), ClipSeconds(9.0, 4.0, 2.0), 0.5, 1e-9);
			TestEqual(TEXT("The loop's end starts it again"), ClipSeconds(8.0, 4.0, 2.0), 0.0, 1e-9);
		});

		It(TEXT("puts a track timed early at the show's start near its loop's end, never before its start"), [this]() {
			TestEqual(TEXT("A quarter beat early in a 4-beat loop over 2 s"), ClipSeconds(-0.25, 4.0, 2.0), 1.875, 1e-9);
		});
	});

	Describe(TEXT("The music"), [this]() {
		It(TEXT("drives the crowd harder in a drop than before it, and lets it rest in the quiet acts"), [this]() {
			TestTrue(TEXT("The first drop over its verse"), MusicEnergy(8) > MusicEnergy(4));
			TestTrue(TEXT("Act 1 under act 0"), MusicEnergy(36) < MusicEnergy(4) - 0.2);
			TestTrue(TEXT("Act 4 under act 3"), MusicEnergy(132) < MusicEnergy(100) - 0.2);
		});

		It(TEXT("keeps the quiet acts' people on their feet and raises phones there, their screens lit"), [this]() {
			int32 PhonesUp = 0;

			for (int32 Track = 0; Track < TrackCount; ++Track)
			{
				const FTrackPose Pose = PoseAt(Character(Track), BuiltInMusic(), QuietMoment + 2.0 * Beat, FollowsMusic);
				TestTrue(FString::Printf(TEXT("Track %d's body in act 1 is not jumping"), Track), Pose.Layer(ELayer::Body).Motion != EPerihelionCrowdMotion::Jump);
				const bool bIsPhoneUp = IsFilming(Pose.Layer(ELayer::Arms).Motion) && !IsRaise(Pose.Layer(ELayer::Arms).Motion) && Pose.Layer(ELayer::Arms).Weight == 1.0;
				PhonesUp += bIsPhoneUp ? 1 : 0;
				TestEqual(FString::Printf(TEXT("Track %d's screen"), Track), Pose.ScreenLevel, bIsPhoneUp && Character(Track).bHoldsPhone ? 1.0 : 0.0);
			}

			TestEqual(TEXT("Phones up in act 1"), PhonesUp, BandCount * PhoneTracksPerBand);
		});

		It(TEXT("sets some of the floor jumping in the last act's drop"), [this]() {
			int32 Jumping = 0;

			for (int32 Track = 0; Track < TrackCount; ++Track)
			{
				Jumping += LayerAt(Track, (160.0 + 10.0) * Beat, ELayer::Body, FollowsMusic).Motion == EPerihelionCrowdMotion::Jump ? 1 : 0;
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

				if (!TestNotEqual(FString::Printf(TEXT("An eager track of band %d"), Band), Track, static_cast<int32>(INDEX_NONE)))
				{
					return;
				}

				const double Heard = FirstDrop + HearingDelay(Band);
				const double Before = LayerAt(Track, Heard - 0.01, ELayer::Arms, FollowsMusic).Weight;
				const FLayerPose During = LayerAt(Track, Heard + 0.5 * ArmsChangeBeats * Beat, ELayer::Arms, FollowsMusic);
				const FLayerPose After = LayerAt(Track, Heard + ArmsChangeBeats * Beat + 0.01, ELayer::Arms, FollowsMusic);
				TestEqual(FString::Printf(TEXT("Band %d's arms before the drop reaches it"), Band), Before, 0.0);
				TestTrue(FString::Printf(TEXT("Band %d's arms on their way up, %.2f of it"), Band, During.Beat), IsRaise(During.Motion) && During.Beat > 0.0 && During.Beat < 1.0);
				TestTrue(FString::Printf(TEXT("Band %d's arms up after the change"), Band), After.Weight == 1.0 && !IsRaise(After.Motion));
			}
		});
	});

	Describe(TEXT("A change"), [this]() {
		It(TEXT("fades the body it leaves out over the one it takes up, and lets it go once changed"), [this]() {
			int32 Changes = 0;

			for (int32 Track = 0; Track < TrackCount; ++Track)
			{
				for (int32 ShowBeat = 1; ShowBeat < 64; ++ShowBeat)
				{
					const double Heard = ShowBeat * Beat + HearingDelay(Character(Track).Band);
					const FTrackPose Start = PoseAt(Character(Track), BuiltInMusic(), Heard + 0.001, FollowsMusic);

					if (Start.Layer(ELayer::Body).Motion == Start.Layer(ELayer::PreviousBody).Motion)
					{
						continue;
					}

					++Changes;
					const FTrackPose Middle = PoseAt(Character(Track), BuiltInMusic(), Heard + 0.5 * ChangeBeats * Beat, FollowsMusic);
					const FTrackPose Done = PoseAt(Character(Track), BuiltInMusic(), Heard + ChangeBeats * Beat + 0.001, FollowsMusic);
					TestTrue(FString::Printf(TEXT("Track %d at beat %d, the body it leaves at the start, %.3f"), Track, ShowBeat, Start.Layer(ELayer::PreviousBody).Weight), Start.Layer(ELayer::PreviousBody).Weight > 0.99);
					TestEqual(FString::Printf(TEXT("Track %d at beat %d, halfway"), Track, ShowBeat), Middle.Layer(ELayer::PreviousBody).Weight, 0.5, 1e-6);
					TestEqual(FString::Printf(TEXT("Track %d at beat %d, changed"), Track, ShowBeat), Done.Layer(ELayer::PreviousBody).Weight, 0.0);
					TestEqual(FString::Printf(TEXT("Track %d at beat %d, the body it takes up"), Track, ShowBeat), Middle.Layer(ELayer::Body).Weight, 1.0);
				}
			}

			TestTrue(FString::Printf(TEXT("%d changes of body in the first 64 beats"), Changes), Changes > 0);
		});

		// Halfway between two of its poses joint by joint, an arm
		// swings as wide as it is long, through whoever stands there.
		It(TEXT("takes arms up and down along the way recorded for it, close before the body, never half faded"), [this]() {
			int32 Raises = 0;

			for (int32 Track = 0; Track < TrackCount; ++Track)
			{
				for (int32 ShowBeat = 1; ShowBeat < 256; ++ShowBeat)
				{
					const double Heard = ShowBeat * Beat + HearingDelay(Character(Track).Band);
					const FLayerPose Leaves = LayerAt(Track, Heard - 0.001, ELayer::Arms, FollowsMusic);
					const FLayerPose Takes = LayerAt(Track, Heard + ArmsChangeBeats * Beat - 0.001, ELayer::Arms, FollowsMusic);
					const FLayerPose Middle = LayerAt(Track, Heard + 0.5 * ArmsChangeBeats * Beat, ELayer::Arms, FollowsMusic);

					if ((Leaves.Weight > 0.99) == (Takes.Weight > 0.99) || Leaves.Motion == EPerihelionCrowdMotion::Clap || Takes.Motion == EPerihelionCrowdMotion::Clap)
					{
						continue;
					}

					// Hands held loosely by the brow wait there, before the raise has them over the head.
					const double Halfway = (Leaves.Weight > 0.99 ? Leaves : Takes).Motion == EPerihelionCrowdMotion::HandsLoose ? 0.39 : 0.5;
					++Raises;
					TestTrue(FString::Printf(TEXT("Track %d at beat %d, halfway along the raise: motion %d at %.2f, weight %.2f"), Track, ShowBeat, static_cast<int32>(Middle.Motion), Middle.Beat, Middle.Weight),
						IsRaise(Middle.Motion) && FMath::IsNearlyEqual(Middle.Beat, Halfway, 0.01) && Middle.Weight == 1.0);
				}
			}

			TestTrue(FString::Printf(TEXT("%d raises in the first 256 beats"), Raises), Raises > 100);
		});

		It(TEXT("swaps one raised motion of the arms for another without dropping them"), [this]() {
			int32 Swaps = 0;

			for (int32 Track = 0; Track < TrackCount; ++Track)
			{
				for (int32 ShowBeat = 1; ShowBeat < ShowBeats; ++ShowBeat)
				{
					const double Heard = ShowBeat * Beat + HearingDelay(Character(Track).Band);
					const FLayerPose Leaves = LayerAt(Track, Heard - 0.001, ELayer::Arms, FollowsMusic);
					const FLayerPose Takes = LayerAt(Track, Heard + ArmsChangeBeats * Beat - 0.001, ELayer::Arms, FollowsMusic);

					if (Leaves.Weight < 0.99 || Takes.Weight < 0.99 || Leaves.Motion == Takes.Motion)
					{
						continue;
					}

					++Swaps;
					const FTrackPose Middle = PoseAt(Character(Track), BuiltInMusic(), Heard + 0.5 * ArmsChangeBeats * Beat, FollowsMusic);
					// The new motion lies over the old: what the arms show of
					// either is the old one's weight, covered by the new one's.
					const double Shown = 1.0 - (1.0 - Middle.Layer(ELayer::FadingArms).Weight) * (1.0 - Middle.Layer(ELayer::Arms).Weight);
					TestEqual(FString::Printf(TEXT("Track %d at beat %d, the arms shown"), Track, ShowBeat), Shown, 1.0, 1e-9);
				}
			}

			TestTrue(FString::Printf(TEXT("%d swaps of raised arms in the show"), Swaps), Swaps > 0);
		});

		It(TEXT("has whoever films stand still, from the beat before to the beat after"), [this]() {
			for (int32 Track = 0; Track < TrackCount; ++Track)
			{
				for (int32 Moment = 0; Moment < 4 * ShowBeats; ++Moment)
				{
					const FTrackPose Pose = PoseAt(Character(Track), BuiltInMusic(), 0.25 * Moment * Beat, FollowsMusic);
					const FLayerPose& Arms = Pose.Layer(ELayer::Arms);

					if (IsFilming(Arms.Motion) && Arms.Weight > 0.0 && Pose.Layer(ELayer::Body).Motion != EPerihelionCrowdMotion::IdleSway)
					{
						AddError(FString::Printf(TEXT("Track %d bounces with its phone up at beat %.2f"), Track, 0.25 * Moment));
					}
				}
			}
		});
	});

	Describe(TEXT("The barrier's rail"), [this]() {
		It(TEXT("is held between the drops, and let go of by raising the hands from it"), [this]() {
			TSet<EPerihelionCrowdMotion> Raised;

			for (int32 Track = FirstRailTrack; Track < TrackCount; ++Track)
			{
				TestTrue(FString::Printf(TEXT("Track %d is of the first band, empty-handed"), Track), Character(Track).Band == 0 && !Character(Track).bHoldsPhone && Character(Track).bHoldsRail);
				double Held = 0.0;

				for (int32 Moment = 0; Moment < 4 * ShowBeats; ++Moment)
				{
					const FTrackPose Pose = PoseAt(Character(Track), BuiltInMusic(), 0.25 * Moment * Beat, FollowsMusic);
					const EPerihelionCrowdMotion Body = Pose.Layer(ELayer::Body).Motion;
					const FLayerPose& Arms = Pose.Layer(ELayer::Arms);
					Held += Arms.Weight == 0.0 ? 0.25 / ShowBeats : 0.0;

					if (Arms.Weight == 1.0 && Arms.Motion != EPerihelionCrowdMotion::RaiseFromRail)
					{
						Raised.Add(Arms.Motion);
					}

					if (Body != EPerihelionCrowdMotion::HoldRail && Body != EPerihelionCrowdMotion::BounceAtRail)
					{
						AddError(FString::Printf(TEXT("Track %d plays the body %d at beat %.2f"), Track, static_cast<int32>(Body), 0.25 * Moment));
					}
				}

				TestTrue(FString::Printf(TEXT("Track %d holds it for %.0f %% of the show, at least a third"), Track, 100.0 * Held), Held > 0.33);
			}

			TestTrue(TEXT("Hands go up from it, held high, in fists and loosely"), Raised.Includes({EPerihelionCrowdMotion::HandsUp, EPerihelionCrowdMotion::FistsUp, EPerihelionCrowdMotion::HandsLoose}));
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
				const FTrackPose StillPose = PoseAt(Character(Track), BuiltInMusic(), FirstDrop + 2.0, Still);
				const FTrackPose WildPose = PoseAt(Character(Track), BuiltInMusic(), FirstDrop + 2.0, Wild);
				const bool bHoldsRail = Character(Track).bHoldsRail;
				TestTrue(FString::Printf(TEXT("Track %d held still sways"), Track), StillPose.Layer(ELayer::Body).Motion == (bHoldsRail ? EPerihelionCrowdMotion::HoldRail : EPerihelionCrowdMotion::IdleSway));
				TestEqual(FString::Printf(TEXT("Track %d held still, its arms"), Track), StillPose.Layer(ELayer::Arms).Weight, Character(Track).bHoldsPhone ? 1.0 : 0.0);
				TestTrue(FString::Printf(TEXT("Track %d held wild jumps, or bounces at the rail"), Track), WildPose.Layer(ELayer::Body).Motion == (bHoldsRail ? EPerihelionCrowdMotion::BounceAtRail : EPerihelionCrowdMotion::Jump));
			}
		});
	});

	Describe(TEXT("The end of the show"), [this]() {
		It(TEXT("lets the arms down and has everyone stand, by the change every beat makes, and shows no beat of the beginning"), [this]() {
			// Two beats into the first drop, where most of the floor has its arms up.
			FCrowdState Over;
			Over.EndSeconds = FirstDrop + 2.0 * Beat;

			for (int32 Track = 0; Track < TrackCount; ++Track)
			{
				const FTrackCharacter& Person = Character(Track);
				const double Heard = *Over.EndSeconds + HearingDelay(Person.Band);
				const FTrackPose Before = PoseAt(Person, BuiltInMusic(), Heard - 1e-4, FollowsMusic);
				const FTrackPose Still = PoseAt(Person, BuiltInMusic(), Heard - 1e-4, Over);
				TestTrue(FString::Printf(TEXT("Track %d plays the show to its end"), Track), Before.Layers == Still.Layers);

				for (const double Later : {3.0, 60.0, 300.0})
				{
					const FTrackPose Rests = PoseAt(Person, BuiltInMusic(), Heard + Later * Beat, Over);
					TestTrue(FString::Printf(TEXT("Track %d stands %.0f beats after"), Track, Later), Rests.Layer(ELayer::Body).Motion == (Person.bHoldsRail ? EPerihelionCrowdMotion::HoldRail : EPerihelionCrowdMotion::IdleSway));
					TestEqual(FString::Printf(TEXT("Track %d has its arms down %.0f beats after"), Track, Later), Rests.Layer(ELayer::Arms).Weight, 0.0);
				}
			}
		});

		It(TEXT("lets those at the back finish the round before, where the show ends right after it began again"), [this]() {
			FCrowdState Over;
			Over.EndSeconds = 0.05;

			for (int32 Track = 0; Track < TrackCount; ++Track)
			{
				const FTrackCharacter& Person = Character(Track);

				// What has not reached them yet is the end of the round before.
				if (const double Heard = *Over.EndSeconds - HearingDelay(Person.Band); Heard < 0.0)
				{
					const FTrackPose Before = PoseAt(Person, BuiltInMusic(), *Over.EndSeconds, FollowsMusic);
					const FTrackPose Still = PoseAt(Person, BuiltInMusic(), *Over.EndSeconds, Over);
					TestTrue(FString::Printf(TEXT("Track %d still hears the round before"), Track), Before.Layers == Still.Layers);
				}
			}
		});
	});

	Describe(TEXT("A held moment"), [this]() {
		It(TEXT("gives every track the same pose at the same time"), [this]() {
			for (int32 Track = 0; Track < TrackCount; ++Track)
			{
				for (const double Seconds : {0.0, 16.25, 45.46, 89.99})
				{
					const FTrackPose First = PoseAt(Character(Track), BuiltInMusic(), Seconds, FollowsMusic);
					const FTrackPose Second = PoseAt(Character(Track), BuiltInMusic(), Seconds, FollowsMusic);
					TestTrue(FString::Printf(TEXT("Track %d at %.2f s"), Track, Seconds), First.Layers == Second.Layers && First.ScreenLevel == Second.ScreenLevel);
				}
			}
		});

		It(TEXT("moves a bouncing track one bounce a beat"), [this]() {
			for (int32 Track = 0; Track < TrackCount; ++Track)
			{
				const FLayerPose Now = LayerAt(Track, FirstDrop + 1.0, ELayer::Body, FollowsMusic);
				const FLayerPose Later = LayerAt(Track, FirstDrop + 1.0 + Beat, ELayer::Body, FollowsMusic);

				if (Now.Motion == EPerihelionCrowdMotion::Bounce && Later.Motion == EPerihelionCrowdMotion::Bounce)
				{
					TestEqual(FString::Printf(TEXT("Track %d's bounce a beat later"), Track), Later.Beat - Now.Beat, Character(Track).bIsHalfTime ? 0.5 : 1.0, 1e-6);
				}
			}
		});
	});
}

#endif
