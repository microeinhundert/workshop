#include "Crowd/CrowdPart.h"

#include "Algo/Count.h"
#include "Animation/AnimSequence.h"
#include "Animation/AnimSequenceTransformProviderBuilder.h"
#include "Animation/AnimSequenceTransformProviderData.h"
#include "CineCameraActor.h"
#include "CineCameraComponent.h"
#include "Components/InstancedSkinnedMeshComponent.h"
#include "Crowd/PosedMeshComponent.h"
#include "Engine/SkeletalMesh.h"
#include "EngineUtils.h"
#include "HAL/IConsoleManager.h"
#include "Logging/StructuredLog.h"
#include "UObject/UObjectIterator.h"

#include "Crowd/CrowdStanding.h"
#include "PerihelionCrowd.h"
#include "Score/PlaybackSource.h"
#include "ShowFrame.h"
#include "StageSpace.h"

namespace
{
	using namespace Perihelion;

	/**
	 * What the crowd says of itself: who stands, who is drawn in
	 * full near the lens, and what the Generator has not written.
	 */
	DEFINE_LOG_CATEGORY_STATIC(LogPerihelionCrowd, Log, All);

	/**
	 * The draw a person's body and phone put them in: by body, then empty-handed and with a phone.
	 */
	int32 DrawOf(const CrowdLayout::FPerson& Person)
	{
		return Person.Body * 2 + (Person.bHoldsPhone ? 1 : 0);
	}

	/**
	 * A point or direction of Unreal's world in the stage plan's frame, `StageSpace::Direction` undone: the crowd
	 * stands in the world as the plan lays it, as the stage's every part does.
	 */
	FVector PlanDirection(const FVector& Unreal)
	{
		return FVector(Unreal.Y, Unreal.Z, -Unreal.X);
	}

	void ApplySwitches(IConsoleVariable* /*Changed*/);

	/**
	 * Whether the crowd is drawn: off, a run measures the floor without it, and so what it costs.
	 */
	int32 bIsCrowdShown = 1;

	/**
	 * Whether ray tracing sees the crowd: on, a run measures what that would cost.
	 */
	int32 bIsCrowdRayTraced = 0;

	/**
	 * Whether the people near the lens are drawn in full: off, a run measures them as instances.
	 */
	int32 bAreClosePeopleDrawnInFull = 1;

	/**
	 * The switch of `bIsCrowdShown`.
	 */
	FAutoConsoleVariableRef CrowdShownVariable(TEXT("Perihelion.Crowd.Show"), bIsCrowdShown, TEXT("1 draws the crowd, 0 hides it."), FConsoleVariableDelegate::CreateStatic(&ApplySwitches));

	/**
	 * The switch of `bIsCrowdRayTraced`.
	 */
	FAutoConsoleVariableRef CrowdRayTracedVariable(
		TEXT("Perihelion.Crowd.RayTracing"), bIsCrowdRayTraced, TEXT("1 puts the crowd into ray tracing (and so Lumen's and MegaLights' rays), 0 keeps it out."), FConsoleVariableDelegate::CreateStatic(&ApplySwitches));

	/**
	 * The switch of `bAreClosePeopleDrawnInFull`.
	 */
	FAutoConsoleVariableRef CrowdCloseVariable(
		TEXT("Perihelion.Crowd.Close"), bAreClosePeopleDrawnInFull, TEXT("1 draws the people near the lens as skeletal meshes posed on the CPU, 0 leaves them instances."), FConsoleVariableDelegate::CreateStatic(&ApplySwitches));

	/**
	 * Applies the crowd's switches (shown, in ray tracing, drawn in full near the lens) to every crowd in play.
	 */
	void ApplySwitches(IConsoleVariable* /*Variable*/)
	{
		for (TObjectIterator<UPerihelionCrowdPart> Part; Part; ++Part)
		{
			if (Part->GetWorld() && Part->GetWorld()->IsGameWorld())
			{
				Part->ApplySwitches();
			}
		}
	}
}

void UPerihelionCrowdPart::Build()
{
}

void UPerihelionCrowdPart::BeginPlay()
{
	Super::BeginPlay();

	if (Lay())
	{
		UE_LOGFMT(LogPerihelionCrowd, Display, "The crowd stands: {People} people on {Components} instanced meshes, {Tracks} tracks.", People.Num(), Components.Num(), CrowdMotion::TrackCount);
	}
}

