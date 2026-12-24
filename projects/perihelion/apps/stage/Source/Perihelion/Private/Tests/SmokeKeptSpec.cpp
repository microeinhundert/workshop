#include "Misc/AutomationTest.h"

#include "Confetti/HlslNames.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * The shaders' text of what a ray's smoke lets pass.
 */
namespace Perihelion::SmokeKeptText
{
	using namespace HlslNames;

// The numbers of the text are HLSL's floats, which C++ reads as doubles.
#pragma clang diagnostic push
#pragma clang diagnostic ignored "-Wimplicit-float-conversion"
/**
 * How a loop is laid out is the shader compiler's to be told.
 */
#define UNROLL
#include "StageSmokeKept.ush"
#undef UNROLL
#pragma clang diagnostic pop
}

/**
 * What the smoke lets pass along a ray between the places its look marked.
 */
BEGIN_DEFINE_SPEC(FSmokeKeptSpec, "Perihelion.SmokeKept", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

/**
 * A ray that meets a jet two metres deep and comes out with a twentieth of its light.
 */
struct FCrossing
{
	/**
	 * Where the smoke begins, its marks and where it ends, metres.
	 */
	float Places[6] = {3.0f, 3.5f, 3.8f, 4.1f, 4.6f, 5.0f};

	/**
	 * The share that passes at each.
	 */
	float Levels[6] = {1.0f, 0.8f, 0.5f, 0.25f, 0.08f, 0.05f};

	/**
	 * The share that passes at a distance.
	 */
	double At(const double Metres)
	{
		return Perihelion::SmokeKeptText::StageSmokeKeptAlong(Places, Levels, static_cast<float>(Metres));
	}
};

END_DEFINE_SPEC(FSmokeKeptSpec)

void FSmokeKeptSpec::Define()
{
	It(TEXT("passes through every mark, and all the light before the smoke and what is left after it"), [this]() {
		FCrossing Crossing;

		for (int32 Place = 0; Place < 6; ++Place)
		{
			TestEqual(FString::Printf(TEXT("At %.1f m"), Crossing.Places[Place]), Crossing.At(Crossing.Places[Place]), static_cast<double>(Crossing.Levels[Place]), 1e-3);
		}

		TestEqual(TEXT("Before it"), Crossing.At(1.0), 1.0);
		TestEqual(TEXT("After it"), Crossing.At(9.0), 0.05, 1e-6);
	});

	It(TEXT("falls without a corner, so that a beam shows no edge where a mark lies"), [this]() {
		FCrossing Crossing;
		constexpr double Step = 0.01;
		double Before = 0.0;
		double Steepest = 0.0;
		double Sharpest = 0.0;

		for (int32 Place = 0; Place < 220; ++Place)
		{
			const double Metres = 2.9 + Step * Place;
			const double Falls = (Crossing.At(Metres) - Crossing.At(Metres + Step)) / Step;
			TestTrue(FString::Printf(TEXT("At %.2f m it never rises"), Metres), Falls > -1e-3);
			Sharpest = FMath::Max(Sharpest, FMath::Abs(Falls - Before));
			Steepest = FMath::Max(Steepest, Falls);
			Before = Falls;
		}

		TestTrue(FString::Printf(TEXT("In a centimetre its fall changes by %.0f %% of the steepest"), 100.0 * Sharpest / Steepest), Sharpest < 0.12 * Steepest);
	});

	It(TEXT("throws a light behind it at the eye where it is thin, and evenly where it hides what is behind it"), [this]() {
		constexpr float Strays = 0.27f;
		const double Even = Perihelion::SmokeKeptText::StageSmokeThrows(1.0f, 0.0f, Strays);
		TestEqual(TEXT("A trace of it, as a droplet does"), Perihelion::SmokeKeptText::StageSmokeThrows(2.0f, 1.0f, Strays), 2.0f, 1e-4f);
		TestEqual(TEXT("A column toward the light"), static_cast<double>(Perihelion::SmokeKeptText::StageSmokeThrows(2.0f, 0.0f, Strays)), Even, 1e-6);
		TestEqual(TEXT("and away from it"), static_cast<double>(Perihelion::SmokeKeptText::StageSmokeThrows(0.02f, 0.0f, Strays)), Even, 1e-6);
	});

	It(TEXT("throws half of what falls on a deep column back over all ways, however far its droplets throw light on"), [this]() {
		for (const double Strays : {0.1, 0.27, 1.0})
		{
			// What an eye that looks along the light gathers of it: the smoke fades to the eye by all it stops, and the
			// light on its way in by what strays alone.
			const double Gathered = Perihelion::SmokeKeptText::StageSmokeThrows(1.0f, 0.0f, static_cast<float>(Strays)) / (1.0 + Strays);
			TestEqual(FString::Printf(TEXT("With %.0f %% straying"), 100.0 * Strays), Gathered, 0.5 / (4.0 * UE_DOUBLE_PI), 1e-6);
		}
	});

	It(TEXT("holds where the light never falls to a mark, whose place is then the smoke's end"), [this]() {
		FCrossing Thin = {.Places = {3.0f, 3.9f, 5.0f, 5.0f, 5.0f, 5.0f}, .Levels = {1.0f, 0.8f, 0.6f, 0.6f, 0.6f, 0.6f}};
		TestEqual(TEXT("At its mark"), Thin.At(3.9), 0.8, 1e-3);
		TestTrue(FString::Printf(TEXT("Between the mark and the end, %.2f"), Thin.At(4.5)), Thin.At(4.5) < 0.78 && Thin.At(4.5) > 0.6);
		TestEqual(TEXT("After it"), Thin.At(5.5), 0.6, 1e-6);
	});
}

#endif
