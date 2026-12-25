#include "Misc/AutomationTest.h"

#include "Crowd/CrowdCast.h"
#include "Crowd/PoseBuilder.h"
#include "Crowd/StandInRig.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * How the hands of the crowd hold their fingers: straight, loose or closed to a fist, and never as a claw, whose
 * knuckles lie flat while the joints beyond them bend.
 */
BEGIN_DEFINE_SPEC(FStandInRigSpec, "Perihelion.StandInRig", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

/**
 * How far each joint of a finger is bent, degrees: at the knuckle against the back of the hand, at the others against
 * the bone before.
 */
struct FBends
{
	/**
	 * From the knuckle on.
	 */
	double Joints[3] = {0.0, 0.0, 0.0};

	/**
	 * How far the finger leaves the way of the middle of the hand, toward the index finger's side.
	 */
	double Aside = 0.0;
};

/**
 * The bends of one finger of a posed hand, 1 the index and 4 the little finger.
 */
static FBends BendsOf(const Perihelion::FPoseBuilder& Pose, const Perihelion::FStandInRig& Rig, const int32 Side, const int32 Finger)
{
	const FVector Along = (Pose.Where(Rig.Knuckle[Side]) - Pose.Where(Rig.Hand[Side])).GetSafeNormal();
	const FVector Across = (Pose.Where(Rig.IndexFinger[Side]) - Pose.Where(Rig.LittleFinger[Side])).GetSafeNormal();
	FVector Before = FVector::VectorPlaneProject(Along, Across).GetSafeNormal();
	FBends Bends;
	const FVector First = Pose.Component[Rig.Fingers[Side][Finger][0]].TransformVectorNoScale(Pose.Bones.GetRefBonePose()[Rig.Fingers[Side][Finger][1]].GetTranslation()).GetSafeNormal();
	Bends.Aside = FMath::RadiansToDegrees(FMath::Asin(FVector::DotProduct(First, FVector::VectorPlaneProject(Across, Along).GetSafeNormal())));

	for (int32 Joint = 0; Joint < 3; ++Joint)
	{
		// A finger's bones lie along one axis of their own, which points from each to the next.
		const FVector OfItsOwn = Pose.Bones.GetRefBonePose()[Rig.Fingers[Side][Finger][FMath::Min(Joint + 1, 2)]].GetTranslation();
		const FVector Way = FVector::VectorPlaneProject(Pose.Component[Rig.Fingers[Side][Finger][Joint]].TransformVectorNoScale(OfItsOwn), Across).GetSafeNormal();
		Bends.Joints[Joint] = FMath::RadiansToDegrees(FMath::Acos(FMath::Clamp(FVector::DotProduct(Before, Way), -1.0, 1.0)));
		Before = Way;
	}

	return Bends;
}

/**
 * Poses the cast's hands with a grip and hands on the bends of every finger, 1 the index and 4 the little finger, a
 * failure being the test's error.
 */
void ForEachFinger(const Perihelion::FGrip& Grip, const TFunctionRef<void(const FString& Name, int32 Finger, const FBends& Bends)>& Then)
{
	using namespace Perihelion;

	const TValueOrError<FReferenceSkeleton, FString> Bones = CrowdCast::Bones();

	if (Bones.HasError())
	{
		AddError(Bones.GetError());

		return;
	}

	const TValueOrError<FStandInRig, FString> Rig = FindStandInRig(Bones.GetValue(), TEXT("the cast"));

	if (Rig.HasError())
	{
		AddError(Rig.GetError());

		return;
	}

	FPoseBuilder Pose(Bones.GetValue());

	for (int32 Side = 0; Side < 2; ++Side)
	{
		HoldFingers(Pose, Rig.GetValue(), Side, Grip);

		for (int32 Finger = 1; Finger < 5; ++Finger)
		{
			const FBends Bends = BendsOf(Pose, Rig.GetValue(), Side, Finger);
			Then(FString::Printf(TEXT("%s finger %d (%.0f, %.0f, %.0f degrees, %.1f aside)"), Side == 0 ? TEXT("Left") : TEXT("Right"), Finger, Bends.Joints[0], Bends.Joints[1], Bends.Joints[2], Bends.Aside), Finger, Bends);
		}
	}
}

END_DEFINE_SPEC(FStandInRigSpec)

void FStandInRigSpec::Define()
{
	using namespace Perihelion;

	Describe(TEXT("A hand"), [this]() {
		It(TEXT("holds its fingers straight out where its grip closes nothing"), [this]() {
			ForEachFinger({}, [this](const FString& Name, const int32, const FBends& Bends) {
				for (const double Bend : Bends.Joints)
				{
					TestTrue(Name, Bend < 3.0);
				}
			});
		});

		It(TEXT("bends the knuckle about as far as the joint beyond it, and the last one less, however far it closes"), [this]() {
			for (const double Curl : {12.0, 30.0, 60.0, 90.0})
			{
				ForEachFinger({.Curl = Curl}, [this](const FString& Name, const int32, const FBends& Bends) {
					TestTrue(Name, Bends.Joints[0] > 0.7 * Bends.Joints[1] && Bends.Joints[2] < 0.8 * Bends.Joints[1]);
				});
			}
		});

		It(TEXT("lays its fingertips against the palm in a fist"), [this]() {
			ForEachFinger({.Curl = 88.0}, [this](const FString& Name, const int32, const FBends& Bends) {
				// A fingertip that has come round by two thirds of a turn points back into the palm.
				const double Round = Bends.Joints[0] + Bends.Joints[1] + Bends.Joints[2];
				TestTrue(Name, Round > 215.0 && Round < 265.0);
			});
		});

		It(TEXT("spreads its fingers as far as its grip says, and lays them side by side where it says nothing"), [this]() {
			for (const double Spread : {0.0, 3.0, 8.0})
			{
				ForEachFinger({.Spread = Spread}, [this, Spread](const FString& Name, const int32 Finger, const FBends& Bends) {
					TestNearlyEqual(Name, Bends.Aside, Spread * (2.5 - Finger), 1.0);
				});
			}
		});

		It(TEXT("keeps the fingers of a fist together"), [this]() {
			ForEachFinger({.Curl = 88.0}, [this](const FString& Name, const int32, const FBends& Bends) {
				TestTrue(Name, FMath::Abs(Bends.Aside) < 1.0);
			});
		});
	});
}

#endif
