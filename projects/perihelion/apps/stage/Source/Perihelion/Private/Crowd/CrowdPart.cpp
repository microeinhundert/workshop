#include "Crowd/CrowdPart.h"

#include "Animation/AnimSequenceTransformProviderBuilder.h"
#include "Animation/AnimSequenceTransformProviderData.h"
#include "Components/InstancedSkinnedMeshComponent.h"
#include "Engine/SkeletalMesh.h"
#include "HAL/IConsoleManager.h"
#include "Logging/StructuredLog.h"
#include "UObject/UObjectIterator.h"

#include "PerihelionCrowd.h"
#include "Score.h"
#include "ShowFrame.h"
#include "StageSpace.h"

DEFINE_LOG_CATEGORY_STATIC(LogPerihelionCrowd, Log, All);

namespace
{
	using namespace Perihelion;

	/** The seed the crowd is laid from. */
	constexpr int32 CrowdSeed = 2026;

	/** A beat of the score, seconds. */
	constexpr float BeatSeconds = 60.0f / static_cast<float>(Score::Tempo);

	/** The turn, degrees about Unreal's up axis, that faces a body of the cast (which looks along its mesh's +y) along the stage plan's -z, toward the stage. */
	constexpr double FacingStageYaw = -90.0;

	/** A person's transform in the world: on their feet, turned their way, scaled to their height and build from their body's. */
	FTransform PersonTransform(const CrowdLayout::FPerson& Person, const double BodyHeight)
	{
		const double Scale = Person.Height / BodyHeight;
		const FRotator Turn(0.0, FacingStageYaw - Person.Facing, 0.0);

		return FTransform(Turn, StageSpace::Position(Person.Position), FVector(Person.Build * Scale, (0.5 + 0.5 * Person.Build) * Scale, Scale));
	}

	/** Applies the crowd's switches (shown, in ray tracing) to every crowd in play. */
	void ApplySwitches(IConsoleVariable* /*Changed*/);

	/** Whether the crowd is drawn, and whether ray tracing sees it: switches to measure what the crowd costs against the floor without it, and against the crowd in ray tracing. */
	int32 bIsCrowdShown = 1;
	int32 bIsCrowdRayTraced = 0;
	FAutoConsoleVariableRef CrowdShownVariable(TEXT("Perihelion.Crowd.Show"), bIsCrowdShown, TEXT("1 draws the crowd, 0 hides it."), FConsoleVariableDelegate::CreateStatic(&ApplySwitches));
	FAutoConsoleVariableRef CrowdRayTracedVariable(
		TEXT("Perihelion.Crowd.RayTracing"), bIsCrowdRayTraced, TEXT("1 puts the crowd into ray tracing (and so Lumen's and MegaLights' rays), 0 keeps it out."), FConsoleVariableDelegate::CreateStatic(&ApplySwitches));

	void ApplySwitches(IConsoleVariable*)
	{
		for (TObjectIterator<UInstancedSkinnedMeshComponent> Component; Component; ++Component)
		{
			if (Component->GetAttachParent() && Component->GetAttachParent()->IsA<UPerihelionCrowdPart>())
			{
				Component->SetVisibility(bIsCrowdShown != 0);
				Component->SetVisibleInRayTracing(bIsCrowdRayTraced != 0);
			}
		}
	}

