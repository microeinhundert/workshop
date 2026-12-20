#include "Animation/AnimData/IAnimationDataController.h"
#include "Animation/AnimSequence.h"
#include "Animation/Skeleton.h"
#include "Engine/SkeletalMesh.h"
#include "Misc/PackageName.h"
#include "Misc/Paths.h"

#include "Crowd/CrowdCast.h"
#include "Kernel/GeneratorContext.h"
#include "PerihelionCrowd.h"
#include "Score.h"

namespace Perihelion::CrowdCast
{
	namespace
	{
		/** Where the engine keeps the UE5 mannequins: the content of its AnimGenOffline plugin, which the project does not enable, mounted here by path for the run. */
		constexpr const TCHAR* MannequinRoot = TEXT("/AnimGenOffline/");
		constexpr const TCHAR* MannequinFolder = TEXT("Plugins/Experimental/Animation/AnimGenOffline/Content/");

		/** The stand-in bodies: the engine's mannequins, a man's and a woman's build. */
		constexpr const TCHAR* const MannequinMeshes[][2] = {
			{TEXT("Manny"), TEXT("/AnimGenOffline/Characters/UE5_Mannequins/Meshes/SKM_Manny.SKM_Manny")},
			{TEXT("Quinn"), TEXT("/AnimGenOffline/Characters/UE5_Mannequins/Meshes/SKM_Quinn.SKM_Quinn")},
		};

		/** The clips' frame rate: 15 frames to the score's beat. */
		constexpr int32 FramesPerSecond = 32;

		/** A beat of the score, seconds. */
		constexpr double BeatSeconds = 60.0 / Score::Tempo;

		/** The directions of the cast's component space, read from its reference pose: up, the way the body faces, and its left. */
		struct FBodyAxes
		{
			FVector Up = FVector::UpVector;
			FVector Forward = FVector::ForwardVector;
			FVector Left = FVector::RightVector;
		};

		/** The bones a motion moves, by their indices in the skeleton; left side first in every pair. */
		struct FRig
		{
			int32 Pelvis = INDEX_NONE;
			int32 Spine[3] = {INDEX_NONE, INDEX_NONE, INDEX_NONE};
			int32 Neck = INDEX_NONE;
			int32 Head = INDEX_NONE;
			int32 UpperArm[2] = {INDEX_NONE, INDEX_NONE};
			int32 LowerArm[2] = {INDEX_NONE, INDEX_NONE};
			int32 Hand[2] = {INDEX_NONE, INDEX_NONE};
			int32 Knuckle[2] = {INDEX_NONE, INDEX_NONE};
			int32 IndexFinger[2] = {INDEX_NONE, INDEX_NONE};
			int32 LittleFinger[2] = {INDEX_NONE, INDEX_NONE};
			int32 Thigh[2] = {INDEX_NONE, INDEX_NONE};
			int32 Calf[2] = {INDEX_NONE, INDEX_NONE};
			int32 Foot[2] = {INDEX_NONE, INDEX_NONE};
			int32 Ball[2] = {INDEX_NONE, INDEX_NONE};
		};

		/** Where a hand goes and how it is turned: its target in component space, the elbow's pull, the direction of the fingers and of the palm. */
		struct FHandAim
		{
			FVector Target = FVector::ZeroVector;
			FVector Pole = FVector::ZeroVector;
			FVector Fingers = FVector::ZeroVector;
			FVector Palm = FVector::ZeroVector;
		};

		/** A pose of the skeleton as it is built: local transforms, and component transforms kept in step. */
		class FPoseBuilder
		{
		public:
			FPoseBuilder(const FReferenceSkeleton& InBones) : Bones(InBones), Local(InBones.GetRefBonePose())
			{
				Component.SetNum(Local.Num());
				Refresh();
			}

			/** Recomputes every component transform from the local ones. */
			void Refresh()
			{
				for (int32 Bone = 0; Bone < Local.Num(); ++Bone)
				{
					const int32 Parent = Bones.GetParentIndex(Bone);
					Component[Bone] = Parent == INDEX_NONE ? Local[Bone] : Local[Bone] * Component[Parent];
				}
			}

			/** Turns a bone in component space by a rotation, its children with it. */
			void Turn(const int32 Bone, const FQuat& Delta)
			{
				SetComponentRotation(Bone, Delta * Component[Bone].GetRotation());
			}

