#include "Misc/AutomationTest.h"

#include "HallSound/PicturePace.h"

#if WITH_DEV_AUTOMATION_TESTS && WITH_EDITOR

/**
 * The pace of the stage's pictures.
 */
BEGIN_DEFINE_SPEC(FPicturePaceSpec, "Perihelion.PicturePace", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

/**
 * The pace after pictures that were done one by one at some moments, seconds.
 */
static double After(TConstArrayView<double> DoneAt);

END_DEFINE_SPEC(FPicturePaceSpec)

double FPicturePaceSpec::After(const TConstArrayView<double> DoneAt)
{
	Perihelion::FPicturePace Pace;

	for (const double At : DoneAt)
	{
		Pace.Take(At, 1);
	}

	return Pace.Seconds();
}

void FPicturePaceSpec::Define()
{
	using namespace Perihelion;

	It(TEXT("is not known before three pictures have followed one"), [this]() {
		TestEqual(TEXT("After two, seconds"), After({1.0, 1.06, 1.12}), 0.0);
		TestEqual(TEXT("After three, seconds"), After({1.0, 1.06, 1.12, 1.18}), 0.06, 1e-9);
	});

	It(TEXT("follows a change after two pictures"), [this]() {
		TestEqual(TEXT("After one, seconds"), After({1.0, 1.06, 1.12, 1.18, 1.28}), 0.06, 1e-9);
		TestEqual(TEXT("After two, seconds"), After({1.0, 1.06, 1.12, 1.18, 1.28, 1.38}), 0.1, 1e-9);
	});

	It(TEXT("is not moved by a single picture that was held up"), [this]() {
		TestEqual(TEXT("Right after it, seconds"), After({1.0, 1.06, 1.12, 1.18, 1.58}), 0.06, 1e-9);
		TestEqual(TEXT("Two pictures later, seconds"), After({1.0, 1.06, 1.12, 1.18, 1.58, 1.64, 1.7}), 0.06, 1e-9);
	});

	It(TEXT("shares the time out among pictures that were found done at once"), [this]() {
		FPicturePace Pace;
		Pace.Take(1.0, 1);
		Pace.Take(1.12, 2);
		Pace.Take(1.24, 2);
		Pace.Take(1.42, 3);
		TestEqual(TEXT("Seconds"), Pace.Seconds(), 0.06, 1e-9);
	});

	It(TEXT("is not moved by several pictures that one thing held up"), [this]() {
		FPicturePace Pace;
		Pace.Take(1.0, 1);
		Pace.Take(1.06, 1);
		Pace.Take(1.12, 1);
		Pace.Take(1.18, 1);
		Pace.Take(1.58, 2);
		TestEqual(TEXT("Right after them, seconds"), Pace.Seconds(), 0.06, 1e-9);

		Pace.Take(1.64, 1);
		TestEqual(TEXT("One picture later, seconds"), Pace.Seconds(), 0.06, 1e-9);
	});

	It(TEXT("believes no step longer than any picture takes"), [this]() {
		TestEqual(TEXT("Seconds"), After({1.0, 21.0, 41.0, 61.0}), FPicturePace::LongestSeconds, 1e-9);
	});
}

#endif