	/** Where in a clip a track is, seconds, for its place in the motion, beats. */
	float ClipPosition(const double Beats, const float LoopBeats, const float Seconds)
	{
		return static_cast<float>(FMath::Fmod(Beats, static_cast<double>(LoopBeats)) / LoopBeats) * Seconds;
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

bool UPerihelionCrowdPart::Lay()
{
	Crowd = LoadObject<UPerihelionCrowd>(nullptr, *FString::Printf(TEXT("%s.%s"), *CrowdAssets::Path(CrowdAssets::Crowd), CrowdAssets::Crowd), nullptr, LOAD_NoWarn | LOAD_Quiet);

	if (!Crowd || Crowd->Bodies.IsEmpty() || Crowd->Motions.Num() != PerihelionCrowdMotionCount)
	{
		UE_LOGFMT(LogPerihelionCrowd, Warning, "The crowd {Crowd} has not been generated: the floor stays empty.", CrowdAssets::Path(CrowdAssets::Crowd));

		return false;
	}

	TArray<double> Heights;

	for (const FPerihelionCrowdBody& Body : Crowd->Bodies)
	{
		Heights.Add(Body.HeightMetres);
	}

	People = CrowdLayout::Lay(CrowdSeed, Heights);

	for (int32 Motion = 0; Motion < PerihelionCrowdMotionCount; ++Motion)
	{
		ClipBeats[Motion] = Crowd->Motions[Motion].LoopBeats;
	}

	// One instanced mesh per body, empty-handed and with a phone, each with its own animation of the full pool of tracks, mirrored where the track is.
	for (const FPerihelionCrowdBody& Body : Crowd->Bodies)
	{
		for (const bool bHoldsPhone : {false, true})
		{
			USkeletalMesh* const Mesh = bHoldsPhone ? Body.PhoneMesh : Body.Mesh;
			UAnimSequenceTransformProviderData* const Data = bHoldsPhone ? Body.PhoneAnimation : Body.Animation;
			FBodyDraw& Draw = Draws.AddDefaulted_GetRef();

			if (!Mesh || !Data)
			{
				continue;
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
				continue;
			}

			for (int32 Track = 0; Track < CrowdMotion::TrackCount; ++Track)
			{
				const int32 Allocated = Animation->AllocateTrack();
				check(Allocated == Track);
				Animation->SetTrackMirrored(Track, CrowdMotion::Character(Track).bIsMirrored);
				Animation->SetLayerWeight(Track, CrowdAssets::ArmsLayer, 0.0f);
			}

			Component.SetTransformProvider(Animation);
			Draw = {.Component = &Component, .Animation = Animation};
			Components.Add(&Component);
			Animations.Add(Animation);
		}
	}

	for (int32 Motion = 0; Motion < PerihelionCrowdMotionCount; ++Motion)
	{
		ClipSeconds[Motion] = Animations.IsEmpty() ? 1.0f : Animations[0]->GetSequencePlayLength(Motion);
	}

	// Every person onto their body's mesh, on their track, wearing their look.
	PhonesByTrack.SetNum(CrowdMotion::TrackCount);
	TArray<TArray<FTransform>> Transforms;
	TArray<TArray<int32>> Tracks;
	TArray<TArray<int32>> Owners;
	Transforms.SetNum(Draws.Num());
	Tracks.SetNum(Draws.Num());
	Owners.SetNum(Draws.Num());

	for (int32 Index = 0; Index < People.Num(); ++Index)
	{
		const CrowdLayout::FPerson& Person = People[Index];
		const int32 DrawIndex = Person.Body * 2 + (Person.bHoldsPhone ? 1 : 0);
		Transforms[DrawIndex].Add(PersonTransform(Person, Crowd->Bodies[Person.Body].HeightMetres));
		Tracks[DrawIndex].Add(CrowdMotion::TrackOf(Person, Index));
		Owners[DrawIndex].Add(Index);
	}

	for (int32 DrawIndex = 0; DrawIndex < Draws.Num(); ++DrawIndex)
	{
		if (!Draws[DrawIndex].Component)
		{
			continue;
		}

		const TArray<FPrimitiveInstanceId> Ids = Draws[DrawIndex].Component->AddInstances(Transforms[DrawIndex], Tracks[DrawIndex], true, true);

		for (int32 Instance = 0; Instance < Ids.Num(); ++Instance)
		{
			const CrowdLayout::FPerson& Person = People[Owners[DrawIndex][Instance]];
			Draws[DrawIndex].Component->SetCustomData(Ids[Instance], Person.Look);

			if (Person.bHoldsPhone)
			{
				PhonesByTrack[Tracks[DrawIndex][Instance]].Emplace(DrawIndex, Ids[Instance]);
			}
		}
	}

	return !Components.IsEmpty();
}

void UPerihelionCrowdPart::ShowFrame(const Perihelion::FShowFrame& Frame)
{
	if (Components.IsEmpty())
	{
		return;
	}

	const double Seconds = Frame.Show.Clock.Seconds;

	for (int32 Track = 0; Track < CrowdMotion::TrackCount; ++Track)
	{
		const CrowdMotion::FTrackPose Pose = CrowdMotion::PoseAt(CrowdMotion::Character(Track), Seconds, Frame.Crowd);
		FTrackShown& Last = Shown[Track];
		const int32 Body = static_cast<int32>(Pose.Body);
		const int32 Arms = static_cast<int32>(Pose.Arms);
		const float BodyAt = ClipPosition(Pose.BodyBeat, ClipBeats[Body], ClipSeconds[Body]);
		const float ArmsAt = ClipPosition(Pose.ArmsBeat, ClipBeats[Arms], ClipSeconds[Arms]);
		const bool bBodyChanges = !Last.bIsShown || Last.Body != Pose.Body;
		const bool bArmsChange = !Last.bIsShown || Last.Arms != Pose.Arms;
		const float ArmsWeight = static_cast<float>(Pose.ArmsWeight);

		for (const FBodyDraw& Draw : Draws)
		{
			if (!Draw.Animation)
			{
				continue;
			}

			// A motion changes on a beat, blended by the animation over the half beat a person takes to change; between changes only the position moves.
			if (bBodyChanges)
			{
				Draw.Animation->SetManualData(Track, CrowdAssets::BodyLayer, {.SequenceIndex = Body, .Position = BodyAt, .BlendTime = Last.bIsShown ? CrowdMotion::ChangeBeats * BeatSeconds : 0.0f});
			}
			else
			{
				Draw.Animation->SetManualPosition(Track, CrowdAssets::BodyLayer, BodyAt);
			}

			if (bArmsChange)
			{
				Draw.Animation->SetManualData(Track, CrowdAssets::ArmsLayer, {.SequenceIndex = Arms, .Position = ArmsAt, .BlendTime = Last.bIsShown ? CrowdMotion::ChangeBeats * BeatSeconds : 0.0f});
			}
			else if (ArmsWeight > 0.0f)
			{
				Draw.Animation->SetManualPosition(Track, CrowdAssets::ArmsLayer, ArmsAt);
			}

			if (ArmsWeight != Last.ArmsWeight)
			{
				Draw.Animation->SetLayerWeight(Track, CrowdAssets::ArmsLayer, ArmsWeight);
			}
		}

		const float ScreenLevel = static_cast<float>(Pose.ScreenLevel);

		if (ScreenLevel != Last.ScreenLevel)
		{
			for (const TPair<int32, FPrimitiveInstanceId>& Phone : PhonesByTrack[Track])
			{
				Draws[Phone.Key].Component->SetCustomDataValue(Phone.Value, static_cast<int32>(EPerihelionCrowdLook::ScreenLevel), ScreenLevel);
			}
		}

		UE_CLOGFMT(bBodyChanges || bArmsChange, LogPerihelionCrowd, Verbose, "Track {Track} at {Seconds} s: body {Body} at {BodyAt} s, arms {Arms} at {ArmsAt} s weighing {Weight}, screens {Screen} on {Phones} phones.", Track, Seconds, Body, BodyAt, Arms,
			ArmsAt, ArmsWeight, ScreenLevel, PhonesByTrack[Track].Num());
		Last = {.Body = Pose.Body, .Arms = Pose.Arms, .ArmsWeight = ArmsWeight, .ScreenLevel = ScreenLevel, .bIsShown = true};
	}
}
