#include "Misc/AutomationTest.h"

#include "Async/ParallelFor.h"
#include "Tasks/Task.h"

#include "Crowd/CrowdMotion.h"
#include "Documents/MusicReader.h"
#include "Performer/PerformerMotion.h"
#include "PerihelionFixture.h"
#include "RigLayout.h"
#include "Score.h"
#include "Score/KeyLight.h"
#include "Score/LoadedScore.h"
#include "Score/Opening.h"
#include "Stage/Desk.h"
#include "Stage/NamedPlaces.h"
#include "Tests/ScoreExamples.h"

#if WITH_DEV_AUTOMATION_TESTS

namespace
{
	using namespace Perihelion;

	/**
	 * How far a value may be from the one that the format's table of moments has.
	 */
	constexpr double Close = 0.000001;

	/**
	 * How long a step of the desk may take, milliseconds (ADR 0042).
	 */
	constexpr double MostStep = 3.0;

	/**
	 * A channel of a head as the table names it; none for a name it does not have.
	 */
	TOptional<double> ChannelOf(const FFixtureState& Head, const FString& Name)
	{
		const TMap<FString, double> Channels = {
			{TEXT("Dimmer"), Head.Dimmer},
			{TEXT("Pan"), Head.Pan},
			{TEXT("Tilt"), Head.Tilt},
			{TEXT("Zoom"), Head.Zoom},
			{TEXT("Cyan"), Head.Cyan},
			{TEXT("Magenta"), Head.Magenta},
			{TEXT("Yellow"), Head.Yellow},
			{TEXT("StaticGobo"), static_cast<double>(Head.StaticGobo)},
		};
		const double* const Channel = Channels.Find(Name);

		return Channel ? *Channel : TOptional<double>();
	}

	/**
	 * What a Score shows at a beat of its own.
	 */
	FShowFrame FrameAtBeat(const FLoadedScore& Score, const double Beat)
	{
		return Score.RigFrom(Score.StateAt(Score.Music().SecondsAt(Beat)));
	}

	/**
	 * The ID of a head by the name of its group and its index in that.
	 */
	int32 HeadOf(const FString& Group, const int32 Index)
	{
		FPerihelionFixture Named;
		Named.Group = static_cast<EPerihelionFixtureGroup>(StaticEnum<EPerihelionFixtureGroup>()->GetValueByNameString(Group));

		return NamedPlaces::HeadsOf(Named)[Index].Id;
	}

	/**
	 * When the Clips of a pair of the examples start, seconds.
	 */
	TArray<double> ClipStartsOf(const FString& Pair, const FLoadedScore& Score)
	{
		const TSharedRef<FJsonObject> Json = ScoreExamples::Json(Pair + TEXT(".score.json"));
		TArray<double> Starts;

		for (const TSharedPtr<FJsonValue>& Lane : Json->GetArrayField(TEXT("Lanes")))
		{
			for (const TSharedPtr<FJsonValue>& Clip : Lane->AsObject()->GetArrayField(TEXT("Clips")))
			{
				Starts.Add(Score.Music().SecondsAt(Clip->AsObject()->GetNumberField(TEXT("StartBeat"))));
			}
		}

		return Starts;
	}

	/**
	 * A desk that plays a Score, standing at a moment, seconds.
	 */
	TUniquePtr<FDesk> DeskAt(const TSharedRef<const FLoadedScore>& Score, const double Seconds)
	{
		TUniquePtr<FDesk> Desk = MakeUnique<FDesk>(Score);
		Desk->SetTransport({.Seconds = Seconds, .bIsPlaying = false});

		return Desk;
	}
}

/**
 * What a loaded Score plays: its Clips on the heads, over darkness, and its Acts for those who follow the music.
 */
BEGIN_DEFINE_SPEC(FLoadedScoreSpec, "Perihelion.LoadedScore", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)
END_DEFINE_SPEC(FLoadedScoreSpec)