			/** Sets a bone's rotation in component space, its children with it. */
			void SetComponentRotation(const int32 Bone, const FQuat& Rotation)
			{
				const int32 Parent = Bones.GetParentIndex(Bone);
				const FQuat ParentRotation = Parent == INDEX_NONE ? FQuat::Identity : Component[Parent].GetRotation();
				Local[Bone].SetRotation((ParentRotation.Inverse() * Rotation).GetNormalized());
				Refresh();
			}

			/** Moves a bone in component space, its children with it. */
			void Move(const int32 Bone, const FVector& Offset)
			{
				const int32 Parent = Bones.GetParentIndex(Bone);
				Local[Bone].AddToTranslation(Parent == INDEX_NONE ? Offset : Component[Parent].InverseTransformVectorNoScale(Offset));
				Refresh();
			}

			/**
			 * Bends a chain of three bones (a shoulder, an elbow, a wrist; a hip, a knee, an ankle) so its end reaches a target, the middle joint pulled toward a pole: the triangle the bones' lengths
			 * make, laid in the plane of the root, the target and the pole.
			 */
			void Reach(const int32 Root, const int32 Middle, const int32 End, const FVector& Target, const FVector& Pole)
			{
				const FVector Start = Component[Root].GetLocation();
				const double Upper = FVector::Distance(Start, Component[Middle].GetLocation());
				const double Lower = FVector::Distance(Component[Middle].GetLocation(), Component[End].GetLocation());
				const FVector Toward = Target - Start;
				const double Distance = FMath::Clamp(Toward.Size(), FMath::Abs(Upper - Lower) + 0.01, Upper + Lower - 0.01);
				const FVector Along = Toward.GetSafeNormal();
				const FVector Bend = ((Pole - Start) - Along * FVector::DotProduct(Pole - Start, Along)).GetSafeNormal();
				const double Cosine = FMath::Clamp((Upper * Upper + Distance * Distance - Lower * Lower) / (2.0 * Upper * Distance), -1.0, 1.0);
				const FVector Joint = Start + Along * Upper * Cosine + Bend * Upper * FMath::Sqrt(1.0 - Cosine * Cosine);
				const FVector Reached = Start + Along * Distance;

				Turn(Root, FQuat::FindBetweenNormals((Component[Middle].GetLocation() - Start).GetSafeNormal(), (Joint - Start).GetSafeNormal()));
				Turn(Middle, FQuat::FindBetweenNormals((Component[End].GetLocation() - Component[Middle].GetLocation()).GetSafeNormal(), (Reached - Joint).GetSafeNormal()));
			}

			const FReferenceSkeleton& Bones;
			TArray<FTransform> Local;
			TArray<FTransform> Component;
		};

		/** An orthonormal frame from a direction and a second one near its normal, as a rotation whose x is the first and z the second. */
		FQuat Frame(const FVector& Along, const FVector& Normal)
		{
			const FVector X = Along.GetSafeNormal();
			const FVector Y = FVector::CrossProduct(Normal, X).GetSafeNormal();
			const FVector Z = FVector::CrossProduct(X, Y);

			return FMatrix(X, Y, Z, FVector::ZeroVector).ToQuat();
		}

		/** A smooth bump of a phase in 0 to 1: 1 at 0, falling to 0 at the half, back to 1. */
		double OnBeat(const double Phase)
		{
			return 0.5 + 0.5 * FMath::Cos(UE_TWO_PI * Phase);
		}