void UPerihelionCrowdPart::EndPlay(const EEndPlayReason::Type Reason)
{
	if (const ACineCameraActor* const Camera = Lens.Get())
	{
		Camera->GetRootComponent()->TransformUpdated.RemoveAll(this);
	}

	Super::EndPlay(Reason);
}

bool UPerihelionCrowdPart::Lay()
{
	if (!LoadCrowd())
	{
		return false;
	}

	for (const FPerihelionCrowdBody& Body : Crowd->Bodies)
	{
		Draws.Add(DrawBody(Body.Mesh, Body.Animation, false));
		Draws.Add(DrawBody(Body.PhoneMesh, Body.PhoneAnimation, true));
	}

	const FStandingCrowd Floor = FStandingCrowd::Of(*Crowd);
	People = Floor.People;
	StandPeople(Floor.Tracks);
	PoolCloseMeshes();

	return !Components.IsEmpty();
}

bool UPerihelionCrowdPart::LoadCrowd()
{
	Crowd = LoadObject<UPerihelionCrowd>(nullptr, *FString::Printf(TEXT("%s.%s"), *CrowdAssets::Path(CrowdAssets::Crowd), CrowdAssets::Crowd), nullptr, LOAD_NoWarn | LOAD_Quiet);

	if (!Crowd || Crowd->Bodies.IsEmpty() || Crowd->Motions.Num() != PerihelionCrowdMotionCount)
	{
		UE_LOGFMT(LogPerihelionCrowd, Warning, "The crowd {Crowd} has not been generated: the floor stays empty.", CrowdAssets::Path(CrowdAssets::Crowd));

		return false;
	}

	for (int32 Motion = 0; Motion < PerihelionCrowdMotionCount; ++Motion)
	{
		const FPerihelionCrowdMotionClip& Clip = Crowd->Clip(static_cast<EPerihelionCrowdMotion>(Motion));
		ClipBeats[Motion] = Clip.LoopBeats;
		ClipSeconds[Motion] = Clip.Clip ? Clip.Clip->GetPlayLength() : 1.0;
	}

	return true;
}

UPerihelionCrowdPart::FBodyDraw UPerihelionCrowdPart::DrawBody(USkeletalMesh* const Mesh, UAnimSequenceTransformProviderData* const Data, const bool bHoldsPhone)
{
	if (!Mesh || !Data)
	{
		return {};
	}

	UInstancedSkinnedMeshComponent& Component = NewPiece<UInstancedSkinnedMeshComponent>(*FString::Printf(TEXT("Crowd%s"), *Mesh->GetName()), *this);
	Component.SetMobility(EComponentMobility::Movable);
	Component.SetCollisionEnabled(ECollisionEnabled::NoCollision);
	Component.SetCastShadow(true);
	Component.bVisibleInRayTracing = bIsCrowdRayTraced != 0;
	Component.SetVisibility(bIsCrowdShown != 0);
	Component.bAffectDistanceFieldLighting = false;
	Component.SetNumCustomDataFloats(PerihelionCrowdLookCount);
	Component.SetSkinnedAssetAndUpdate(Mesh);

	TArray<FText> Errors;
	UAnimSequenceTransformProviderDataInstance* const Animation = UAnimSequenceTransformProviderBuilder::MakeBuilderFromProvider(Data)->Build(&Component, Errors);

	for (const FText& Error : Errors)
	{
		UE_LOGFMT(LogPerihelionCrowd, Error, "The crowd's animation {Animation} does not build: {Error}", Data->GetPathName(), Error.ToString());
	}

	if (!Animation)
	{
		return {};
	}

	// Every layer over the body starts showing nothing, as the part's record of what it showed says.
	for (int32 Track = 0; Track < CrowdMotion::KindTrackCount(bHoldsPhone); ++Track)
	{
		const int32 Allocated = Animation->AllocateTrack();
		check(Allocated == Track);

		for (int32 Layer = static_cast<int32>(CrowdAssets::ELayer::Body) + 1; Layer < CrowdAssets::LayerCount; ++Layer)
		{
			Animation->SetLayerWeight(Track, Layer, 0.0f);
		}
	}

	Component.SetTransformProvider(Animation);
	Components.Add(&Component);
	Animations.Add(Animation);
	// The cast stands on one skeleton, so one finds the bones for all.
	Life = Life ? MoveTemp(Life) : MakeUnique<PersonLife::FLaidOver>(Mesh->GetRefSkeleton());

	return {.Component = &Component, .Animation = Animation, .Pose = MakeUnique<FCrowdPose>(*Crowd, *Mesh)};
}

