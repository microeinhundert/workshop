#include "Performer/PerformerPart.h"

#include "Animation/AnimSequence.h"
#include "Engine/SkeletalMesh.h"
#include "Logging/StructuredLog.h"

#include "Crowd/CrowdLayout.h"
#include "Crowd/PosedMeshComponent.h"
#include "Performer/PerformerMotion.h"
#include "PerihelionCrowd.h"
#include "PerihelionPerformer.h"
#include "ShowFrame.h"

/**
 * What the performer's part says of itself: that the booth stays empty where the Generator has not written them.
 */
DEFINE_LOG_CATEGORY_STATIC(LogPerihelionPerformer, Log, All);

namespace
{
	using namespace Perihelion;

	/**
	 * What the performer wears, in the crowd material's look values: a measured light skin, dark brown hair, a black
	 * tee to the elbows and black trousers.
	 */
	TStaticArray<float, PerihelionCrowdLookCount> PerformerLook()
	{
		const FLinearColor Skin = CrowdLayout::Albedo::LightSkin;
		const FLinearColor Hair(0.035f, 0.022f, 0.014f);
		const FLinearColor Black(0.022f, 0.022f, 0.024f);
		TStaticArray<float, PerihelionCrowdLookCount> Look;

		for (const TPair<EPerihelionCrowdLook, FLinearColor> Colour : {TPair<EPerihelionCrowdLook, FLinearColor>(EPerihelionCrowdLook::SkinRed, Skin), TPair<EPerihelionCrowdLook, FLinearColor>(EPerihelionCrowdLook::HairRed, Hair),
				 TPair<EPerihelionCrowdLook, FLinearColor>(EPerihelionCrowdLook::TopRed, Black), TPair<EPerihelionCrowdLook, FLinearColor>(EPerihelionCrowdLook::BottomRed, Black)})
		{
			const int32 First = static_cast<int32>(Colour.Key);
			Look[First] = Colour.Value.R;
			Look[First + 1] = Colour.Value.G;
			Look[First + 2] = Colour.Value.B;
		}

		Look[static_cast<int32>(EPerihelionCrowdLook::SleeveLength)] = 0.5f;
		Look[static_cast<int32>(EPerihelionCrowdLook::LegLength)] = 1.0f;
		Look[static_cast<int32>(EPerihelionCrowdLook::ScreenLevel)] = 0.0f;

		return Look;
	}
}

void UPerihelionPerformerPart::Build()
{
}

void UPerihelionPerformerPart::BeginPlay()
{
	Super::BeginPlay();

	Performer = LoadObject<UPerihelionPerformer>(nullptr, *FString::Printf(TEXT("%s.%s"), *CrowdAssets::Path(PerformerAssets::Performer), PerformerAssets::Performer), nullptr, LOAD_NoWarn | LOAD_Quiet);

	if (!Performer || !Performer->Mesh || Performer->Moves.Num() != PerihelionPerformerMoveCount)
	{
		UE_LOGFMT(LogPerihelionPerformer, Warning, "The performer {Performer} has not been generated: the booth stays empty.", CrowdAssets::Path(PerformerAssets::Performer));

		return;
	}

	TArray<FPoseClip> Clips;

	for (const FPerihelionPerformerClip& Move : Performer->Moves)
	{
		Clips.Add({.Sequence = Move.Clip, .LoopBeats = Move.LoopBeats});
	}

	Body = &NewPiece<UPerihelionPosedMeshComponent>(TEXT("Performer"), *this);
	Body->SetMobility(EComponentMobility::Movable);
	Body->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	Body->SetCastShadow(true);
	// The lights end on the performer as on anything solid.
	Body->bVisibleInRayTracing = true;
	Body->SetSkinnedAssetAndUpdate(Performer->Mesh);
	Body->SetWorldTransform(PerformerLayout::Root());

	const TStaticArray<float, PerihelionCrowdLookCount> Look = PerformerLook();

	for (int32 Index = 0; Index < PerihelionCrowdLookCount; ++Index)
	{
		Body->SetCustomPrimitiveDataFloat(Index, Look[Index]);
	}

	Pose = MakeUnique<FLayeredPose>(MoveTemp(Clips), nullptr, Performer->ArmsMask, *Performer->Mesh);
}

void UPerihelionPerformerPart::ShowFrame(const Perihelion::FShowFrame& Frame)
{
	if (!Pose)
	{
		return;
	}

	const TStaticArray<FPoseLayer, PerformerMotion::LayerCount> Layers = PerformerMotion::PoseAt(Frame.Show.Clock.Seconds, Frame.Crowd);
	Pose->Evaluate(MakeArrayView(Layers.GetData(), Layers.Num()), false, Body->BoneSpaceTransforms);
	Body->ShowPose();
}
