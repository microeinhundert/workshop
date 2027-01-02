#include "Misc/AutomationTest.h"

#include "FrontOfHouse.h"
#include "Score.h"
#include "Score/LoadedScore.h"
#include "Score/Music.h"
#include "ScoreExamples.h"
#include "Stage/CraneFlight.h"
#include "Stage/Playback.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * How the crane is flown over a Score of any length, out of the opening and to
 * its end. Its moves over the built-in show are `ViewsSpec`'s.
 */
BEGIN_DEFINE_SPEC(FCraneFlightSpec, "Perihelion.CraneFlight", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

private:
/**
 * How long a frame of the picture lasts, seconds.
 */
static constexpr double Frame = 1.0 / 60.0;

/**
 * How slow the arm is while it holds, metres a second: above what the hands' wander makes.
 */
static constexpr double Still = 0.1;

/**
 * A part a show can have, with a name for what is said of it.
 */
struct FNamedPart
{
	/**
	 * What it is.
	 */
	FString Name;

	/**
	 * The part.
	 */
	Perihelion::FShowPart Part;
};

/**
 * A part over the whole of a Score.
 */
static Perihelion::FShowPart PartOf(const TSharedRef<const Perihelion::FLoadedScore>& Score)
{
	return {.Score = Score, .ForSeconds = Score->LengthSeconds()};
}

/**
 * A Score of 211 s over a grid of tempos, with acts of these beats in phrases of 16.
 */
static TSharedRef<const Perihelion::FLoadedScore> LongScore(const FString& Grid, const TArray<int32>& ActBeats)
{
	using namespace Perihelion;

	const TSharedRef<FJsonObject> Music = ScoreExamples::Json(TEXT("moments.music.json"));
	ScoreExamples::Set(Music, TEXT("LengthSeconds"), TEXT("211"));
	ScoreExamples::Set(Music, TEXT("Grid"), Grid);
	const TSharedRef<FJsonObject> Score = ScoreExamples::Json(TEXT("moments.score.json"));
	ScoreExamples::Set(Score, TEXT("Acts"), TEXT("[]"));
	ScoreExamples::Set(Score, TEXT("ByHand"), FString());
	ScoreExamples::Set(Score, TEXT("Lanes"), TEXT("[]"));

	for (int32 Act = 0; Act < ActBeats.Num(); ++Act)
	{
		ScoreExamples::Set(Score, FString::Printf(TEXT("Acts[%d]"), Act),
			FString::Printf(
				TEXT(
					R"({"Id":"act-%d","bIsChangedByHand":false,"Beats":%d,"PhraseBeats":16,"Drop":{"Beat":8,"Lift":0.2},"Energy":0.5,"bIsCheered":true,"WallRide":1,"AudienceRide":1,"Palette":{"Primary":{"R":1,"G":0.5,"B":1},"Secondary":{"R":1,"G":0,"B":0}}})"),
				Act, ActBeats[Act]));
	}

	return ScoreExamples::Load(Music, Score);
}

/**
 * 211 s at 128 beats a minute.
 */
static TSharedRef<const Perihelion::FLoadedScore> Steady()
{
	return LongScore(TEXT(R"({"Anchors":[{"Beat":0,"Seconds":0}],"Tempo":128})"), {64, 32, 96, 64, 96, 32, 80});
}

/**
 * 211 s whose tempo goes from 120 to 150 beats a minute at a minute and a half.
 */
static TSharedRef<const Perihelion::FLoadedScore> Changing()
{
	return LongScore(TEXT(R"({"Anchors":[{"Beat":0,"Seconds":0},{"Beat":180,"Seconds":90}],"Tempo":150})"), {64, 32, 84, 64, 96, 64, 96});
}

/**
 * The parts the flights are held against: long ones, one whose tempo changes, the
 * built-in Score under a track, and ones too short for most of the moves.
 */
static TArray<FNamedPart> Parts()
{
	using namespace Perihelion;

	TArray<FNamedPart> Named = {{TEXT("211 s"), PartOf(Steady())}, {TEXT("211 s with a change of tempo"), PartOf(Changing())}};

	for (const TCHAR* const Pair : ScoreExamples::Pairs)
	{
		Named.Add({Pair, PartOf(ScoreExamples::LoadPair(Pair))});
	}

	for (const double Seconds : {5.0, 60.0, 100.0, 211.0, 265.0})
	{
		Named.Add({FString::Printf(TEXT("the built-in Score for %.0f s"), Seconds), {.Score = Score::BuiltIn(), .ForSeconds = Seconds}});
	}

	return Named;
}

/**
 * The crane's camera some seconds after the first beat of a part that comes out of the opening.
 */
static Perihelion::FCranePose PoseAt(const Perihelion::FPlayback& Playback, const double Seconds)
{
	return Playback.CraneAt(Playback.MomentAt({.OpeningSeconds = 0.0}, Perihelion::Opening::LengthSeconds + Seconds));
}

/**
 * When the arm leaves a hold of a second or more over a part, seconds after the first beat.
 */
static TArray<double> StartsOver(const Perihelion::FPlayback& Playback)
{
	TArray<double> Starts;
	int32 HeldFrames = 60;

	for (int32 Index = 0; Index * Frame < Playback.LengthSeconds(); ++Index)
	{
		const bool bIsHeld = PoseAt(Playback, Index * Frame).Velocity.Size() < Still;

		if (!bIsHeld && HeldFrames >= 60)
		{
			Starts.Add(Index * Frame);
		}

		HeldFrames = bIsHeld ? HeldFrames + 1 : 0;
	}

	return Starts;
}

END_DEFINE_SPEC(FCraneFlightSpec)

void FCraneFlightSpec::Define()
{
	using namespace Perihelion;

	It(TEXT("goes no faster and starts no harder than the arm does in the built-in show, out of the opening, to the end and past it"), [this]() {
		for (const FNamedPart& Named : Parts())
		{
			const FPlayback Playback(Named.Part);
			FCranePose Before = PoseAt(Playback, -Opening::LengthSeconds);
			FVector Pace = FVector::ZeroVector;
			double Fastest = 0.0;
			double FastestAt = 0.0;
			double Hardest = 0.0;
			double Turned = 0.0;
			double Told = 0.0;

			for (int32 Index = 1; Index * Frame < Opening::LengthSeconds + Playback.LengthSeconds() + 10.0; ++Index)
			{
				const double Seconds = Index * Frame - Opening::LengthSeconds;
				const FCranePose Here = PoseAt(Playback, Seconds);
				const FVector Speed = (Here.Position - Before.Position) / Frame;
				FastestAt = Speed.Size() > Fastest ? Seconds : FastestAt;
				Fastest = FMath::Max(Fastest, Speed.Size());
				Hardest = Index > 1 ? FMath::Max(Hardest, (Speed - Pace).Size() / Frame) : Hardest;
				Turned = FMath::Max(Turned, FMath::Abs(Here.Pan - Before.Pan));
				Told = FMath::Max(Told, FVector::Dist(Speed, Before.Velocity));
				Pace = Speed;
				Before = Here;
			}

			TestTrue(FString::Printf(TEXT("%s: %.2f m/s at most, at %.2f s"), *Named.Name, Fastest, FastestAt), Fastest <= 2.2);
			TestTrue(FString::Printf(TEXT("%s: %.2f m/s² at most"), *Named.Name, Hardest), Hardest <= 1.2);
			TestTrue(FString::Printf(TEXT("%s: the head turns by %.3f degrees a frame at most"), *Named.Name, Turned), Turned <= 0.05);
			TestTrue(FString::Printf(TEXT("%s: the speed it tells is the one it goes at, within %.3f m/s"), *Named.Name, Told), Told <= 0.02);
		}
	});

	It(TEXT("begins every move on a phrase, and every act with a move"), [this]() {
		// Where the arm starts from rest it takes about as long to be seen moving.
		constexpr double Seen = 1.6;

		for (const TSharedRef<const FLoadedScore>& Score : {Steady(), Changing()})
		{
			const FMusic& Music = Score->Music();
			const TArray<double> Starts = StartsOver(FPlayback(PartOf(Score)));
			TArray<double> Phrases;

			double Beat = 0.0;

			while (Beat < Music.EndBeat())
			{
				Phrases.Add(Music.SecondsAt(Beat));
				Beat = Music.PhraseFrom(Beat + 0.5);
			}

			/**
			 * Whether a list of moments has one that the arm was seen to leave its hold after.
			 */
			const auto IsLeftAt = [](const double Moment, const double Start) {
				return Start >= Moment && Start <= Moment + Seen;
			};

			TestTrue(FString::Printf(TEXT("It is flown on through the Score: %d moves"), Starts.Num()), Starts.Num() >= 9);

			for (const double Start : Starts)
			{
				TestTrue(FString::Printf(TEXT("The move seen at %.2f s begins on a phrase"), Start), Phrases.ContainsByPredicate([&IsLeftAt, Start](const double Phrase) {
					return IsLeftAt(Phrase, Start);
				}));
			}

			for (const double Act : Music.ActStarts())
			{
				TestTrue(FString::Printf(TEXT("The act at %.2f s begins with a move"), Act), Starts.ContainsByPredicate([&IsLeftAt, Act](const double Start) {
					return IsLeftAt(Act, Start);
				}));
			}
		}
	});

	It(TEXT("begins and ends where the last move of the built-in show lands, so that any part leads into any other"), [this]() {
		for (const FNamedPart& Named : Parts())
		{
			const FPlayback Playback(Named.Part);

			for (const double Seconds : {0.0, Playback.LengthSeconds(), Playback.LengthSeconds() + 10.0})
			{
				const FVector Position = PoseAt(Playback, Seconds).Position;
				TestTrue(FString::Printf(TEXT("%s: at %.2f s it stands at %s"), *Named.Name, Seconds, *Position.ToCompactString()), Position.Equals(FVector(-9.5, 9.0, 42.0), 0.06));
			}
		}
	});

	It(TEXT("flies a Score that comes in where the show stands at its start as one that is jumped to"), [this]() {
		const FPlayback Jumped(PartOf(Steady()));
		FPlayback Playback = Jumped;
		Playback.GoOnFrom(FPlayback(Score::BuiltIn()), 0.0, {}, true);

		for (int32 Second = 1; Second <= 60; ++Second)
		{
			const FShowMoment Here{.Seconds = static_cast<double>(Second)};
			TestTrue(FString::Printf(TEXT("The crane at %d s"), Second), Playback.CraneAt(Here).Position.Equals(Jumped.CraneAt(Here).Position, 1e-6));
		}
	});

	It(TEXT("goes on from any moment of a loaded Score into round after round of the built-in one"), [this]() {
		const FPlayback Played(PartOf(Steady()));
		// A broadcast's picture, whose frames fall on other moments of every round.
		constexpr double Broadcast = 1.001 / 60.0;

		for (int32 Gone = 60; Gone < 90; Gone += 3)
		{
			FPlayback Playback(Score::BuiltIn());
			FShowMoment Here{.Seconds = static_cast<double>(Gone)};
			Playback.GoOnFrom(Played, Gone, Here, false);
			FVector Camera = Played.CraneAt(Here).Position;
			double Fastest = 0.0;
			double FastestAt = 0.0;

			for (int32 Index = 1; Index <= 60 * 240; ++Index)
			{
				const FShowMoment Next = Playback.MomentAt(Here, Here.Seconds + Broadcast);
				Playback.Follow(Here, Next);
				const FVector Position = Playback.CraneAt(Next).Position;
				const double Speed = FVector::Dist(Camera, Position) / Broadcast;
				FastestAt = Speed > Fastest ? Gone + Index * Broadcast : FastestAt;
				Fastest = FMath::Max(Fastest, Speed);
				Camera = Position;
				Here = Next;
			}

			TestTrue(FString::Printf(TEXT("Gone at %d s: %.2f m/s at most, at %.2f s"), Gone, Fastest, FastestAt), Fastest <= 2.2);
		}
	});

	It(TEXT("keeps clear of the front of house on every way it takes"), [this]() {
		const FBox Footprint = FrontOfHouse::Footprint();

		for (const FNamedPart& Named : Parts())
		{
			const FPlayback Playback(Named.Part);
			double Lowest = TNumericLimits<double>::Max();

			for (int32 Tenth = 0; Tenth / 10.0 < Playback.LengthSeconds(); ++Tenth)
			{
				Lowest = FMath::Min(Lowest, PoseAt(Playback, Tenth / 10.0).Position.Y);
			}

			TestTrue(FString::Printf(TEXT("%s: %.2f m up at least"), *Named.Name, Lowest), Lowest > 2.0 * Footprint.Max.Y);
		}
	});

	It(TEXT("flies the built-in show as ever: round and round without a track, and under one until it has to come home"), [this]() {
		const FPlayback Alone(Score::BuiltIn());
		const FPlayback UnderTrack({.Score = Score::BuiltIn(), .ForSeconds = 211.0});

		for (int32 Half = 0; Half < 360; ++Half)
		{
			const double Seconds = Half / 2.0;
			const FVector Designed = FCraneFlight::OverBuiltIn(Seconds).Position;
			TestTrue(FString::Printf(TEXT("At %.1f s without a track"), Seconds), Alone.CraneAt({.Seconds = FMath::Fmod(Seconds, 90.0)}).Position.Equals(Designed, 1e-6));
			TestTrue(FString::Printf(TEXT("At %.1f s under one"), Seconds), UnderTrack.CraneAt({.Seconds = Seconds}).Position.Equals(Designed, 1e-6));
		}
	});
}

#endif