void UPerihelionCrowdPart::StandPeople(const TConstArrayView<int32> Tracks)
{
	PhonesByTrack.SetNum(CrowdMotion::TrackCount);
	PersonDraws.SetNum(People.Num());
	TArray<TArray<FTransform>> Transforms;
	TArray<TArray<int32>> KindTracks;
	TArray<TArray<int32>> Owners;
	Transforms.SetNum(Draws.Num());
	KindTracks.SetNum(Draws.Num());
	Owners.SetNum(Draws.Num());

	for (int32 Index = 0; Index < People.Num(); ++Index)
	{
		const int32 Draw = DrawOf(People[Index]);
		const int32 Track = Tracks[Index];
		Transforms[Draw].Add(PersonTransform(Index));
		KindTracks[Draw].Add(CrowdMotion::KindIndexOf(Track));
		Owners[Draw].Add(Index);
		PersonDraws[Index].Draw = Draw;
		PersonDraws[Index].Track = Track;

		if (People[Index].bHoldsPhone)
		{
			PhonesByTrack[Track].Add(Index);
		}
	}

	for (int32 Draw = 0; Draw < Draws.Num(); ++Draw)
	{
		if (!Draws[Draw].Component)
		{
			continue;
		}

		const TArray<FPrimitiveInstanceId> Ids = Draws[Draw].Component->AddInstances(Transforms[Draw], KindTracks[Draw], true, true);

		for (int32 Instance = 0; Instance < Ids.Num(); ++Instance)
		{
			const int32 Person = Owners[Draw][Instance];
			PersonDraws[Person].Instance = Ids[Instance];
			Draws[Draw].Component->SetCustomData(Ids[Instance], People[Person].Look);
		}
	}
}

void UPerihelionCrowdPart::PoolCloseMeshes()
{
	for (int32 Slot = 0; Slot < CrowdLens::MaximumPeople; ++Slot)
	{
		UPerihelionPosedMeshComponent& Close = NewPiece<UPerihelionPosedMeshComponent>(*FString::Printf(TEXT("ClosePerson%02d"), Slot), *this);
		Close.SetMobility(EComponentMobility::Movable);
		Close.SetCollisionEnabled(ECollisionEnabled::NoCollision);
		Close.SetCastShadow(true);
		Close.bVisibleInRayTracing = bIsCrowdRayTraced != 0;
		Close.bAffectDistanceFieldLighting = false;
		Close.SetVisibility(false);
		ClosePeople.Add(&Close);
		Standing[Slot] = INDEX_NONE;
	}
}

void UPerihelionCrowdPart::ApplySwitches()
{
	for (UInstancedSkinnedMeshComponent* const Component : Components)
	{
		Component->SetVisibility(bIsCrowdShown != 0);
		Component->SetVisibleInRayTracing(bIsCrowdRayTraced != 0);
	}

	for (UPerihelionPosedMeshComponent* const Close : ClosePeople)
	{
		Close->SetVisibleInRayTracing(bIsCrowdRayTraced != 0);
	}

	Reselect();
}

FTransform UPerihelionCrowdPart::PersonTransform(const int32 Person) const
{
	return FStandingCrowd::Placement(People[Person], *Crowd);
}

void UPerihelionCrowdPart::ShowFrame(const Perihelion::FShowFrame& Frame)
{
	if (Components.IsEmpty())
	{
		return;
	}

	const double Seconds = Frame.Show.Clock.Seconds;
	const FMusic& Music = IPlaybackSource::Of(Frame.Show).Music();
	ShownSeconds = Seconds;

	for (int32 Track = 0; Track < CrowdMotion::TrackCount; ++Track)
	{
		Poses[Track] = CrowdMotion::PoseAt(CrowdMotion::Character(Track), Music, Seconds, Frame.Crowd);

		for (int32 Layer = 0; Layer < CrowdAssets::LayerCount; ++Layer)
		{
			PlayLayer(Track, Layer);
		}

		LightScreens(Track);
	}

	if (!bHasPoses)
	{
		bHasPoses = true;
		FindLens();
	}

	for (int32 Slot = 0; Slot < CrowdLens::MaximumPeople; ++Slot)
	{
		if (Standing[Slot] != INDEX_NONE)
		{
			Pose(Slot);
		}
	}
}