		/** The clip of one motion, pose by pose. */
		class FRepertoireBaker
		{
		public:
			FRepertoireBaker(const FReferenceSkeleton& InBones, const FRig& InRig) : Bones(InBones), Rig(InRig), Rest(InBones)
			{
				const FVector FootToBall = Rest.Component[Rig.Ball[0]].GetLocation() - Rest.Component[Rig.Foot[0]].GetLocation();
				const FVector Across = Rest.Component[Rig.UpperArm[0]].GetLocation() - Rest.Component[Rig.UpperArm[1]].GetLocation();
				Axes.Forward = FVector(FootToBall.X, FootToBall.Y, 0.0).GetSafeNormal();
				Axes.Left = FVector(Across.X, Across.Y, 0.0).GetSafeNormal();
				ArmLength = FVector::Distance(Rest.Component[Rig.UpperArm[0]].GetLocation(), Rest.Component[Rig.LowerArm[0]].GetLocation()) + FVector::Distance(Rest.Component[Rig.LowerArm[0]].GetLocation(), Rest.Component[Rig.Hand[0]].GetLocation());

				for (int32 Side = 0; Side < 2; ++Side)
				{
					// The hand's own frame in the reference pose: the fingers from the wrist to the knuckles, the palm the side the fingers close toward (down, in the A pose).
					const FVector Wrist = Rest.Component[Rig.Hand[Side]].GetLocation();
					const FVector Fingers = (Rest.Component[Rig.Knuckle[Side]].GetLocation() - Wrist).GetSafeNormal();
					const FVector AcrossHand = (Rest.Component[Rig.IndexFinger[Side]].GetLocation() - Rest.Component[Rig.LittleFinger[Side]].GetLocation()).GetSafeNormal();
					FVector Palm = FVector::CrossProduct(Fingers, AcrossHand).GetSafeNormal();
					Palm = FVector::DotProduct(Palm, Axes.Up) > 0.0 ? -Palm : Palm;
					HandRest[Side] = Frame(Fingers, Palm).Inverse() * Rest.Component[Rig.Hand[Side]].GetRotation();
				}
			}

			/** The pose of a motion at a beat of its clip. */
			TArray<FTransform> PoseAt(const EPerihelionCrowdMotion Motion, const double Beat) const
			{
				FPoseBuilder Pose(Bones);
				const double Phase = FMath::Frac(Beat);

				switch (Motion)
				{
					case EPerihelionCrowdMotion::IdleSway:
						Sway(Pose, Beat);
						break;
					case EPerihelionCrowdMotion::Bounce:
						Bounce(Pose, Beat, Phase);
						break;
					case EPerihelionCrowdMotion::Jump:
						Jump(Pose, Phase);
						break;
					case EPerihelionCrowdMotion::HandsUp:
						for (int32 Side = 0; Side < 2; ++Side)
						{
							const double Pump = OnBeat(FMath::Frac(Beat + (Side == 0 ? 0.0 : 0.04)));
							AimHand(Pose, Side, HandsHigh(Pose, Side, Pump));
						}
						break;
					case EPerihelionCrowdMotion::Clap:
						for (int32 Side = 0; Side < 2; ++Side)
						{
							AimHand(Pose, Side, Clapping(Pose, Side, Phase));
						}
						break;
					case EPerihelionCrowdMotion::Cheer:
						for (int32 Side = 0; Side < 2; ++Side)
						{
							AimHand(Pose, Side, Cheering(Pose, Side, Beat));
						}
						break;
					case EPerihelionCrowdMotion::PhoneUp:
						AimHand(Pose, 0, Hanging(Pose, 0, Beat));
						AimHand(Pose, 1, Filming(Pose, Beat));
						break;
				}

				return Pose.Local;
			}

		private:
			/** The direction away from the body on a side: left for the left arm. */
			FVector Out(const int32 Side) const
			{
				return Side == 0 ? Axes.Left : -Axes.Left;
			}

			/** The axis a positive turn about bends the trunk forward. */
			FVector BendAxis() const
			{
				return FVector::CrossProduct(Axes.Up, Axes.Forward);
			}

			/** Keeps the feet where the reference pose has them, lifted by a height, the knees pointing forward. */
			void PlantFeet(FPoseBuilder& Pose, const double Lift) const
			{
				for (int32 Side = 0; Side < 2; ++Side)
				{
					const FVector Foot = Rest.Component[Rig.Foot[Side]].GetLocation() + Axes.Up * Lift;
					const FVector Knee = Rest.Component[Rig.Calf[Side]].GetLocation() + Axes.Forward * 60.0;
					Pose.Reach(Rig.Thigh[Side], Rig.Calf[Side], Rig.Foot[Side], Foot, Knee);
					const FQuat Point = FQuat(BendAxis(), FMath::DegreesToRadians(12.0) * FMath::Clamp(Lift / 8.0, 0.0, 1.0));
					Pose.SetComponentRotation(Rig.Foot[Side], Point * Rest.Component[Rig.Foot[Side]].GetRotation());
				}
			}

