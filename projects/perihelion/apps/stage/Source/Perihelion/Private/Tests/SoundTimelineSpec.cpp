#include "Misc/AutomationTest.h"

#include "HallSound/SoundTimeline.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * How cues become samples: each at its own frame, the same played
 * to and jumped to, and no click where a run starts or ends.
 */
BEGIN_DEFINE_SPEC(FSoundTimelineSpec, "Perihelion.SoundTimeline", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

private:
/**
 * The rate of these timelines, frames a second.
 */
static constexpr int32 Rate = 48000;

/**
 * How far a level may be off what it was asked for: by the step from one 16-bit sample to the next.
 */
static constexpr float SampleStep = 1.0f / Perihelion::FSoundClip::FullScale;

/**
 * A clip that holds one level all through.
 */
static TSharedRef<const Perihelion::FSoundClip> Level(const float Value, const double Seconds)
{
	const TSharedRef<Perihelion::FSoundClip> Clip = MakeShared<Perihelion::FSoundClip>();
	Clip->Samples.Init(Perihelion::SoundClips::SampleOf(Value), FMath::RoundToInt32(Seconds * Rate));

	return Clip;
}

/**
 * A clip of a second that swings from one end of the scale to the other.
 */
static TSharedRef<const Perihelion::FSoundClip> Swing()
{
	const TSharedRef<Perihelion::FSoundClip> Clip = MakeShared<Perihelion::FSoundClip>();

	for (int32 Frame = 0; Frame < Rate; ++Frame)
	{
		Clip->Samples.Add(Perihelion::SoundClips::SampleOf(static_cast<float>(FMath::Sin(Frame * 0.02))));
	}

	return Clip;
}

/**
 * Cues as a timeline of that rate plays them.
 */
static TSharedRef<const Perihelion::FSoundCueSheet> Sheet(const TArray<Perihelion::FSoundCue>& Cues)
{
	return MakeShared<const Perihelion::FSoundCueSheet>(Cues, Rate);
}

/**
 * The left samples of the next frames.
 */
static TArray<float> Next(Perihelion::FSoundTimeline& Timeline, const int32 Frames)
{
	TArray<float> Both;
	Both.SetNumUninitialized(Frames * Perihelion::FSoundTimeline::Channels);
	Timeline.Render(Both);
	TArray<float> Left;

	for (int32 Frame = 0; Frame < Frames; ++Frame)
	{
		Left.Add(Both[Frame * Perihelion::FSoundTimeline::Channels]);
	}

	return Left;
}

/**
 * The largest step from one sample to the next, the first counted from what came before.
 */
static float LargestStep(const TArray<float>& Samples, float Before)
{
	float Largest = 0.0f;

	for (const float Sample : Samples)
	{
		Largest = FMath::Max(Largest, FMath::Abs(Sample - Before));
		Before = Sample;
	}

	return Largest;
}

END_DEFINE_SPEC(FSoundTimelineSpec)

void FSoundTimelineSpec::Define()
{
	using namespace Perihelion;

	It(TEXT("is silent until it plays, and before its first cue"), [this]() {
		FSoundTimeline Timeline(Rate);
		TestFalse(TEXT("It stands at no moment"), Timeline.Moment().IsSet());
		TestEqual(TEXT("It is silent"), LargestStep(Next(Timeline, 100), 0.0f), 0.0f);
	});

	It(TEXT("starts and ends a cue on its own frame, at its gain, whatever the blocks are"), [this]() {
		FSoundTimeline Timeline(Rate);
		Timeline.Play(Sheet({{.Clip = Level(0.5f, 0.01), .Seconds = 0.1, .Gain = 0.6f}}), 0.0);
		TArray<float> Heard;

		for (const int32 Block : {1000, 3799, 2, 700, 2000})
		{
			Heard.Append(Next(Timeline, Block));
		}

		TestEqual(TEXT("The frame before it"), Heard[4799], 0.0f);
		TestEqual(TEXT("Its first frame, at its full level"), Heard[4800], 0.3f, SampleStep);
		TestEqual(TEXT("Its last frame"), Heard[5279], 0.3f, SampleStep);
		TestEqual(TEXT("The frame after it"), Heard[5280], 0.0f);
		TestEqual(TEXT("Where it stands, seconds"), Timeline.Moment().Get(-1.0), 7501.0 / Rate, 1e-9);
	});

	It(TEXT("fades the last hundredth of a second of a cue out to nothing where it is asked to, and leaves the rest"), [this]() {
		FSoundTimeline Timeline(Rate);
		Timeline.Play(Sheet({{.Clip = Level(0.5f, 0.1), .bDoesFadeOut = true}}), 0.0);
		const TArray<float> Heard = Next(Timeline, 4800);

		TestEqual(TEXT("Its last frame before the fade"), Heard[4319], 0.5f, SampleStep);
		TestEqual(TEXT("Half through the fade"), Heard[4559], 0.25f, 0.001f);
		TestEqual(TEXT("Its last frame"), Heard[4799], 0.0f);
	});

	It(TEXT("keeps the left and the right of a clip that has both"), [this]() {
		const TSharedRef<FSoundClip> Clip = MakeShared<FSoundClip>();
		Clip->Channels = ESoundChannels::Stereo;
		Clip->Samples = {4096, -8192, 12288, -16384};
		FSoundTimeline Timeline(Rate);
		Timeline.Play(Sheet({{.Clip = Clip}}), 0.0);
		TArray<float> Out;
		Out.SetNumUninitialized(4);
		Timeline.Render(Out);

		TestEqual(TEXT("Both, side by side"), Out, TArray<float>({0.125f, -0.25f, 0.375f, -0.5f}));
	});

	It(TEXT("sounds the same jumped to as played to, once it has faded in"), [this]() {
		const TSharedRef<const FSoundClip> Clip = Swing();
		FSoundTimeline Played(Rate);
		Played.Play(Sheet({{.Clip = Clip, .Seconds = 0.0}}), 0.0);
		Next(Played, Rate / 2);
		FSoundTimeline Jumped(Rate);
		Jumped.Play(Sheet({{.Clip = Clip, .Seconds = 0.0}}), 0.5);
		const int32 Fade = FMath::CeilToInt32(FSoundTimeline::FadeSeconds * Rate);
		Next(Played, Fade);
		Next(Jumped, Fade);

		TestEqual(TEXT("The frames after"), Next(Jumped, 1000), Next(Played, 1000));
	});

	It(TEXT("does not click where it starts within a sound, stops within one or jumps between two"), [this]() {
		FSoundTimeline Timeline(Rate);
		const TSharedRef<const FSoundCueSheet> Cues = Sheet({{.Clip = Level(0.8f, 2.0), .Seconds = 0.0}});
		// A fade over 10 ms moves by a 480th of the level each frame; two that cross, by no more than both.
		constexpr float Smooth = 2.0f * 0.8f / 480.0f;
		Timeline.Play(Cues, 0.5);
		const TArray<float> Started = Next(Timeline, 1000);
		TestTrue(TEXT("Started within it"), LargestStep(Started, 0.0f) <= Smooth);
		TestEqual(TEXT("It is there"), Started.Last(), 0.8f, 1e-4f);

		Timeline.Play(Cues, 1.0);
		const TArray<float> First = Next(Timeline, 100);
		Timeline.Play(Cues, 1.2);
		const TArray<float> Second = Next(Timeline, 1000);
		TestTrue(TEXT("Jumped"), LargestStep(First, Started.Last()) <= Smooth);
		TestTrue(TEXT("Jumped again within the fade"), LargestStep(Second, First.Last()) <= 1.5f * Smooth);

		Timeline.Stop();
		const TArray<float> Ended = Next(Timeline, 1000);
		TestTrue(TEXT("Stopped"), LargestStep(Ended, Second.Last()) <= Smooth);
		TestEqual(TEXT("It is silent after the fade"), Ended[480], 0.0f);
		TestFalse(TEXT("It stands at no moment"), Timeline.Moment().IsSet());
		TestTrue(TEXT("It holds the sheet no longer"), Cues.IsUnique());
	});

	It(TEXT("goes on with more laid over a run it was just asked to end, as if it had not ended, and starts what was added on its frame"), [this]() {
		const TSharedRef<const FSoundCueSheet> Cues = Sheet({{.Clip = Swing(), .Seconds = 0.0}});
		FSoundTimeline Alone(Rate);
		Alone.Play(Cues, 0.25);
		const TArray<float> Whole = Next(Alone, 3000);

		// The second run starts within the fade of the first, so the end of a run before is still heard as it goes on.
		FSoundTimeline Timeline(Rate);
		Timeline.Play(Cues, 0.0);
		Next(Timeline, 100);
		Timeline.Play(Cues, 0.25);
		TArray<float> Heard = Next(Timeline, 200);
		FSoundTimeline Twin(Rate);
		Twin.Play(Cues, 0.0);
		Next(Twin, 100);
		Twin.Play(Cues, 0.25);
		const TArray<float> Unbroken = Next(Twin, 3000);
		Timeline.Stop();
		// The cue that is added starts 2,000 frames into the run.
		Timeline.GoOn(Cues->With({{.Clip = Level(0.25f, 0.01), .Seconds = 0.25 + 2000.0 / Rate}}));
		Heard.Append(Next(Timeline, 2800));

		TestEqual(TEXT("Where it stands, seconds"), Timeline.Moment().Get(-1.0), 0.25 + 3000.0 / Rate, 1e-9);
		TestEqual(TEXT("What is heard before the added cue"), TArray<float>(MakeArrayView(Heard).Left(2000)), TArray<float>(MakeArrayView(Unbroken).Left(2000)));
		TestEqual(TEXT("Its first frame, over what plays"), Heard[2000], Whole[2000] + 0.25f, 1e-6f);
		TestEqual(TEXT("Its last frame"), Heard[2479], Whole[2479] + 0.25f, 1e-6f);
		TestEqual(TEXT("The frame after it"), Heard[2480], Whole[2480], 1e-6f);
	});

	It(TEXT("goes on with nothing where no run was just ended"), [this]() {
		const TSharedRef<const FSoundCueSheet> Cues = Sheet({{.Clip = Level(0.5f, 1.0), .Seconds = 0.0}});
		FSoundTimeline Never(Rate);
		Never.GoOn(Cues);
		TestFalse(TEXT("One that never played stands at no moment"), Never.Moment().IsSet());

		FSoundTimeline Faded(Rate);
		Faded.Play(Cues, 0.0);
		Next(Faded, 100);
		Faded.Stop();
		Next(Faded, 100);
		Faded.GoOn(Cues);
		TestFalse(TEXT("One whose end was heard since stands at none either"), Faded.Moment().IsSet());
		TestEqual(TEXT("And is silent after the fade"), Next(Faded, 1000).Last(), 0.0f);
	});
}

#endif