void UPerihelionCrowdPart::PlayLayer(const int32 Track, const int32 Layer)
{
	const CrowdMotion::FTrackCharacter& Character = CrowdMotion::Character(Track);
	const CrowdMotion::FLayerPose& Now = Poses[Track].Layers[Layer];
	const int32 Kind = CrowdMotion::KindIndexOf(Track);
	const int32 Motion = static_cast<int32>(Now.Motion);
	const int32 Sequence = CrowdAssets::SequenceOf(Now.Motion, Character.bIsMirrored);
	const float Position = static_cast<float>(CrowdMotion::ClipSeconds(Now.Beat, ClipBeats[Motion], ClipSeconds[Motion]));
	const float Weight = static_cast<float>(Now.Weight);
	const bool bIsBody = Layer == static_cast<int32>(CrowdAssets::ELayer::Body);
	FLayerShown& Last = Shown[Track].Layers[Layer];

	// The meshes of the track's kind: the bodies' empty-handed ones, or those with a phone.
	for (int32 Draw = Character.bHoldsPhone ? 1 : 0; Draw < Draws.Num(); Draw += 2)
	{
		UAnimSequenceTransformProviderDataInstance* const Animation = Draws[Draw].Animation;

		if (!Animation)
		{
			continue;
		}

		// A layer that shows nothing keeps its clip, so it costs no change of sequence;
		// the body layer always shows, at the weight every track starts with.
		if (bIsBody || Weight > 0.0f)
		{
			if (Sequence != Last.Sequence)
			{
				Animation->SetManualData(Kind, Layer, {.SequenceIndex = Sequence, .Position = Position});
			}
			else
			{
				Animation->SetManualPosition(Kind, Layer, Position);
			}
		}

		if (!bIsBody && Weight != Last.Weight)
		{
			Animation->SetLayerWeight(Kind, Layer, Weight);
		}
	}

	Last = {.Sequence = bIsBody || Weight > 0.0f ? Sequence : Last.Sequence, .Weight = Weight};
}

void UPerihelionCrowdPart::LightScreens(const int32 Track)
{
	const float ScreenLevel = static_cast<float>(Poses[Track].ScreenLevel);

	if (ScreenLevel == Shown[Track].ScreenLevel)
	{
		return;
	}

	for (const int32 Person : PhonesByTrack[Track])
	{
		const FPersonDraw& Drawn = PersonDraws[Person];

		// A phone of a person drawn in full is lit with their pose.
		if (Drawn.Instance.IsValid())
		{
			Draws[Drawn.Draw].Component->SetCustomDataValue(Drawn.Instance, static_cast<int32>(EPerihelionCrowdLook::ScreenLevel), ScreenLevel);
		}
	}

	Shown[Track].ScreenLevel = ScreenLevel;
}

void UPerihelionCrowdPart::FindLens()
{
	// The stage spawns its camera as play begins, before it shows its first frame.
	for (TActorIterator<ACineCameraActor> Camera(GetWorld()); Camera; ++Camera)
	{
		if (Camera->GetOwner() == GetOwner())
		{
			Lens = *Camera;
			Camera->GetRootComponent()->TransformUpdated.AddUObject(this, &UPerihelionCrowdPart::LensMoved);
			Reselect();

			return;
		}
	}
}

void UPerihelionCrowdPart::LensMoved(USceneComponent* /*Moved*/, EUpdateTransformFlags /*Flags*/, ETeleportType /*Teleport*/)
{
	Reselect();
}

void UPerihelionCrowdPart::Reselect()
{
	const ACineCameraActor* const Camera = Lens.Get();
	TStaticArray<int32, CrowdLens::MaximumPeople> Selected;
	int32 Count = 0;

	if (Camera && bHasPoses && bIsCrowdShown != 0 && bAreClosePeopleDrawnInFull != 0)
	{
		const FTransform View = Camera->GetActorTransform();
		const CrowdLens::FLens Seen{
			.Position = PlanDirection(View.GetLocation()) / StageSpace::CentimetresPerMetre, .Forward = PlanDirection(View.GetUnitAxis(EAxis::X)).GetSafeNormal(), .HalfFieldOfView = 0.5 * Camera->GetCineCameraComponent()->GetHorizontalFieldOfView()};
		Count = CrowdLens::Select(Seen, People, MakeArrayView(Selected.GetData(), Selected.Num()));
	}

	const TArrayView<const int32> Chosen(Selected.GetData(), Count);
	const int32 WasStanding = static_cast<int32>(Algo::CountIf(Standing, [](const int32 Person) {
		return Person != INDEX_NONE;
	}));
	UE_CLOGFMT(Count != WasStanding, LogPerihelionCrowd, Display, "{Count} people near the lens drawn in full.", Count);

	for (int32 Slot = 0; Slot < CrowdLens::MaximumPeople; ++Slot)
	{
		if (Standing[Slot] != INDEX_NONE && !Chosen.Contains(Standing[Slot]))
		{
			StepBack(Slot);
		}
	}

	for (const int32 Person : Chosen)
	{
		if (!MakeArrayView(Standing.GetData(), Standing.Num()).Contains(Person))
		{
			const int32 Free = MakeArrayView(Standing.GetData(), Standing.Num()).Find(INDEX_NONE);
			check(Free != INDEX_NONE);
			StepOut(Free, Person);
		}
	}
}