			/** Bends the trunk: the spine forward by an angle spread over its three bones, a lean to the side, and the head's nod. */
			void BendTrunk(FPoseBuilder& Pose, const double Forward, const double Side, const double Nod) const
			{
				for (const int32 Bone : Rig.Spine)
				{
					Pose.Turn(Bone, FQuat(BendAxis(), FMath::DegreesToRadians(Forward / 3.0)) * FQuat(Axes.Forward, FMath::DegreesToRadians(Side / 3.0)));
				}

				Pose.Turn(Rig.Head, FQuat(BendAxis(), FMath::DegreesToRadians(Nod)));
			}

			/** Standing and listening: the weight moves from foot to foot over two bars, the head nods a little on each beat, the arms hang. */
			void Sway(FPoseBuilder& Pose, const double Beat) const
			{
				const double Shift = FMath::Sin(UE_TWO_PI * Beat / 8.0);
				Pose.Move(Rig.Pelvis, Axes.Left * 3.0 * Shift - Axes.Up * (0.8 + 0.6 * FMath::Abs(Shift)));
				Pose.Turn(Rig.Pelvis, FQuat(Axes.Forward, FMath::DegreesToRadians(-2.5 * Shift)));
				PlantFeet(Pose, 0.0);
				BendTrunk(Pose, 2.0, 3.5 * Shift, 3.0 * OnBeat(FMath::Frac(Beat)));

				for (int32 Side = 0; Side < 2; ++Side)
				{
					AimHand(Pose, Side, Hanging(Pose, Side, Beat));
				}
			}

			/** Knees giving on the beat, the trunk and head with them, the elbows bent. */
			void Bounce(FPoseBuilder& Pose, const double Beat, const double Phase) const
			{
				const double Dip = OnBeat(Phase);
				const double Shift = FMath::Sin(UE_PI * Beat);
				Pose.Move(Rig.Pelvis, -Axes.Up * (1.5 + 7.0 * Dip) + Axes.Left * 1.5 * Shift);
				PlantFeet(Pose, 0.0);
				BendTrunk(Pose, 4.0 + 4.0 * Dip, 2.0 * Shift, 4.0 + 8.0 * Dip);

				for (int32 Side = 0; Side < 2; ++Side)
				{
					AimHand(Pose, Side, Bent(Pose, Side, Dip));
				}
			}

			/** A jump on every beat: down on the beat, off the floor through the half beat after, landing into the next. */
			void Jump(FPoseBuilder& Pose, const double Phase) const
			{
				// In the air from a third of the beat to four fifths of it, a parabola as gravity draws it: at 128 beats a minute the feet leave the floor by about 8 cm.
				constexpr double TakeOff = 0.3;
				constexpr double Landing = 0.8;
				const double Air = Phase >= TakeOff && Phase < Landing ? (Phase - TakeOff) / (Landing - TakeOff) : -1.0;
				const double Ground = Air < 0.0 ? FMath::Frac(Phase - Landing + 1.0) / (1.0 - Landing + TakeOff) : 0.0;
				const double Lift = Air < 0.0 ? 0.0 : 4.0 * 8.0 * Air * (1.0 - Air);
				const double Crouch = Air < 0.0 ? FMath::Square(FMath::Sin(UE_PI * Ground)) : 0.0;
				Pose.Move(Rig.Pelvis, Axes.Up * (Lift - 11.0 * Crouch));
				PlantFeet(Pose, Lift);
				BendTrunk(Pose, 3.0 + 9.0 * Crouch, 0.0, 6.0 * Crouch - 3.0 * (Lift / 8.0));

				for (int32 Side = 0; Side < 2; ++Side)
				{
					AimHand(Pose, Side, Bent(Pose, Side, 1.0 - Lift / 8.0));
				}
			}

			/** A shoulder's place now. */
			FVector Shoulder(const FPoseBuilder& Pose, const int32 Side) const
			{
				return Pose.Component[Rig.UpperArm[Side]].GetLocation();
			}

