#include "Misc/AutomationTest.h"

#include "Surfaces/ExitSign.h"
#include "Surfaces/ScreenLuminance.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * The exit sign's drawing against the signs it stands for: the arrow for the movement of people of ISO 3864-3, whose
 * point is 84 to 86 degrees wide, and the escape sign E002 of ISO 7010. Places are shares of a square field, x to the
 * right and y down.
 */
BEGIN_DEFINE_SPEC(FExitSignSpec, "Perihelion.ExitSign", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

/**
 * The steps a field is looked at in, across and down.
 */
static constexpr int32 Steps = 1000;

/**
 * Whether a place of the right field, the arrow's, is white.
 */
static bool IsArrow(const double X, const double Y)
{
	return Perihelion::ExitSign::IsWhite(FVector2D(0.5 + 0.5 * X, Y));
}

/**
 * Whether a place of the left field, the figure's, is white.
 */
static bool IsLight(const double X, const double Y)
{
	return Perihelion::ExitSign::IsWhite(FVector2D(0.5 * X, Y));
}

/**
 * How wide the arrow is at a height, from its leftmost white to its rightmost.
 */
static double WidthAt(const double Y)
{
	double Left = 1.0;
	double Right = 0.0;

	for (int32 Step = 0; Step < Steps; ++Step)
	{
		const double X = (Step + 0.5) / Steps;

		if (IsArrow(X, Y))
		{
			Left = FMath::Min(Left, X);
			Right = FMath::Max(Right, X);
		}
	}

	return FMath::Max(Right - Left, 0.0);
}

/**
 * The lowest height the arrow reaches down to on its axis.
 */
static double Tip()
{
	for (int32 Step = Steps - 1; Step >= 0; --Step)
	{
		if (IsArrow(0.5, (Step + 0.5) / Steps))
		{
			return (Step + 0.5) / Steps;
		}
	}

	return 0.0;
}

END_DEFINE_SPEC(FExitSignSpec)

void FExitSignSpec::Define()
{
	using namespace Perihelion;

	Describe(TEXT("The arrow"), [this]() {
		It(TEXT("ends in a point: white just above its tip, green beside it and below it"), [this]() {
			TestTrue(TEXT("White on the axis, a hundredth above the tip"), IsArrow(0.5, Tip() - 0.01));
			TestFalse(TEXT("Green a fiftieth to its left there"), IsArrow(0.48, Tip() - 0.01));
			TestFalse(TEXT("Green a fiftieth to its right there"), IsArrow(0.52, Tip() - 0.01));
			TestFalse(TEXT("Green under the tip"), IsArrow(0.5, Tip() + 0.01));
		});

		It(TEXT("opens 84 to 87 degrees from its point"), [this]() {
			const double Opening = 2.0 * FMath::RadiansToDegrees(FMath::Atan(0.5 * (WidthAt(Tip() - 0.3) - WidthAt(Tip() - 0.1)) / 0.2));

			TestTrue(FString::Printf(TEXT("%.1f degrees"), Opening), Opening >= 84.0 && Opening <= 87.0);
		});

		It(TEXT("keeps a tenth of the field clear on every side"), [this]() {
			for (int32 Step = 0; Step < Steps; ++Step)
			{
				const double Along = (Step + 0.5) / Steps;

				if (IsArrow(Along, 0.09) || IsArrow(Along, 0.91) || IsArrow(0.09, Along) || IsArrow(0.91, Along))
				{
					AddError(FString::Printf(TEXT("White in the margin at %.3f"), Along));

					return;
				}
			}
		});
	});

	Describe(TEXT("The figure"), [this]() {
		It(TEXT("runs green in a white doorway wider than half the field, its trailing foot out of it in a white outline"), [this]() {
			TestTrue(TEXT("The doorway's left post"), IsLight(0.22, 0.15));
			TestTrue(TEXT("The doorway's right post"), IsLight(0.78, 0.15));
			TestFalse(TEXT("The head"), IsLight(0.587, 0.222));
			TestFalse(TEXT("The trunk"), IsLight(0.48, 0.45));
			TestFalse(TEXT("The foot out of the doorway"), IsLight(0.17, 0.73));
			TestTrue(TEXT("The outline over it"), IsLight(0.17, 0.68));
			TestFalse(TEXT("The field round the outline"), IsLight(0.17, 0.62));
		});
	});

	It(TEXT("shines 200 nits or more over the whole face"), [this]() {
		int32 White = 0;

		for (int32 Row = 0; Row < Steps; ++Row)
		{
			for (int32 Column = 0; Column < Steps; ++Column)
			{
				White += ExitSign::IsWhite(FVector2D(Column + 0.5, Row + 0.5) / Steps) ? 1 : 0;
			}
		}

		const double Share = static_cast<double>(White) / (Steps * Steps);
		const double Nits = FMath::Lerp(static_cast<double>(ScreenLuminance::ExitSignGreen), static_cast<double>(ScreenLuminance::ExitSignWhite), Share);

		TestTrue(FString::Printf(TEXT("%.0f nits, %.0f %% of the face white"), Nits, 100.0 * Share), Nits >= 200.0);
	});
}

#endif
