#include "Misc/AutomationTest.h"

#include "HallSound/SoundTimeline.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * How cues become samples: each at its own frame, the same played to and jumped to, and no click where a run starts or
 * ends.
 */
BEGIN_DEFINE_SPEC(FSoundTimelineSpec, "Perihelion.SoundTimeline", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

private:
/**
 * The rate of these timelines, frames a second.
 */
static constexpr int32 Rate = 48000;

/**
 * A clip that holds one level all through.
 */
static TSharedRef<const Perihelion::FSoundClip> Level(const float Value, const double Seconds)
{
	const TSharedRef<Perihelion::FSoundClip> Clip = MakeShared<Perihelion::FSoundClip>();
	Clip->Samples.Init(Value, FMath::RoundToInt32(Seconds * Rate));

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
		TestEqual(TEXT("Its first frame, at its full level"), Heard[4800], 0.3f, 1e-6f);
		TestEqual(TEXT("Its last frame"), Heard[5279], 0.3f, 1e-6f);
		TestEqual(TEXT("The frame after it"), Heard[5280], 0.0f);
		TestEqual(TEXT("Where it stands, seconds"), Timeline.Moment().Get(-1.0), 7501.0 / Rate, 1e-9);
	});

	It(TEXT("keeps the left and the right of a clip that has both"), [this]() {
		const TSharedRef<FSoundClip> Clip = MakeShared<FSoundClip>();
		Clip->Channels = ESoundChannels::Stereo;
		Clip->Samples = {0.1f, -0.2f, 0.3f, -0.4f};
		FSoundTimeline Timeline(Rate);
		Timeline.Play(Sheet({{.Clip = Clip}}), 0.0);
		TArray<float> Out;
		Out.SetNumUninitialized(4);
		Timeline.Render(Out);

		TestEqual(TEXT("Both, side by side"), Out, Clip->Samples);
	});

	It(TEXT("sounds the same jumped to as played to, once it has faded in"), [this]() {
		const TSharedRef<FSoundClip> Clip = MakeShared<FSoundClip>();

		for (int32 Frame = 0; Frame < Rate; ++Frame)
		{
			Clip->Samples.Add(static_cast<float>(FMath::Sin(Frame * 0.02)));
		}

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
}

#endif
