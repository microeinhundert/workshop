#include "Misc/AutomationTest.h"

#include "HallSound/SoundCue.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * Cues brought to the one rate a timeline plays them at.
 */
BEGIN_DEFINE_SPEC(FSoundCueSheetSpec, "Perihelion.SoundCueSheet", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

private:
/**
 * A clip of a tenth of a second at a rate, which holds one level all through.
 */
static TSharedRef<const Perihelion::FSoundClip> Level(const int32 SampleRate)
{
	const TSharedRef<Perihelion::FSoundClip> Clip = MakeShared<Perihelion::FSoundClip>();
	Clip->SampleRate = SampleRate;
	Clip->Samples.Init(Perihelion::SoundClips::SampleOf(0.5f), SampleRate / 10);

	return Clip;
}

END_DEFINE_SPEC(FSoundCueSheetSpec)

void FSoundCueSheetSpec::Define()
{
	using namespace Perihelion;

	It(TEXT("brings a clip that several cues share to its rate once, and keeps when and how loud each is heard"), [this]() {
		const TSharedRef<const FSoundClip> Voice = Level(24000);
		const FSoundCueSheet Sheet({{.Clip = Voice, .Seconds = 1.0, .Gain = 0.25f}, {.Clip = Voice, .Seconds = 2.5}, {.Clip = Level(24000), .Seconds = 4.0}}, 48000);
		const TConstArrayView<FSoundCue> Cues = Sheet.Cues();

		if (!TestEqual(TEXT("Its cues"), Cues.Num(), 3))
		{
			return;
		}

		TestEqual(TEXT("Its rate"), Sheet.SampleRate(), 48000);
		TestEqual(TEXT("The rate of a clip"), Cues[0].Clip->SampleRate, 48000);
		TestEqual(TEXT("How long that clip lasts, seconds"), Cues[0].Clip->Seconds(), 0.1, 0.002);
		TestTrue(TEXT("The two cues of one clip share one again"), &Cues[0].Clip.Get() == &Cues[1].Clip.Get());
		TestTrue(TEXT("A cue of another clip has its own"), &Cues[2].Clip.Get() != &Cues[0].Clip.Get());
		TestEqual(TEXT("When the first is heard, seconds"), Cues[0].Seconds, 1.0);
		TestEqual(TEXT("How loud the first is"), Cues[0].Gain, 0.25f);
		TestEqual(TEXT("When the second is heard, seconds"), Cues[1].Seconds, 2.5);
	});

	It(TEXT("keeps a clip that has its rate as it is"), [this]() {
		const TSharedRef<const FSoundClip> Beat = Level(48000);
		const FSoundCueSheet Sheet({{.Clip = Beat}}, 48000);

		TestTrue(TEXT("The same clip"), &Sheet.Cues()[0].Clip.Get() == &Beat.Get());
	});

	It(TEXT("lays more over what it has, whose cues stay the very same, and leaves itself as it was"), [this]() {
		const FSoundCueSheet Sheet({{.Clip = Level(24000), .Seconds = 1.0}, {.Clip = Level(48000), .Seconds = 2.0}}, 48000);
		const TSharedRef<const FSoundCueSheet> More = Sheet.With({{.Clip = Level(24000), .Seconds = 3.0, .Gain = 0.5f}});

		if (!TestEqual(TEXT("Its cues"), More->Cues().Num(), 3))
		{
			return;
		}

		TestEqual(TEXT("The cues of the sheet it was made of"), Sheet.Cues().Num(), 2);
		TestEqual(TEXT("Its rate"), More->SampleRate(), 48000);
		TestTrue(TEXT("The first cue has the same clip in both"), &More->Cues()[0].Clip.Get() == &Sheet.Cues()[0].Clip.Get());
		TestTrue(TEXT("The second too"), &More->Cues()[1].Clip.Get() == &Sheet.Cues()[1].Clip.Get());
		TestEqual(TEXT("The rate of what was added"), More->Cues()[2].Clip->SampleRate, 48000);
		TestEqual(TEXT("When it is heard, seconds"), More->Cues()[2].Seconds, 3.0);
		TestEqual(TEXT("How loud it is"), More->Cues()[2].Gain, 0.5f);
	});
}

#endif
