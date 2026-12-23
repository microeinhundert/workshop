#include "Misc/AutomationTest.h"

#include "Crowd/People/HeadForm.h"
#include "Crowd/People/PersonDesign.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * The heads of the crowd's people, held to an adult head's measures and to what makes one read as a person: ears that
 * stand off, a nose that stands out, eyes set back between lids that can close, a hairline round a bare face.
 */
BEGIN_DEFINE_SPEC(FHeadFormSpec, "Perihelion.HeadForm", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

/**
 * Where the skin lies on the way in from outside a head along a direction, centimetres in the head's frame.
 */
static FVector SkinFrom(const Perihelion::HeadForm::FShape& Shape, const FVector& Outside, const FVector& Toward)
{
	FVector At = Outside;

	for (int32 Step = 0; Step < 60; ++Step)
	{
		At += Toward * 0.8 * Perihelion::HeadForm::Distance(Shape, At);
	}

	return At;
}

/**
 * Every design whose head the stage shows, the performer's last.
 */
static TArray<Perihelion::FPersonDesign> Designs()
{
	TArray<Perihelion::FPersonDesign> All(Perihelion::CrowdDesigns());
	All.Add(Perihelion::PerformerDesign());

	return All;
}

END_DEFINE_SPEC(FHeadFormSpec)

void FHeadFormSpec::Define()
{
	using namespace Perihelion;

	Describe(TEXT("A head"), [this]() {
		// The 5th to 95th percentiles of adults' head breadth and length, a centimetre wider either way.
		It(TEXT("has an adult's breadth and length"), [this]() {
			for (const FPersonDesign& Design : Designs())
			{
				const HeadForm::FShape& Shape = Design.Shape.Head;
				const double Breadth = 2.0 * SkinFrom(Shape, FVector(20.0, -2.0, 4.0), FVector(-1.0, 0.0, 0.0)).X;
				const double Length = SkinFrom(Shape, FVector(0.0, 25.0, 2.0), FVector(0.0, -1.0, 0.0)).Y - SkinFrom(Shape, FVector(0.0, -25.0, 2.0), FVector(0.0, 1.0, 0.0)).Y;
				TestTrue(FString::Printf(TEXT("%s's head is %.1f cm broad, 13 to 17.5"), Design.Name, Breadth), Breadth >= 13.0 && Breadth <= 17.5);
				TestTrue(FString::Printf(TEXT("%s's head is %.1f cm long, 17 to 21.5"), Design.Name, Length), Length >= 17.0 && Length <= 21.5);
			}
		});

		It(TEXT("has a nose that stands out before the lips, and ears that stand off the skull"), [this]() {
			for (const FPersonDesign& Design : Designs())
			{
				const HeadForm::FShape& Shape = Design.Shape.Head;
				const double Nose = SkinFrom(Shape, FVector(0.0, 25.0, -4.0), FVector(0.0, -1.0, 0.0)).Y;
				const double Lips = SkinFrom(Shape, FVector(0.0, 25.0, -6.6), FVector(0.0, -1.0, 0.0)).Y;
				TestTrue(FString::Printf(TEXT("%s's nose stands %.1f cm out, 0.8 to 3"), Design.Name, Nose - Lips), Nose - Lips > 0.8 && Nose - Lips < 3.0);

				const double Ear = SkinFrom(Shape, FVector(20.0, -2.2, -0.5), FVector(-1.0, 0.0, 0.0)).X;
				const double Skull = SkinFrom(Shape, FVector(20.0, -6.0, -0.5), FVector(-1.0, 0.0, 0.0)).X;
				TestTrue(FString::Printf(TEXT("%s's ear stands %.1f cm off, over 1"), Design.Name, Ear - Skull), Ear - Skull > 1.0);
			}
		});

		// A long nose once stood apart from its wings, and light fell through between them.
		It(TEXT("has a nose of one piece, from its tip to its wings, but for grooves under half a millimetre"), [this]() {
			for (const FPersonDesign& Design : Designs())
			{
				const HeadForm::FShape& Shape = Design.Shape.Head;
				const FVector Tip = SkinFrom(Shape, FVector(0.0, 25.0, -4.0), FVector(0.0, -1.0, 0.0));
				const FVector Wing(1.1 * Shape.NoseBreadth, 8.6, -4.2);

				for (const double Share : {0.2, 0.4, 0.6, 0.8})
				{
					const FVector Within = FMath::Lerp(Tip - FVector(0.0, 0.4, 0.0), Wing, Share);
					TestTrue(FString::Printf(TEXT("%s's nose at %.0f%% of the way to its wing lies %.2f cm outside"), Design.Name, 100.0 * Share, HeadForm::Distance(Shape, Within)), HeadForm::Distance(Shape, Within) < 0.05);
				}
			}
		});

		It(TEXT("shows the eyeball between its lids, and hides it when they turn shut"), [this]() {
			const HeadForm::FShape Shape;
			const FVector Pupil = HeadForm::EyeCentre + FVector(0.0, HeadForm::EyeRadius, 0.0);
			TestTrue(TEXT("The pupil lies outside the skin"), HeadForm::Distance(Shape, Pupil) > 0.05);

			for (const double Share : {0.25, 0.5, 0.75})
			{
				const FVector Upper = HeadForm::UpperMargin(Share);
				const FVector Lower = HeadForm::LowerMargin(Share);
				TestTrue(FString::Printf(TEXT("The lids stand %.2f cm apart, 0.4 to 1.2"), Upper.Z - Lower.Z), Upper.Z - Lower.Z > 0.4 && Upper.Z - Lower.Z < 1.2);
				TestTrue(TEXT("The upper margin goes with the lid"), HeadForm::LidShare(Upper) > 0.8);

				const FVector Shut = HeadForm::EyeCentre + FQuat(FVector::XAxisVector, FMath::DegreesToRadians(-HeadForm::LidTurn)).RotateVector(Upper - HeadForm::EyeCentre);
				TestTrue(FString::Printf(TEXT("Shut, the upper margin comes to %.2f cm over the lower"), Shut.Z - Lower.Z), Shut.Z - Lower.Z < 0.12);
			}

			TestEqual(TEXT("The brow stays when the lid turns"), HeadForm::LidShare(FVector(3.1, 8.0, 1.9)), 0.0, 0.01);
			TestEqual(TEXT("The lower lid stays"), HeadForm::LidShare(HeadForm::LowerMargin(0.5)), 0.0, 0.01);
		});

		It(TEXT("drops the chin and the lower lip with the jaw, not the upper lip nor the neck"), [this]() {
			TestTrue(TEXT("The chin"), HeadForm::JawShare(FVector(0.0, 8.6, -10.0)) > 0.95);
			TestTrue(TEXT("The lower lip"), HeadForm::JawShare(FVector(0.0, 9.0, -7.5)) > 0.8);
			TestEqual(TEXT("The upper lip"), HeadForm::JawShare(FVector(0.0, 9.1, -6.5)), 0.0, 0.05);
			TestEqual(TEXT("The nape"), HeadForm::JawShare(FVector(0.0, -7.5, -9.0)), 0.0, 0.01);
			TestEqual(TEXT("The throat's foot"), HeadForm::JawShare(FVector(0.0, 1.0, -16.0)), 0.0, 0.01);
		});

		It(TEXT("grows hair on the crown and the back, none on the face"), [this]() {
			TestTrue(TEXT("The crown"), HeadForm::ScalpDepth(FVector(0.0, -1.0, 11.5), 0.0) > 3.0);
			TestTrue(TEXT("The back"), HeadForm::ScalpDepth(FVector(0.0, -10.0, 2.0), 0.0) > 3.0);
			TestTrue(TEXT("The forehead"), HeadForm::ScalpDepth(FVector(0.0, 9.3, 3.5), 0.0) < 0.0);
			TestTrue(TEXT("The cheek"), HeadForm::ScalpDepth(FVector(5.0, 6.0, -3.0), 0.0) < 0.0);
			TestTrue(TEXT("The nape's foot"), HeadForm::ScalpDepth(FVector(0.0, -7.5, -9.0), 0.0) < 0.0);
		});
	});
}

#endif