void FLoadedScoreSpec::Define()
{
	Describe(TEXT("The format's worked moments"), [this]() {
		It(TEXT("have the values of the table on every head it names"), [this]() {
			const TSharedRef<FJsonObject> Moments = ScoreExamples::Json(TEXT("moments.json"));
			const TSharedRef<const FLoadedScore> Score = ScoreExamples::Load(ScoreExamples::Json(Moments->GetStringField(TEXT("Music"))), ScoreExamples::Json(Moments->GetStringField(TEXT("Score"))));
			int32 Values = 0;

			for (const TSharedPtr<FJsonValue>& Each : Moments->GetArrayField(TEXT("Heads")))
			{
				const FJsonObject& Moment = *Each->AsObject();
				const double Beat = Moment.GetNumberField(TEXT("Beat"));
				const FString Group = Moment.GetStringField(TEXT("Group"));
				const int32 Index = static_cast<int32>(Moment.GetNumberField(TEXT("Index")));
				const FShowFrame Frame = FrameAtBeat(*Score, Beat);

				for (const auto& Value : Moment.GetObjectField(TEXT("Values"))->Values)
				{
					const FString Channel(*Value.Key);
					const TOptional<double> Shown = ChannelOf(Frame.Fixtures[HeadOf(Group, Index)], Channel);
					++Values;

					if (TestTrue(FString::Printf(TEXT("%s is a channel"), *Channel), Shown.IsSet()))
					{
						TestEqual(FString::Printf(TEXT("%s of %s %d at beat %g"), *Channel, *Group, Index, Beat), *Shown, Value.Value->AsNumber(), Close);
					}
				}
			}

			TestTrue(FString::Printf(TEXT("%d values compared"), Values), Values > 100);
		});

		It(TEXT("place the beats and give the crowd its energy as the table does"), [this]() {
			const TSharedRef<FJsonObject> Moments = ScoreExamples::Json(TEXT("moments.json"));
			const TSharedRef<const FLoadedScore> Score = ScoreExamples::LoadPair(TEXT("moments"));
			const TArray<TSharedPtr<FJsonValue>> Acts = ScoreExamples::Json(TEXT("moments.score.json"))->GetArrayField(TEXT("Acts"));

			for (const TSharedPtr<FJsonValue>& Each : Moments->GetArrayField(TEXT("Grid")))
			{
				const double Beat = Each->AsObject()->GetNumberField(TEXT("Beat"));
				TestEqual(FString::Printf(TEXT("When beat %g falls, s"), Beat), Score->Music().SecondsAt(Beat), Each->AsObject()->GetNumberField(TEXT("ShowSeconds")), Close);
			}

			for (const TSharedPtr<FJsonValue>& Each : Moments->GetArrayField(TEXT("Acts")))
			{
				const double Beat = Each->AsObject()->GetNumberField(TEXT("Beat"));
				const FMusicMoment Moment = Score->Music().MomentAt(Beat);
				TestEqual(FString::Printf(TEXT("The Act at beat %g"), Beat), Acts[Moment.Act]->AsObject()->GetStringField(TEXT("Id")), Each->AsObject()->GetStringField(TEXT("Act")));
				TestEqual(FString::Printf(TEXT("The energy at beat %g"), Beat), Moment.Energy, Each->AsObject()->GetNumberField(TEXT("CrowdEnergy")), Close);
			}

			TestEqual(TEXT("The Show's length, s"), Score->LengthSeconds(), Moments->GetNumberField(TEXT("ShowSeconds")), Close);
		});
	});

	It(TEXT("lies over darkness: the rig at rest, the screens black, no effect, and the Key light alone on the performer"), [this]() {
		const TSharedRef<FJsonObject> Json = ScoreExamples::Json(TEXT("short.score.json"));
		ScoreExamples::Set(Json, TEXT("Lanes"), TEXT("[]"));
		const TSharedRef<const FLoadedScore> Score = ScoreExamples::Load(ScoreExamples::Json(TEXT("short.music.json")), Json);
		const FShowFrame Start = FrameAtBeat(*Score, 0.0);

		for (const double Beat : {0.0, 12.5, 16.0, 31.0})
		{
			const FShowFrame Frame = FrameAtBeat(*Score, Beat);

			for (int32 Id = 0; Id < FixtureCount; ++Id)
			{
				const bool bIsKey = Score::LightsThePerformer(RigLayout::Fixtures()[Id]);
				TestTrue(FString::Printf(TEXT("Head %d at beat %g gives %s"), Id, Beat, bIsKey ? TEXT("the Key light") : TEXT("none")), (Frame.Fixtures[Id].Dimmer > 0.0) == bIsKey);

				if (bIsKey)
				{
					TestTrue(FString::Printf(TEXT("The Key light of head %d is the same at beat %g"), Id, Beat), Frame.Fixtures[Id] == Start.Fixtures[Id]);
				}
			}

			for (int32 Rail = 0; Rail < RailCount; ++Rail)
			{
				TestTrue(FString::Printf(TEXT("Rail %d rests"), Rail), Frame.Rails[Rail] == RigLayout::RestState({ECarrierKind::Rail, Rail}));
			}

			TestTrue(TEXT("No picture where no Clip has one"), Score->PicturesFrom(Frame.Show.Screens, Frame.Show.Clock).IsEmpty());
			TestFalse(TEXT("No flame"), Frame.Show.Effects.Flames.bIsRunning);
		}
	});

	It(TEXT("gives the edges, the crowd, the performer, the Rides and the Screens' colours its Acts"), [this]() {
		const TSharedRef<const FLoadedScore> Score = ScoreExamples::LoadPair(TEXT("short"));
		const FShowFrame Verse = DeskAt(Score, Score->Music().SecondsAt(12.0))->Targets();
		const FShowFrame Chorus = DeskAt(Score, Score->Music().SecondsAt(29.0))->Targets();

		TestEqual(TEXT("The verse's key"), Verse.Show.Palette.Primary, FLinearColor(0.1f, 0.4f, 1.0f));
		TestEqual(TEXT("The chorus' accent"), Chorus.Show.Palette.Secondary, FLinearColor(1.0f, 0.8f, 0.5f));
		TestTrue(TEXT("The Screens have the Act's two"), Chorus.Show.Screens.Primary == Chorus.Show.Palette.Primary && Chorus.Show.Screens.Secondary == Chorus.Show.Palette.Secondary);
		TestEqual(TEXT("The Act"), Chorus.Show.Clock.Act, 1);
		TestEqual(TEXT("The phrase of the whole Score"), Chorus.Show.Clock.Phrase, 1);

		/**
		 * How many of the crowd's tracks jump in a frame.
		 */
		const auto JumpingIn = [&Score](const FShowFrame& Frame) {
			int32 Jumping = 0;

			for (int32 Track = 0; Track < CrowdMotion::TrackCount; ++Track)
			{
				Jumping += CrowdMotion::PoseAt(CrowdMotion::Character(Track), Score->Music(), Frame.Show.Clock.Seconds, Frame.Crowd).Layer(CrowdAssets::ELayer::Body).Motion == EPerihelionCrowdMotion::Jump ? 1 : 0;
			}

			return Jumping;
		};
		TestTrue(FString::Printf(TEXT("%d of the crowd jump in the chorus' drop and %d in the verse's"), JumpingIn(Chorus), JumpingIn(Verse)), JumpingIn(Chorus) > CrowdMotion::TrackCount / 4 && JumpingIn(Verse) == 0);

		/**
		 * Whether the performer has a hand up at a beat.
		 */
		const auto HasHandUp = [&Score](const double Beat) {
			const FShowFrame Frame = DeskAt(Score, Score->Music().SecondsAt(Beat))->Targets();

			return PerformerMotion::PoseAt(Score->Music(), Frame.Show.Clock.Seconds, Frame.Crowd)[static_cast<int32>(PerformerMotion::ELayer::Hands)].Clip == static_cast<int32>(EPerihelionPerformerMove::HandUp);
		};
		TestTrue(TEXT("The performer cheers the chorus and not the verse"), HasHandUp(29.0) && !HasHandUp(13.0));

		/**
		 * How far open a View's camera stands at a beat, stops.
		 */
		const auto OpenAt = [&Score](const double Beat, const EPerihelionView View) {
			return DeskAt(Score, Score->Music().SecondsAt(Beat))->Frame().OpenStops[static_cast<int32>(View)];
		};
		TestEqual(TEXT("The floor's camera in the verse, stops"), OpenAt(8.0, EPerihelionView::Floor), 0.0, 1e-3);
		TestEqual(TEXT("The hall's in the verse, stops"), OpenAt(8.0, EPerihelionView::Hall), 0.5, 1e-3);
		TestEqual(TEXT("The floor's in the chorus, stops"), OpenAt(24.0, EPerihelionView::Floor), 0.5, 1e-3);
	});

	It(TEXT("has every head on its Mark before a Clip opens it, at every tempo of the examples"), [this]() {
		for (const TCHAR* const Pair : ScoreExamples::Pairs)
		{
			const TSharedRef<const FLoadedScore> Score = ScoreExamples::LoadPair(Pair);
			const TArray<double> Starts = ClipStartsOf(Pair, *Score);
			FDesk Desk(Score);
			Desk.SetTransport({.Seconds = 0.0, .bIsPlaying = true});
			constexpr double WaitSeconds = 1.5;
			// What burns as the show starts has waited for nothing.
			TStaticArray<double, FixtureCount> DarkSince(InPlace, 0.0);
			TStaticArray<double, FixtureCount> StillSince(InPlace, 0.0);
			FShowFrame Before = Desk.Targets();
			int32 Opened = 0;
			double Furthest = 0.0;

			while (Desk.Seconds() < Score->LengthSeconds() - 0.05)
			{
				Desk.Advance(1.0 / 60.0);
				const FShowFrame Asked = Desk.Targets();
				const FShowFrame Shown = Desk.Frame();
				const double Seconds = Desk.Seconds();
				const bool bHasClipStarted = Starts.ContainsByPredicate([Seconds](const double Start) {
					return Seconds >= Start && Seconds < Start + 2.5 / 60.0;
				});

				for (int32 Id = 0; Id < FixtureCount; ++Id)
				{
					const FFixtureState& Head = Asked.Fixtures[Id];
					const bool bIsOpen = Head.Dimmer > 0.0;

					// No move of the examples takes a head longer than 1.5 s, and one that
					// has less time dark travels on in the light. One that waits on its Mark
					// is asked to stand still, and one that a Clip moves in the dark is not.
					// A Clip that plays already may open a head and move it on one Onset.
					if (bIsOpen && bHasClipStarted && Seconds - DarkSince[Id] > WaitSeconds && Seconds - StillSince[Id] > WaitSeconds)
					{
						++Opened;
						Furthest = FMath::Max3(Furthest, FMath::Abs(Head.Pan - Shown.Fixtures[Id].Pan), FMath::Abs(Head.Tilt - Shown.Fixtures[Id].Tilt));
					}

					DarkSince[Id] = bIsOpen ? Seconds : DarkSince[Id];
					StillSince[Id] = Head.Pan == Before.Fixtures[Id].Pan && Head.Tilt == Before.Fixtures[Id].Tilt ? StillSince[Id] : Seconds;
				}

				Before = Asked;
			}

			TestTrue(FString::Printf(TEXT("%s: %d heads open, %.2f degrees from where they are asked to be at most"), Pair, Opened, Furthest), Opened > 0 && Furthest < 1.5);
		}
	});

	It(TEXT("looks the same at 40 moments whether it is played to or jumped to, across a change of tempo"), [this]() {
		constexpr int32 Moments = 40;
		const TSharedRef<const FLoadedScore> Score = ScoreExamples::LoadPair(TEXT("tempo-change"));
		FDesk Played(Score);
		Played.SetTransport({.Seconds = 0.0, .bIsPlaying = true});
		FDesk Jumped(Score);

		for (int32 Moment = 1; Moment <= Moments; ++Moment)
		{
			while (Played.Seconds() < Score->LengthSeconds() * Moment / (Moments + 1))
			{
				Played.Advance(1.0 / 60.0);
			}

			Jumped.SetTransport({.Seconds = Played.Seconds(), .bIsPlaying = false});
			const FShowFrame To = Played.Targets();
			const FShowFrame At = Jumped.Targets();
			TestTrue(FString::Printf(TEXT("What is asked of the rig at %.3f s"), Played.Seconds()), To.Fixtures == At.Fixtures && To.Rails == At.Rails && To.Flown == At.Flown && To.Show.Clock == At.Show.Clock && To.Show.Screens == At.Show.Screens);

			const FShowFrame ShownTo = Played.Frame();
			const FShowFrame ShownAt = Jumped.Frame();
			double Apart = 0.0;
			double Brighter = 0.0;

			for (int32 Id = 0; Id < FixtureCount; ++Id)
			{
				Apart = FMath::Max3(Apart, FMath::Abs(ShownTo.Fixtures[Id].Pan - ShownAt.Fixtures[Id].Pan), FMath::Abs(ShownTo.Fixtures[Id].Tilt - ShownAt.Fixtures[Id].Tilt));
				Brighter = FMath::Max(Brighter, FMath::Abs(ShownTo.Fixtures[Id].Dimmer - ShownAt.Fixtures[Id].Dimmer));
			}

			TestTrue(FString::Printf(TEXT("The heads at %.3f s stand %.4f degrees apart and are %.4f brighter at most"), Played.Seconds(), Apart, Brighter), Apart < 0.05 && Brighter < 0.01);
		}
	});

	It(TEXT("lies under what the Programmer holds, and so does the next version of it"), [this]() {
		const TSharedRef<FJsonObject> Music = ScoreExamples::Json(TEXT("short.music.json"));
		const TSharedRef<FJsonObject> Json = ScoreExamples::Json(TEXT("short.score.json"));
		FDesk Desk(ScoreExamples::Load(Music, Json));
		Desk.SetTransport({.Seconds = 5.0, .bIsPlaying = false});

		// Two of the apron, whose heads are the first of the rig.
		constexpr int32 Held = 3;
		constexpr int32 Free = 4;
		FPerihelionFixture Lit;
		Lit.Id = Held;
		Lit.Parameters.Dimmer = FPerihelionNumbers::Hard(0.25);
		Desk.SetFixtures({{Lit}});
		TestEqual(TEXT("The held head"), Desk.Targets().Fixtures[Held].Dimmer, 0.25, 1e-9);
		TestEqual(TEXT("The one beside it"), Desk.Targets().Fixtures[Free].Dimmer, 0.6, 1e-6);

		ScoreExamples::Set(Json, TEXT("Lanes[0].Clips[0].Entries[0].Parameters.Dimmer.Values[0]"), TEXT("0.9"));
		Desk.PlayScore(ScoreExamples::Load(Music, Json));
		TestEqual(TEXT("The held head after the change"), Desk.Targets().Fixtures[Held].Dimmer, 0.25, 1e-9);
		TestEqual(TEXT("The one beside it after the change"), Desk.Targets().Fixtures[Free].Dimmer, 0.9, 1e-6);
	});

	It(TEXT("gives one frame for one moment, however many threads ask at once"), [this]() {
		constexpr int32 Moments = 200;
		const TSharedRef<const FLoadedScore> Asked = ScoreExamples::LoadPair(TEXT("moments"));
		const TSharedRef<const FLoadedScore> Alone = ScoreExamples::LoadPair(TEXT("moments"));
		TArray<FShowFrame> Frames;
		Frames.SetNum(Moments);
		ParallelFor(Moments, [&Asked, &Frames](const int32 Moment) {
			Frames[Moment] = Asked->RigFrom(Asked->StateAt(Moment * 0.2));
		});

		for (int32 Moment = 0; Moment < Moments; ++Moment)
		{
			TestTrue(FString::Printf(TEXT("The heads at %.1f s"), Moment * 0.2), Frames[Moment].Fixtures == Alone->RigFrom(Alone->StateAt(Moment * 0.2)).Fixtures);
		}
	});

	It(TEXT("plays as many Lanes as a Score may have, each of which fades in from the one below, on any thread"), [this]() {
		// What each head comes from hangs on the Lane below as that starts, and so on
		// down to the first, so this asks for as much of a thread's stack as a Score can.
		constexpr int32 LaneCount = 128;
		constexpr double Apart = 0.1;
		const TSharedRef<FJsonObject> Score = ScoreExamples::Json(TEXT("moments.score.json"));
		ScoreExamples::Set(Score, TEXT("ByHand"), FString());
		ScoreExamples::Set(Score, TEXT("Lanes"), TEXT("[]"));

		for (int32 Lane = 0; Lane < LaneCount; ++Lane)
		{
			ScoreExamples::Set(Score, FString::Printf(TEXT("Lanes[%d]"), Lane),
				FString::Printf(
					TEXT(
						R"({"Kind":"Fixtures","Id":"lane-%d","Group":"Apron","Clips":[{"Id":"clip-%d","bIsChangedByHand":false,"StartBeat":%f,"LengthBeats":%f,"FadeInBeats":%f,"FadeOutBeats":0,"Entries":[{"Group":{"Group":"Apron"},"Parameters":{"Dimmer":{"Values":[1]},"Pan":{"Values":[%d]}}}]}]})"),
					Lane, Lane, Lane * Apart, 1.5 * Apart, 1.5 * Apart, Lane));
		}

		const TSharedRef<const FLoadedScore> Deep = ScoreExamples::Load(ScoreExamples::Json(TEXT("moments.music.json")), Score);
		const double Seconds = Deep->Music().SecondsAt((LaneCount - 0.4) * Apart);
		FShowFrame Frame;
		UE::Tasks::Launch(UE_SOURCE_LOCATION, [&Deep, &Frame, Seconds]() {
			Frame = Deep->RigFrom(Deep->StateAt(Seconds));
		}).Wait();
		const int32 Id = HeadOf(TEXT("Apron"), 0);
		TestEqual(TEXT("The light of the last Lane, which alone still plays"), Frame.Fixtures[Id].Dimmer, 0.4, 1e-3);
	});

	It(TEXT("shows the first frame of a jump without a halt however many Clips fade over each other"), [this]() {
		// As many Lanes and Clips as a Score may have, each on every head and each always in a fade.
		constexpr int32 LaneCount = 128;
		constexpr int32 ClipsPerLane = 32;
		constexpr double Apart = 1.2;
		constexpr double MostJump = 1000.0;
		const TSharedRef<FJsonObject> Score = ScoreExamples::Json(TEXT("moments.score.json"));
		const UEnum& Groups = *StaticEnum<EPerihelionFixtureGroup>();
		FString Entries;

		for (int32 Group = 0; Group < Groups.NumEnums() - 1; ++Group)
		{
			Entries += FString::Printf(TEXT("%s{\"Group\":{\"Group\":\"%s\"},\"Parameters\":{\"Dimmer\":{\"Values\":[1]}}}"), Group == 0 ? TEXT("") : TEXT(","), *Groups.GetNameStringByIndex(Group));
		}

		ScoreExamples::Set(Score, TEXT("Looks[0]"), FString::Printf(TEXT(R"({"Name":"Low","bIsChangedByHand":false,"Fixtures":[%s]})"), *Entries));
		ScoreExamples::Set(Score, TEXT("Lanes"), TEXT("[]"));
		const FRandomStream Random(1);

		for (int32 Lane = 0; Lane < LaneCount; ++Lane)
		{
			FString Clips;
			double Start = 0.0;

			for (int32 Clip = 0; Clip < ClipsPerLane; ++Clip)
			{
				const double End = (Clip + Random.FRandRange(0.6, 1.0)) * Apart;
				const double Length = End - Start;
				Clips += FString::Printf(TEXT(R"(%s{"Id":"clip-%d-%d","bIsChangedByHand":false,"StartBeat":%.4f,"LengthBeats":%.4f,"FadeInBeats":%.4f,"FadeOutBeats":%.4f,"Look":"Low"})"), Clip == 0 ? TEXT("") : TEXT(","), Lane, Clip, Start, Length - 0.001,
					Length * 0.45, Length * 0.45);
				Start = End;
			}

			ScoreExamples::Set(Score, FString::Printf(TEXT("Lanes[%d]"), Lane), FString::Printf(TEXT(R"({"Kind":"Looks","Id":"lane-%d","Clips":[%s]})"), Lane, *Clips));
		}

		const TSharedRef<const FLoadedScore> Full = ScoreExamples::Load(ScoreExamples::Json(TEXT("moments.music.json")), Score);
		const double Start = FPlatformTime::Seconds();
		const FShowFrame Frame = FrameAtBeat(*Full, 20.0);
		const double Took = (FPlatformTime::Seconds() - Start) * 1000.0;
		AddInfo(FString::Printf(TEXT("The first frame of a jump into %d Lanes that all fade took %.0f ms"), LaneCount, Took));
		TestTrue(TEXT("It has light"), Frame.Fixtures[0].Dimmer > 0.0);
		TestTrue(FString::Printf(TEXT("It took %.0f ms"), Took), Took < MostJump);
	});

	It(TEXT("shows the Act of a beat the Programmer holds, in its colours as in its Clips"), [this]() {
		const TSharedRef<const FLoadedScore> Score = ScoreExamples::LoadPair(TEXT("short"));
		const TUniquePtr<FDesk> Desk = DeskAt(Score, Score->Music().SecondsAt(4.0));
		FPerihelionShowParameters Held;
		Held.Clock.Beat = 29.0;
		Desk->SetShow(Held);
		const FShowFrame There = Desk->Targets();
		const FShowFrame Jumped = DeskAt(Score, Score->Music().SecondsAt(29.0))->Targets();

		TestEqual(TEXT("The Act"), There.Show.Clock.Act, 1);
		TestTrue(TEXT("The palette"), There.Show.Palette.Primary == Jumped.Show.Palette.Primary && There.Show.Palette.Secondary == Jumped.Show.Palette.Secondary);
		TestEqual(TEXT("The Screens' key"), There.Show.Screens.Primary, Jumped.Show.Screens.Primary);
		TestEqual(TEXT("The phrase"), There.Show.Clock.Phrase, Jumped.Show.Clock.Phrase);

		Held.Clock.Act = 0;
		Desk->SetShow(Held);
		TestEqual(TEXT("An Act that is held too stays"), Desk->Targets().Show.Clock.Act, 0);
	});

	It(TEXT("shows the Act of a held beat while the Opening rings on too"), [this]() {
		const TSharedRef<const FLoadedScore> Score = ScoreExamples::LoadPair(TEXT("short"));
		FDesk Desk(Score);
		Desk.SetTransport({.bIsPlaying = false});
		Desk.StartShow({.OpeningSeconds = Opening::LengthSeconds + 1.0});
		FPerihelionShowParameters Held;
		Held.Clock.Beat = 29.0;
		Desk.SetShow(Held);
		const FShowState There = Desk.Targets().Show;

		TestTrue(TEXT("It rings"), There.Screens.OpeningBeat.IsSet());
		TestEqual(TEXT("The Act"), There.Clock.Act, 1);
		TestEqual(TEXT("The key"), There.Palette.Primary, Score->StateAt(Score->Music().SecondsAt(29.0)).Palette.Primary);
	});

	It(TEXT("says the tempo of a held beat at the rate it plays at"), [this]() {
		const TSharedRef<const FLoadedScore> Score = ScoreExamples::LoadPair(TEXT("short"));
		const TUniquePtr<FDesk> Desk = DeskAt(Score, Score->Music().SecondsAt(4.0));
		FPerihelionShowParameters Held;
		Held.Clock.Beat = 29.0;
		Desk->SetShow(Held);
		const double Tempo = Desk->State().Tempo;
		Desk->SetTransport({.bIsPlaying = false, .Rate = 0.5});

		TestEqual(TEXT("At half the rate"), Desk->State().Tempo, 0.5 * Tempo, 1e-9);
	});

	It(TEXT("takes a step of the desk under 3 ms with 15 minutes and 3,000 Clips in Lanes of every kind"), [this]() {
		const auto [Music, Json] = ScoreExamples::Longest();
		const TArray<uint8> MusicBytes = ScoreExamples::BytesOf(Music);
		const TArray<uint8> ScoreBytes = ScoreExamples::BytesOf(Json);
		double Start = FPlatformTime::Seconds();
		auto Measured = MusicReader::Read(MusicBytes);
		const double MusicSeconds = FPlatformTime::Seconds() - Start;

		if (!TestTrue(FString::Printf(TEXT("The music is read: %s"), Measured.HasError() ? *Measured.GetError().Message : TEXT("yes")), Measured.HasValue()))
		{
			return;
		}

		Start = FPlatformTime::Seconds();
		auto Document = ScoreReader::Read(ScoreBytes, Measured.GetValue().Track());

		if (!TestTrue(FString::Printf(TEXT("The Score is read: %s"), Document.HasError() ? *Document.GetError().Message : TEXT("yes")), Document.HasValue()))
		{
			return;
		}

		const TSharedRef<const FLoadedScore> Score = MakeShared<const FLoadedScore>(MakeShared<const FMeasuredMusic>(Measured.StealValue()), Document.StealValue());
		const double ScoreSeconds = FPlatformTime::Seconds() - Start;
		AddInfo(FString::Printf(TEXT("Reading the music, %.1f MiB, took %.0f ms, and the Score, %.1f MiB, %.0f ms"), MusicBytes.Num() / 1048576.0, MusicSeconds * 1000.0, ScoreBytes.Num() / 1048576.0, ScoreSeconds * 1000.0));

		FDesk Desk(Score);

		for (const double Moment : {5.0, 419.0, 880.0})
		{
			Start = FPlatformTime::Seconds();
			Desk.SetTransport({.Seconds = Moment, .bIsPlaying = true});
			Desk.Frame();
			const double Jump = FPlatformTime::Seconds() - Start;

			// A machine that is busy with other parts of the tests can only make a step look dearer for a while.
			constexpr int32 Tries = 10;
			constexpr int32 Steps = 60;
			double Step = MAX_dbl;

			for (int32 Try = 0; Try < Tries && Step >= MostStep; ++Try)
			{
				Start = FPlatformTime::Seconds();

				for (int32 Taken = 0; Taken < Steps; ++Taken)
				{
					Desk.Advance(1.0 / 60.0);
					Desk.Frame();
				}

				Step = FMath::Min(Step, (FPlatformTime::Seconds() - Start) * 1000.0 / Steps);
			}

			AddInfo(FString::Printf(TEXT("At %.0f s a step takes %.2f ms and the jump there took %.0f ms"), Moment, Step, Jump * 1000.0));
			TestTrue(FString::Printf(TEXT("A step at %.0f s takes %.2f ms"), Moment, Step), Step < MostStep);
		}
	});
}

#endif