			/** An arm hanging loose at the side, swinging a little with the weight. */
			FHandAim Hanging(const FPoseBuilder& Pose, const int32 Side, const double Beat) const
			{
				const FVector From = Shoulder(Pose, Side);
				const double Swing = 0.03 * FMath::Sin(UE_TWO_PI * Beat / 8.0 + Side * UE_PI);

				return {.Target = From - Axes.Up * 0.9 * ArmLength + Axes.Forward * (0.07 + Swing) * ArmLength + Out(Side) * 0.12 * ArmLength,
					.Pole = From - Axes.Up * 0.5 * ArmLength - Axes.Forward * 0.5 * ArmLength + Out(Side) * 0.1 * ArmLength,
					.Fingers = -Axes.Up + 0.15 * Axes.Forward,
					.Palm = -Out(Side)};
			}

			/** Elbows bent at the sides, fists loosely forward, rising and falling with the body. */
			FHandAim Bent(const FPoseBuilder& Pose, const int32 Side, const double Dip) const
			{
				const FVector From = Shoulder(Pose, Side);

				return {.Target = From - Axes.Up * (0.5 + 0.06 * Dip) * ArmLength + Axes.Forward * 0.38 * ArmLength + Out(Side) * 0.08 * ArmLength,
					.Pole = From - Axes.Up * 0.5 * ArmLength - Axes.Forward * 0.4 * ArmLength + Out(Side) * 0.25 * ArmLength,
					.Fingers = Axes.Forward + 0.3 * Axes.Up,
					.Palm = -Out(Side)};
			}

			/** Both hands high, pumping up and forward on the beat. */
			FHandAim HandsHigh(const FPoseBuilder& Pose, const int32 Side, const double Pump) const
			{
				const FVector From = Shoulder(Pose, Side);

				return {.Target = From + Axes.Up * (0.74 + 0.1 * Pump) * ArmLength + Axes.Forward * (0.2 + 0.12 * Pump) * ArmLength + Out(Side) * 0.14 * ArmLength,
					.Pole = From + Out(Side) * 0.6 * ArmLength - Axes.Forward * 0.2 * ArmLength,
					.Fingers = Axes.Up + 0.2 * Axes.Forward,
					.Palm = Axes.Forward};
			}

			/** Clapping above the face: the hands meet on the beat. */
			FHandAim Clapping(const FPoseBuilder& Pose, const int32 Side, const double Phase) const
			{
				const FVector Middle = 0.5 * (Shoulder(Pose, 0) + Shoulder(Pose, 1));
				const double Gap = 2.0 + 30.0 * (1.0 - OnBeat(Phase));

				return {.Target = Middle + Axes.Up * 0.32 * ArmLength + Axes.Forward * 0.5 * ArmLength + Out(Side) * (0.5 * Gap + 3.0),
					.Pole = Shoulder(Pose, Side) - Axes.Up * 0.3 * ArmLength + Out(Side) * 0.6 * ArmLength,
					.Fingers = Axes.Up + 0.6 * Axes.Forward,
					.Palm = -Out(Side)};
			}

			/** Both arms thrown up wide, waving together from side to side over a bar. */
			FHandAim Cheering(const FPoseBuilder& Pose, const int32 Side, const double Beat) const
			{
				const FVector From = Shoulder(Pose, Side);
				const double Wave = 0.14 * FMath::Sin(UE_TWO_PI * Beat / 4.0);

				return {.Target = From + Axes.Up * 0.8 * ArmLength + Out(Side) * 0.38 * ArmLength + Axes.Left * Wave * ArmLength + Axes.Forward * 0.1 * ArmLength,
					.Pole = From + Out(Side) * 0.7 * ArmLength - Axes.Up * 0.1 * ArmLength,
					.Fingers = Axes.Up + 0.4 * Out(Side),
					.Palm = Axes.Forward};
			}

			/** The right hand holding a phone up before the face, its screen toward the eyes, steady but for a slow drift. */
			FHandAim Filming(const FPoseBuilder& Pose, const double Beat) const
			{
				const FVector From = Shoulder(Pose, 1);
				const double Drift = FMath::Sin(UE_TWO_PI * Beat / 8.0);

				return {.Target = From + Axes.Up * (0.3 + 0.02 * Drift) * ArmLength + Axes.Forward * 0.7 * ArmLength - Out(1) * (0.2 + 0.03 * Drift) * ArmLength,
					.Pole = From - Axes.Up * 0.4 * ArmLength + Out(1) * 0.5 * ArmLength,
					.Fingers = Axes.Up,
					.Palm = -Axes.Forward};
			}

