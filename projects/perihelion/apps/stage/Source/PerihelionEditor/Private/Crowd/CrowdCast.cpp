#include "Crowd/CrowdCast.h"

#include "Engine/SkeletalMesh.h"
#include "HAL/PlatformTime.h"
#include "Logging/StructuredLog.h"
#include "Misc/PackageName.h"
#include "Misc/Paths.h"

#include "Crowd/People/PersonDesign.h"
#include "Crowd/People/PersonMesher.h"
#include "Crowd/People/PersonSkeleton.h"
#include "PerihelionGenerateLog.h"

namespace Perihelion::CrowdCast
{
	namespace
	{
		/**
		 * The mount point the mannequin's package names: that of the engine's AnimGenOffline plugin, which the project
		 * does not enable, so its content is mounted here by path for the run.
		 */
		constexpr const TCHAR* MannequinRoot = TEXT("/AnimGenOffline/");

		/**
		 * Where the engine keeps that content, under its own folder.
		 */
		constexpr const TCHAR* MannequinFolder = TEXT("Plugins/Experimental/Animation/AnimGenOffline/Content/");

		/**
		 * The mannequin, whose skeleton the cast stands on and whose skin says how flesh follows it.
		 */
		constexpr const TCHAR* MannequinMesh = TEXT("/AnimGenOffline/Characters/UE5_Mannequins/Meshes/SKM_Manny.SKM_Manny");

		/**
		 * Builds one design on the cast's skeleton.
		 */
		TValueOrError<FBody, FString> Body(const FPersonDesign& Design, const FReferenceSkeleton& Bones, USkeletalMesh& Skinned)
		{
			const double Start = FPlatformTime::Seconds();
			TValueOrError<PersonMesher::FPerson, FString> Person = PersonMesher::Build(Design, Bones, Skinned);

			if (Person.HasError())
			{
				return MakeError(Person.StealError());
			}

			UE_LOGFMT(LogPerihelionGenerate, Display, "Crowd: {Person} has {Near} triangles near the lens and {Crowd} in the crowd, built in {Seconds} s.", Design.Name, Person.GetValue().Near.TriangleCount(), Person.GetValue().Crowd.TriangleCount(),
				FMath::RoundToDouble((FPlatformTime::Seconds() - Start) * 10.0) / 10.0);

			TValueOrError<BodyForm::FJoints, FString> Joints = PersonMesher::JointsOf(Bones);

			if (Joints.HasError())
			{
				return MakeError(Joints.StealError());
			}

			// To the crown, without the hair or a hat.
			const double Crown = BodyForm::HeadOrigin(Joints.GetValue()).Z + HeadForm::CrownHeight;

			return MakeValue(FBody{.Name = Design.Name, .Meshes = MakeShared<PersonMesher::FPerson>(Person.StealValue()), .HeightMetres = Crown / 100.0, .TypicalHeightMetres = Design.TypicalHeight});
		}
	}

	TValueOrError<USkeletalMesh*, FString> Mannequin()
	{
		const FString Folder = FPaths::Combine(FPaths::EngineDir(), MannequinFolder);

		if (!FPaths::DirectoryExists(Folder))
		{
			return MakeError(FString::Printf(TEXT("The engine has no mannequin at %s, on whose skeleton the cast stands."), *Folder));
		}

		if (!FPackageName::MountPointExists(MannequinRoot))
		{
			FPackageName::RegisterMountPoint(MannequinRoot, Folder);
		}

		USkeletalMesh* const Mesh = LoadObject<USkeletalMesh>(nullptr, MannequinMesh, nullptr, LOAD_NoWarn | LOAD_Quiet);

		if (!Mesh)
		{
			return MakeError(FString::Printf(TEXT("The mannequin %s does not load."), MannequinMesh));
		}

		return MakeValue(Mesh);
	}

	TValueOrError<FReferenceSkeleton, FString> Bones()
	{
		TValueOrError<USkeletalMesh*, FString> Skinned = Mannequin();

		if (Skinned.HasError())
		{
			return MakeError(Skinned.StealError());
		}

		return MakeValue(PersonSkeleton::WithFace(Skinned.GetValue()->GetRefSkeleton()));
	}

	TValueOrError<FCast, FString> Cast()
	{
		TValueOrError<USkeletalMesh*, FString> Skinned = Mannequin();

		if (Skinned.HasError())
		{
			return MakeError(Skinned.StealError());
		}

		FCast Built{.Bones = PersonSkeleton::WithFace(Skinned.GetValue()->GetRefSkeleton())};

		for (const FPersonDesign& Design : CrowdDesigns())
		{
			TValueOrError<FBody, FString> Made = Body(Design, Built.Bones, *Skinned.GetValue());

			if (Made.HasError())
			{
				return MakeError(Made.StealError());
			}

			Built.Bodies.Add(Made.StealValue());
		}

		TValueOrError<FBody, FString> Performer = Body(PerformerDesign(), Built.Bones, *Skinned.GetValue());

		if (Performer.HasError())
		{
			return MakeError(Performer.StealError());
		}

		Built.Performer = Performer.StealValue();

		return MakeValue(MoveTemp(Built));
	}
}