void UPerihelionCrowdPart::StepOut(const int32 Slot, const int32 Person)
{
	FPersonDraw& Drawn = PersonDraws[Person];
	const FBodyDraw& Draw = Draws[Drawn.Draw];
	UPerihelionPosedMeshComponent& Close = *ClosePeople[Slot];
	USkeletalMesh* const Mesh = People[Person].bHoldsPhone ? Crowd->Bodies[People[Person].Body].ActorPhoneMesh : Crowd->Bodies[People[Person].Body].ActorMesh;

	if (Close.GetSkinnedAsset() != Mesh)
	{
		Close.SetSkinnedAssetAndUpdate(Mesh);
	}

	Close.SetWorldTransform(PersonTransform(Person));

	for (int32 Look = 0; Look < PerihelionCrowdLookCount; ++Look)
	{
		Close.SetCustomPrimitiveDataFloat(Look, People[Person].Look[Look]);
	}

	UE_LOGFMT(LogPerihelionCrowd, Verbose, "Person {Person} steps out of the crowd's instances into slot {Slot}, frame {Frame}.", Person, Slot, GFrameCounter);
	Draw.Component->RemoveInstance(Drawn.Instance);
	Drawn.Instance = FPrimitiveInstanceId();
	Standing[Slot] = Person;
	Pose(Slot);
	// The person takes over from their instance where it stands: nothing of the pool's last person moves into them.
	Close.ClearMotionVector();
	Close.SetVisibility(true);
}

void UPerihelionCrowdPart::StepBack(const int32 Slot)
{
	const int32 Person = Standing[Slot];
	FPersonDraw& Drawn = PersonDraws[Person];
	const FBodyDraw& Draw = Draws[Drawn.Draw];
	const int32 Track = PersonDraws[Person].Track;
	TStaticArray<float, CrowdLayout::LookCount> Look = People[Person].Look;
	Look[static_cast<int32>(EPerihelionCrowdLook::ScreenLevel)] = FMath::Max(Shown[Track].ScreenLevel, 0.0f);

	UE_LOGFMT(LogPerihelionCrowd, Verbose, "Person {Person} steps back into the crowd's instances from slot {Slot}, frame {Frame}.", Person, Slot, GFrameCounter);
	Drawn.Instance = Draw.Component->AddInstance(PersonTransform(Person), CrowdMotion::KindIndexOf(Track), true);
	Draw.Component->SetCustomData(Drawn.Instance, Look);
	ClosePeople[Slot]->SetVisibility(false);
	Standing[Slot] = INDEX_NONE;
}

void UPerihelionCrowdPart::Pose(const int32 Slot)
{
	const int32 Person = Standing[Slot];
	const int32 Track = PersonDraws[Person].Track;
	UPerihelionPosedMeshComponent& Close = *ClosePeople[Slot];
	Draws[PersonDraws[Person].Draw].Pose->Evaluate(Poses[Track], CrowdMotion::Character(Track).bIsMirrored, Close.BoneSpaceTransforms);
	const CrowdLayout::FPerson& Of = People[Person];
	const double StageYaw = FMath::FindDeltaAngleDegrees(Of.Facing, CrowdLayout::FacingStage(Of.Position.X, Of.Position.Z));
	Life->Apply(PersonLife::At(Person, ShownSeconds, StageYaw, CrowdMotion::Excitement(Poses[Track])), Close.BoneSpaceTransforms);
	Close.ShowPose();

	const int32 Screen = static_cast<int32>(EPerihelionCrowdLook::ScreenLevel);
	const float ScreenLevel = static_cast<float>(Poses[Track].ScreenLevel);

	if (Close.GetCustomPrimitiveData().Data[Screen] != ScreenLevel)
	{
		Close.SetCustomPrimitiveDataFloat(Screen, ScreenLevel);
	}
}