			/** Brings a hand to its aim: the arm's chain reaches the target, the hand turns to the fingers' and palm's directions. */
			void AimHand(FPoseBuilder& Pose, const int32 Side, const FHandAim& Aim) const
			{
				Pose.Reach(Rig.UpperArm[Side], Rig.LowerArm[Side], Rig.Hand[Side], Aim.Target, Aim.Pole);
				Pose.SetComponentRotation(Rig.Hand[Side], Frame(Aim.Fingers, Aim.Palm) * HandRest[Side]);
			}

			const FReferenceSkeleton& Bones;
			const FRig& Rig;
			const FPoseBuilder Rest;
			FBodyAxes Axes;
			double ArmLength = 60.0;

			/** Each hand's rotation in its own frame (fingers, palm) in the reference pose. */
			FQuat HandRest[2];
		};

		/** The rig of a skeleton, by the mannequin's bone names; a failure names the first bone missing. */
		TValueOrError<FRig, FString> FindRig(const FReferenceSkeleton& Bones, const FString& Owner)
		{
			FRig Rig;
			FString Missing;
			const auto Find = [&Bones, &Missing](int32& Index, const TCHAR* Name) {
				Index = Bones.FindBoneIndex(Name);
				Missing = Index == INDEX_NONE && Missing.IsEmpty() ? FString(Name) : Missing;
			};
			const TCHAR* const Sides[2] = {TEXT("l"), TEXT("r")};

			Find(Rig.Pelvis, TEXT("pelvis"));
			Find(Rig.Spine[0], TEXT("spine_01"));
			Find(Rig.Spine[1], TEXT("spine_03"));
			Find(Rig.Spine[2], TEXT("spine_05"));
			Find(Rig.Neck, TEXT("neck_01"));
			Find(Rig.Head, TEXT("head"));

			for (int32 Side = 0; Side < 2; ++Side)
			{
				Find(Rig.UpperArm[Side], *FString::Printf(TEXT("upperarm_%s"), Sides[Side]));
				Find(Rig.LowerArm[Side], *FString::Printf(TEXT("lowerarm_%s"), Sides[Side]));
				Find(Rig.Hand[Side], *FString::Printf(TEXT("hand_%s"), Sides[Side]));
				Find(Rig.Knuckle[Side], *FString::Printf(TEXT("middle_01_%s"), Sides[Side]));
				Find(Rig.IndexFinger[Side], *FString::Printf(TEXT("index_01_%s"), Sides[Side]));
				Find(Rig.LittleFinger[Side], *FString::Printf(TEXT("pinky_01_%s"), Sides[Side]));
				Find(Rig.Thigh[Side], *FString::Printf(TEXT("thigh_%s"), Sides[Side]));
				Find(Rig.Calf[Side], *FString::Printf(TEXT("calf_%s"), Sides[Side]));
				Find(Rig.Foot[Side], *FString::Printf(TEXT("foot_%s"), Sides[Side]));
				Find(Rig.Ball[Side], *FString::Printf(TEXT("ball_%s"), Sides[Side]));
			}

			if (!Missing.IsEmpty())
			{
				return MakeError(FString::Printf(TEXT("The skeleton %s has no bone %s, which the repertoire moves."), *Owner, *Missing));
			}

			return MakeValue(Rig);
		}

		/** How a motion's clip sits on the beat: its beats, and whether it moves only the arms. */
		struct FClipShape
		{
			EPerihelionCrowdMotion Motion;
			const TCHAR* Name;
			int32 Beats;
			bool bIsArmsOnly;
		};

		/** The repertoire's clips, in `EPerihelionCrowdMotion`'s order: each long enough for its motion to loop on a downbeat. */
		constexpr FClipShape Clips[] = {
			{EPerihelionCrowdMotion::IdleSway, TEXT("IdleSway"), 8, false},
			{EPerihelionCrowdMotion::Bounce, TEXT("Bounce"), 2, false},
			{EPerihelionCrowdMotion::Jump, TEXT("Jump"), 2, false},
			{EPerihelionCrowdMotion::HandsUp, TEXT("HandsUp"), 4, true},
			{EPerihelionCrowdMotion::Clap, TEXT("Clap"), 2, true},
			{EPerihelionCrowdMotion::Cheer, TEXT("Cheer"), 4, true},
			{EPerihelionCrowdMotion::PhoneUp, TEXT("PhoneUp"), 8, true},
		};
		static_assert(UE_ARRAY_COUNT(Clips) == PerihelionCrowdMotionCount);
	}

