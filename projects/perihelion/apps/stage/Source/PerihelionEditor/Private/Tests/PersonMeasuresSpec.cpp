#include "Misc/AutomationTest.h"

#include "Crowd/CrowdCast.h"
#include "Crowd/People/FormMesher.h"
#include "Crowd/People/PersonDesign.h"
#include "Crowd/People/PersonMeasures.h"
#include "Crowd/People/PersonMesher.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * What a person's parts are built from, where a wrong measure shows in the picture: how the top falls over the body,
 * and how much light the skin beside it takes.
 */
BEGIN_DEFINE_SPEC(FPersonMeasuresSpec, "Perihelion.PersonMeasures", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

/**
 * The crowd's joints, an error being the test's.
 */
TOptional<Perihelion::BodyForm::FJoints> Joints()
{
	const TValueOrError<FReferenceSkeleton, FString> Bones = Perihelion::CrowdCast::Bones();

	if (Bones.HasError())
	{
		AddError(Bones.GetError());

		return {};
	}

	TValueOrError<Perihelion::BodyForm::FJoints, FString> Found = Perihelion::PersonMesher::JointsOf(Bones.GetValue());

	if (Found.HasError())
	{
		AddError(Found.GetError());

		return {};
	}

	return Found.StealValue();
}

/**
 * How far before the feet's line a form's front lies at a place across it and a height, centimetres.
 */
static double Front(const Perihelion::FormMesher::FForm& Form, const double Across, const double Height)
{
	FVector At(Across, 40.0, Height);

	for (int32 Step = 0; Step < 80; ++Step)
	{
		At.Y -= 0.8 * Form(At);
	}

	return At.Y;
}

END_DEFINE_SPEC(FPersonMeasuresSpec)

void FPersonMeasuresSpec::Define()
{
	using namespace Perihelion;

	// Cut to the hollow under the bust, a top crumpled there into two dark wells.
	It(TEXT("cuts a woman's top straight from the bust to the belly, not into the hollow between them"), [this]() {
		const TOptional<BodyForm::FJoints> Skeleton = Joints();

		if (!Skeleton)
		{
			return;
		}

		for (const FPersonDesign& Design : CrowdDesigns())
		{
			if (Design.Shape.Feminine < 0.5)
			{
				continue;
			}

			const FPersonMeasures Person(Design, *Skeleton);

			/**
			 * The top, as it is cut.
			 */
			const FormMesher::FForm Top = [&Person](const FVector& Point) {
				return Person.ClothedDistance(Point);
			};
			const double Bust = Skeleton->Shoulder.Z - 17.0;
			const double Belly = Skeleton->Shoulder.Z - 40.0;
			double Deepest = 0.0;

			for (int32 Tenth = 1; Tenth < 10; ++Tenth)
			{
				const double Share = Tenth / 10.0;
				const double Straight = FMath::Lerp(Front(Top, 7.5, Bust), Front(Top, 7.5, Belly), Share);
				Deepest = FMath::Max(Deepest, Straight - Front(Top, 7.5, FMath::Lerp(Bust, Belly, Share)));
			}

			TestTrue(FString::Printf(TEXT("%s's top runs %.2f cm behind the straight line at most, under 0.4"), Design.Name, Deepest), Deepest < 0.4);
		}
	});

	// Drawn back under a collar, the skin read as shut in by itself and showed as a dark ring round the neck.
	It(TEXT("gives the skin drawn back under a top the light of the skin it was drawn from"), [this]() {
		const TOptional<BodyForm::FJoints> Skeleton = Joints();

		if (!Skeleton)
		{
			return;
		}

		const FPersonDesign& Design = CrowdDesigns()[0];
		const FPersonMeasures Person(Design, *Skeleton);
		/**
		 * The skin, as the body has it bare.
		 */
		const FormMesher::FForm Skin = [&Person](const FVector& Point) {
			return Person.SkinDistance(Point);
		};

		for (const double Below : {4.0, 8.0, 12.0})
		{
			const double Height = Skeleton->Shoulder.Z - Below;
			const FVector On(3.0, Front(Skin, 3.0, Height), Height);
			const FVector Out = FormMesher::Facing(Skin, On);
			const double Bare = Person.Openness(On, Out);
			const double Drawn = Person.Openness(On - Out, Out);
			TestTrue(FString::Printf(TEXT("%.0f cm under the shoulder the skin is %.2f open, and %.2f drawn back: within 0.1"), Below, Bare, Drawn), FMath::Abs(Bare - Drawn) < 0.1);
		}
	});
}

#endif
