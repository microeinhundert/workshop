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
 * Three acts of 24, 20 and 32 beats in phrases of eight, whose drops land halfway:
 * at 120 beats a minute, from beat 28 at 160, and from beat 60 at 96.
 */
const Perihelion::FMusic Changing = Perihelion::FMusic({{.Beat = 0.0, .Tempo = 120.0}, {.Beat = 28.0, .Tempo = 160.0}, {.Beat = 60.0, .Tempo = 96.0}}, {
																																						   {.Beats = 24, .PhraseBeats = 8, .Energy = 0.6, .DropBeat = 4.0, .DropLift = 0.2},
																																						   {.Beats = 20, .PhraseBeats = 8, .Energy = 0.3, .DropBeat = 4.0, .DropLift = 0.1},
																																						   {.Beats = 32, .PhraseBeats = 8, .Energy = 0.7, .DropBeat = 4.0, .DropLift = 0.2},
																																					   });

/**
 * Two acts at 120 beats a minute with phrases of their own: 14 beats in phrases of six, whose drops land
 * on the fifth beat and whose second opens with the flames, and 8 beats in one phrase without a drop.
 */
const Perihelion::FMusic Uneven = Perihelion::FMusic({{.Beat = 0.0, .Tempo = 120.0}}, {
																						  {.Beats = 14, .PhraseBeats = 6, .Energy = 0.4, .DropBeat = 4.0, .DropLift = 0.5, .FlamePhrases = {1}},
																						  {.Beats = 8, .PhraseBeats = 8, .Energy = 0.6},
																					  });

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

	It(TEXT("counts its phrases on through the acts, one that an act cuts short for a whole one"), [this]() {
		const TPair<double, int32> Phrases[] = {{0.0, 0}, {23.9, 2}, {24.0, 3}, {39.9, 4}, {40.0, 5}, {43.9, 5}, {44.0, 6}, {75.9, 9}};

		for (const auto& [Beat, Phrase] : Phrases)
		{
			TestEqual(FString::Printf(TEXT("The phrase at beat %.1f"), Beat), Changing.MomentAt(Beat).Phrase, Phrase);
		}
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

	It(TEXT("lifts the energy of an act from the drop of each phrase"), [this]() {
		TestEqual(TEXT("A beat before a drop"), Changing.MomentAt(27.0).SinceDrop, -1.0, Same);
		TestEqual(TEXT("The energy before it"), Changing.MomentAt(27.0).Energy, 0.3, Same);
		TestEqual(TEXT("On it"), Changing.MomentAt(28.0).Energy, 0.4, Same);
		TestEqual(TEXT("In the next phrase"), Changing.MomentAt(32.0).Energy, 0.3, Same);
	});

	It(TEXT("cuts each act into phrases of its own, with a drop where the act says or none"), [this]() {
		TestEqual(TEXT("Before the drop of the second phrase, on its fifth beat"), Uneven.MomentAt(9.5).Energy, 0.4, Same);
		TestEqual(TEXT("On it"), Uneven.MomentAt(10.0).Energy, 0.9, Same);
		TestEqual(TEXT("In the third phrase"), Uneven.MomentAt(13.0).PhraseBeat, 1.0, Same);
		TestTrue(TEXT("It ends before its drop, so nothing leads up to one"), Uneven.MomentAt(13.9).SinceDrop < -1000.0);
		TestEqual(TEXT("An act without a drop keeps its energy"), Uneven.MomentAt(21.0).Energy, 0.6, Same);
		TestTrue(TEXT("Nothing leads up to a drop in it"), Uneven.MomentAt(21.0).SinceDrop < -1000.0);
		TestEqual(TEXT("Its last phrase, after the three of the first"), Uneven.LastPhrase(), 3);
	});

	It(TEXT("opens the phrases with the flames that its act names"), [this]() {
		TestFalse(TEXT("The first"), Uneven.MomentAt(0.0).bOpensWithFlames);
		TestTrue(TEXT("The second"), Uneven.MomentAt(6.0).bOpensWithFlames);
		TestTrue(TEXT("To its end"), Uneven.MomentAt(11.9).bOpensWithFlames);
		TestFalse(TEXT("The third"), Uneven.MomentAt(12.0).bOpensWithFlames);
	});

	It(TEXT("ends on the first of the desk's steps from its length on, its last act and its last beat going on to there"), [this]() {
		// At 128 beats a minute 211.37 s hold 450.92 beats, and the step after them, the 9301st, comes at 450.96.
		const FMusic Long({{.Beat = 0.0, .Tempo = 128.0}}, {{.Beats = 100, .PhraseBeats = 16}, {.Beats = 300, .PhraseBeats = 16}}, 211.37);

		TestEqual(TEXT("Its length, s"), Long.LengthSeconds(), 9301.0 / 44.0);
		TestEqual(TEXT("The beat it ends at"), Long.EndBeat(), 450.957576, 1e-6);
		TestEqual(TEXT("Its whole beats"), Long.BeatCount(), 450);
		TestEqual(TEXT("The act of its last"), Long.MomentAt(450.9).Act, 1);
		TestEqual(TEXT("Its last bar"), Long.LastBar(), 112);
		TestEqual(TEXT("Its last phrase, of 7 and 22"), Long.LastPhrase(), 28);
		TestEqual(TEXT("The phrase after its last is its end"), Long.PhraseFrom(437.0), Long.EndBeat());
		TestEqual(TEXT("Past its end it begins again"), Long.BeatAt(9301.0 / 44.0 + 15.0), 32.0, Same);
	});

	It(TEXT("counts a bar and a phrase that its end cuts short within their first beat, and gives that beat to its last whole one"), [this]() {
		// At 120 beats a minute the 366 steps of 8.3 s hold 16.6 beats.
		const FMusic Short({{.Beat = 0.0, .Tempo = 120.0}}, {{.Beats = 32, .PhraseBeats = 8}}, 8.3);

		TestEqual(TEXT("Beat 16.3 is in a third phrase"), Short.MomentAt(16.3).PhraseBeat, 0.3, Same);
		TestEqual(TEXT("Its last bar"), Short.LastBar(), 4);
		TestEqual(TEXT("Its last phrase"), Short.LastPhrase(), 2);
		TestEqual(TEXT("Its whole beats"), Short.BeatCount(), 16);
		TestEqual(TEXT("The whole beat at 16.3"), Short.WholeBeatAt(16.3), 15);
		TestEqual(TEXT("The one at 3.9"), Short.WholeBeatAt(3.9), 3);
	});

	It(TEXT("counts no bar and no phrase that would begin after its last step"), [this]() {
		// At 100 beats a minute 64 beats last 1689.6 steps, and the 1690th comes a hundredth of a beat after them.
		const FMusic Rounded({{.Beat = 0.0, .Tempo = 100.0}}, {{.Beats = 64, .PhraseBeats = 16}});

		TestTrue(TEXT("It ends after its beats"), Rounded.EndBeat() > 64.0);
		TestEqual(TEXT("Its last bar"), Rounded.LastBar(), 15);
		TestEqual(TEXT("Its last phrase"), Rounded.LastPhrase(), 3);
	});

	It(TEXT("leaves out the acts that would start past its end"), [this]() {
		const FMusic Cut({{.Beat = 0.0, .Tempo = 120.0}}, {{.Beats = 8, .PhraseBeats = 8}, {.Beats = 8, .PhraseBeats = 8}, {.Beats = 8, .PhraseBeats = 8}}, 6.0);

		TestEqual(TEXT("Its last act"), Cut.LastAct(), 1);
		TestEqual(TEXT("When its acts start"), Cut.ActStarts().Num(), 2);
		TestEqual(TEXT("Its whole beats"), Cut.BeatCount(), 12);

		// At 130 beats a minute the second act would start at 44.308 s, after the last step and before the end.
		const FMusic Rounded({{.Beat = 0.0, .Tempo = 130.0}}, {{.Beats = 96, .PhraseBeats = 16}, {.Beats = 32, .PhraseBeats = 16}}, 96.0 * 60.0 / 130.0);
		TestEqual(TEXT("The last act where the second falls after the last step"), Rounded.LastAct(), 0);
		TestEqual(TEXT("Its last phrase"), Rounded.LastPhrase(), 5);
	});

	It(TEXT("gives its last act for one it does not have"), [this]() {
		TestEqual(TEXT("Act 5's beats"), Changing.Act(5).Beats, 32);
	});

	It(TEXT("holds the built-in score: 192 beats at 128 a minute, in six acts of fifteen seconds"), [this]() {
		const FMusic& Music = BuiltInMusic();

		TestEqual(TEXT("Its beats"), Music.BeatCount(), 192);
		TestEqual(TEXT("Its length, s"), Music.LengthSeconds(), 90.0);
		TestEqual(TEXT("Its tempo"), Music.TempoAt(100.0), 128.0);
		TestEqual(TEXT("The beats of a phrase"), Music.Act(0).PhraseBeats, 16);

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