	TValueOrError<TArray<FBody>, FString> Bodies()
	{
		const FString Folder = FPaths::Combine(FPaths::EngineDir(), MannequinFolder);

		if (!FPaths::DirectoryExists(Folder))
		{
			return MakeError(FString::Printf(TEXT("The engine has no mannequins at %s, which the crowd's stand-in cast is made of."), *Folder));
		}

		if (!FPackageName::MountPointExists(MannequinRoot))
		{
			FPackageName::RegisterMountPoint(MannequinRoot, Folder);
		}

		TArray<FBody> Cast;

		for (const auto& Mannequin : MannequinMeshes)
		{
			USkeletalMesh* const Mesh = LoadObject<USkeletalMesh>(nullptr, Mannequin[1], nullptr, LOAD_NoWarn | LOAD_Quiet);

			if (!Mesh)
			{
				return MakeError(FString::Printf(TEXT("The mannequin %s does not load."), Mannequin[1]));
			}

			Cast.Add({.Name = Mannequin[0], .Mesh = Mesh, .HeightMetres = Mesh->GetImportedBounds().GetBox().Max.Z / 100.0});
		}

		return MakeValue(MoveTemp(Cast));
	}

	TValueOrError<TArray<FPerihelionCrowdMotionClip>, FString> Repertoire(FGeneratorContext& Context, USkeleton& Skeleton, const FReferenceSkeleton& Bones)
	{
		TValueOrError<FRig, FString> Rig = FindRig(Bones, Skeleton.GetPathName());

		if (Rig.HasError())
		{
			return MakeError(Rig.StealError());
		}

		const FRepertoireBaker Baker(Bones, Rig.GetValue());
		TArray<FPerihelionCrowdMotionClip> Repertoire;

		for (const FClipShape& Shape : Clips)
		{
			const int32 Frames = FMath::RoundToInt32(Shape.Beats * BeatSeconds * FramesPerSecond);
			TArray<TArray<FTransform>> Poses;

			for (int32 Frame = 0; Frame <= Frames; ++Frame)
			{
				Poses.Add(Baker.PoseAt(Shape.Motion, static_cast<double>(Shape.Beats) * Frame / Frames));
			}

			UAnimSequence& Sequence = Context.NewAsset<UAnimSequence>(CrowdAssets::Path(FString::Printf(TEXT("A_Crowd_%s"), Shape.Name)));
			Sequence.SetSkeleton(&Skeleton);
			IAnimationDataController& Controller = Sequence.GetController();
			Controller.InitializeModel();
			Controller.OpenBracket(FText::FromString(TEXT("Crowd repertoire")), false);
			Controller.SetFrameRate(FFrameRate(FramesPerSecond, 1), false);
			Controller.SetNumberOfFrames(FFrameNumber(Frames), false);

			for (int32 Bone = 0; Bone < Bones.GetNum(); ++Bone)
			{
				TArray<FVector3f> Positions;
				TArray<FQuat4f> Rotations;
				TArray<FVector3f> Scales;

				for (const TArray<FTransform>& Pose : Poses)
				{
					Positions.Add(FVector3f(Pose[Bone].GetTranslation()));
					Rotations.Add(FQuat4f(Pose[Bone].GetRotation()));
					Scales.Add(FVector3f(Pose[Bone].GetScale3D()));
				}

				const FName Name = Bones.GetBoneName(Bone);
				Controller.AddBoneCurve(Name, false);
				Controller.SetBoneTrackKeys(Name, Positions, Rotations, Scales, false);
			}

			Controller.NotifyPopulated();
			Controller.CloseBracket(false);
			Repertoire.Add({.Motion = Shape.Motion, .Clip = &Sequence, .LoopBeats = static_cast<float>(Shape.Beats), .LoopStartSeconds = 0.0f, .bIsArmsOnly = Shape.bIsArmsOnly});
		}

		return MakeValue(MoveTemp(Repertoire));
	}
}
