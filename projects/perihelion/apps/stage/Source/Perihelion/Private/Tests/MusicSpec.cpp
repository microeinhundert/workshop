#include "Misc/AutomationTest.h"

#include "Score/Music.h"
#include "Tests/BuiltInMusic.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * Where a time and a beat stand in a score's music, for the built-in one and for
 * one whose tempo changes under acts of unequal length.
 */
BEGIN_DEFINE_SPEC(FMusicSpec, "Perihelion.Music", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

private:
/**
 * How far two moments may lie apart that are the same, seconds or beats.
 */
static constexpr double Same = 1e-9;

/**
 * Three acts of 24, 20 and 32 beats in phrases of eight: at 120 beats
 * a minute, from beat 28 at 160, and from beat 60 at 96.
 */
const Perihelion::FMusic Changing = Perihelion::FMusic(
	{{.Beat = 0.0, .Tempo = 120.0}, {.Beat = 28.0, .Tempo = 160.0}, {.Beat = 60.0, .Tempo = 96.0}}, {{.Beats = 24, .Energy = 0.6, .DropLift = 0.2}, {.Beats = 20, .Energy = 0.3, .DropLift = 0.1}, {.Beats = 32, .Energy = 0.7, .DropLift = 0.2}}, 8);

END_DEFINE_SPEC(FMusicSpec)

void FMusicSpec::Define()
{
	using namespace Perihelion;

	It(TEXT("counts its beats through every tempo, and back to the same time"), [this]() {
		const TPair<double, double> Moments[] = {{0.0, 0.0}, {5.0, 10.0}, {14.0, 28.0}, {17.0, 36.0}, {26.0, 60.0}, {31.0, 68.0}};

		for (const auto& [Seconds, Beat] : Moments)
		{
			TestEqual(FString::Printf(TEXT("The beat at %.1f s"), Seconds), Changing.BeatAt(Seconds), Beat, Same);
			TestEqual(FString::Printf(TEXT("When beat %.0f falls, s"), Beat), Changing.SecondsAt(Beat), Seconds, Same);
		}

		TestEqual(TEXT("Its beats"), Changing.BeatCount(), 76);
		TestEqual(TEXT("Its length, s"), Changing.LengthSeconds(), 36.0, Same);
	});

	It(TEXT("takes up a tempo on its beat"), [this]() {
		TestEqual(TEXT("Before the first change"), Changing.TempoAt(27.9), 120.0);
		TestEqual(TEXT("On it"), Changing.TempoAt(28.0), 160.0);
		TestEqual(TEXT("After the last"), Changing.TempoAt(75.0), 96.0);
	});

	It(TEXT("begins again after its end, and ends before its start"), [this]() {
		TestEqual(TEXT("At its length"), Changing.BeatAt(36.0), 0.0, Same);
		TestEqual(TEXT("Five seconds past it"), Changing.BeatAt(41.0), 10.0, Same);
		TestEqual(TEXT("Five before its start"), Changing.BeatAt(-5.0), 68.0, Same);
	});

	It(TEXT("starts each act where the one before it ends"), [this]() {
		const TConstArrayView<double> Starts = Changing.ActStarts();

		if (TestEqual(TEXT("Its acts"), Starts.Num(), 3))
		{
			TestEqual(TEXT("The first, s"), Starts[0], 0.0, Same);
			TestEqual(TEXT("The second, s"), Starts[1], 12.0, Same);
			TestEqual(TEXT("The third, s"), Starts[2], 20.0, Same);
		}

		TestEqual(TEXT("The act just before the second"), Changing.MomentAt(23.9).Act, 0);
		TestEqual(TEXT("The act on its first beat"), Changing.MomentAt(24.0).Act, 1);
		TestEqual(TEXT("How far beat 50 is into the third, beats"), Changing.MomentAt(50.0).ActBeat, 6.0, Same);
	});

	It(TEXT("starts a phrase with each act, and ends the last with it"), [this]() {
		TestEqual(TEXT("Beat 41 is a beat into the second act's third phrase"), Changing.MomentAt(41.0).PhraseBeat, 1.0, Same);
		TestEqual(TEXT("Beat 45 is a beat into the third act's first"), Changing.MomentAt(45.0).PhraseBeat, 1.0, Same);
		TestEqual(TEXT("The next phrase from beat 25"), Changing.PhraseFrom(25.0), 32.0, Same);
		TestEqual(TEXT("The one that starts there"), Changing.PhraseFrom(32.0), 32.0, Same);
		TestEqual(TEXT("From a phrase the act cuts short, the next act's"), Changing.PhraseFrom(41.0), 44.0, Same);
		TestEqual(TEXT("From the last, its end"), Changing.PhraseFrom(70.0), 76.0, Same);
	});

	It(TEXT("lifts the energy of an act from the drop in the middle of each phrase"), [this]() {
		TestEqual(TEXT("A beat before a drop"), Changing.MomentAt(27.0).SinceDrop, -1.0, Same);
		TestEqual(TEXT("The energy before it"), Changing.MomentAt(27.0).Energy, 0.3, Same);
		TestEqual(TEXT("On it"), Changing.MomentAt(28.0).Energy, 0.4, Same);
		TestEqual(TEXT("In the next phrase"), Changing.MomentAt(32.0).Energy, 0.3, Same);
	});

	It(TEXT("gives its last act for one it does not have"), [this]() {
		TestEqual(TEXT("Act 5's beats"), Changing.Act(5).Beats, 32);
	});

	It(TEXT("holds the built-in score: 192 beats at 128 a minute, in six acts of fifteen seconds"), [this]() {
		const FMusic& Music = BuiltInMusic();

		TestEqual(TEXT("Its beats"), Music.BeatCount(), 192);
		TestEqual(TEXT("Its length, s"), Music.LengthSeconds(), 90.0);
		TestEqual(TEXT("Its tempo"), Music.TempoAt(100.0), 128.0);
		TestEqual(TEXT("The beats of a phrase"), Music.PhraseBeats(), 16);

		if (TestEqual(TEXT("Its acts"), Music.ActStarts().Num(), 6))
		{
			for (int32 Act = 0; Act < 6; ++Act)
			{
				TestEqual(FString::Printf(TEXT("When act %d starts, s"), Act), Music.ActStarts()[Act], 15.0 * Act);
			}
		}
	});
}

#endif
