#include "Animation/AnimSequence.h"
#include "Animation/Skeleton.h"
#include "Engine/SkeletalMesh.h"
#include "Misc/PackageName.h"
#include "Misc/Paths.h"

#include "Crowd/CrowdCast.h"
#include "Crowd/PoseBuilder.h"
#include "Crowd/StandInRig.h"
#include "Kernel/GeneratorContext.h"
#include "PerihelionCrowd.h"

namespace Perihelion::CrowdCast
{
	namespace
	{
		/**
		 * The mount point the mannequins' packages name: that of the engine's AnimGenOffline plugin, which the project
		 * does not enable, so its content is mounted here by path for the run.
		 */
		constexpr const TCHAR* MannequinRoot = TEXT("/AnimGenOffline/");

		/**
		 * Where the engine keeps that content, under its own folder.
		 */
		constexpr const TCHAR* MannequinFolder = TEXT("Plugins/Experimental/Animation/AnimGenOffline/Content/");

		/**
		 * The stand-in bodies, each its name in the cast and its asset: the engine's mannequins, a man's and a woman's
		 * build.
		 */
		constexpr const TCHAR* const MannequinMeshes[][2] = {
			{TEXT("Manny"), TEXT("/AnimGenOffline/Characters/UE5_Mannequins/Meshes/SKM_Manny.SKM_Manny")},
			{TEXT("Quinn"), TEXT("/AnimGenOffline/Characters/UE5_Mannequins/Meshes/SKM_Quinn.SKM_Quinn")},
		};

		/**
		 * Poses the crowd's motions on a skeleton, one frame of a clip at a time, the hands and feet placed by the
		 * engine's two-bone IK.
		 */
		class FRepertoireBaker
		{
		public:
			/**
			 * Measures the skeleton in its reference pose; the skeleton and the rig have to outlive the baker.
			 */
			FRepertoireBaker(const FReferenceSkeleton& InBones, const FStandInRig& InRig) : Bones(InBones), Rig(InRig), Rest(InBones), Axes(FBodyAxes::Of(Rest, Rig))
			{
				ArmLength = FVector::Distance(Rest.Where(Rig.UpperArm[0]), Rest.Where(Rig.LowerArm[0])) + FVector::Distance(Rest.Where(Rig.LowerArm[0]), Rest.Where(Rig.Hand[0]));
				HandFrames(Rest, Rig, Axes, HandRest);
			}

			/**
			 * The pose of a motion at a beat of its clip.
			 */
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
			/**
			 * The direction away from the body on a side: left for the left arm.
			 */
			FVector Out(const int32 Side) const
			{
				return Side == 0 ? Axes.Left : -Axes.Left;
			}

			/**
			 * The axis a positive turn about bends the trunk forward.
			 */
			FVector BendAxis() const
			{
				return Axes.BendAxis();
			}

			/**
			 * Keeps the feet where the reference pose has them, lifted by a height, the knees pointing forward.
			 */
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

			/**
			 * Bends the trunk: the spine forward by an angle spread over its three bones, a lean to the side, and the
			 * head's nod.
			 */
			void BendTrunk(FPoseBuilder& Pose, const double Forward, const double Side, const double Nod) const
			{
				for (const int32 Bone : Rig.Spine)
				{
					Pose.Turn(Bone, FQuat(BendAxis(), FMath::DegreesToRadians(Forward / 3.0)) * FQuat(Axes.Forward, FMath::DegreesToRadians(Side / 3.0)));
				}

				Pose.Turn(Rig.Head, FQuat(BendAxis(), FMath::DegreesToRadians(Nod)));
			}

			/**
			 * Standing and listening: the weight moves from foot to foot over two bars, the head nods a little on each
			 * beat, the arms hang.
			 */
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

			/**
			 * Knees giving on the beat, the trunk and head with them, the elbows bent.
			 */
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

			/**
			 * A jump on every beat: down on the beat, off the floor through the half beat after, landing into the next.
			 */
			void Jump(FPoseBuilder& Pose, const double Phase) const
			{
				// In the air from a third of the beat to four fifths of it, a parabola as gravity draws it: at 128
				// beats a minute the feet leave the floor by about 8 cm.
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

			/**
			 * A shoulder's place now.
			 */
			FVector Shoulder(const FPoseBuilder& Pose, const int32 Side) const
			{
				return Pose.Component[Rig.UpperArm[Side]].GetLocation();
			}

			/**
			 * An arm hanging loose at the side, swinging a little with the weight.
			 */
			FHandAim Hanging(const FPoseBuilder& Pose, const int32 Side, const double Beat) const
			{
				const FVector From = Shoulder(Pose, Side);
				const double Swing = 0.03 * FMath::Sin(UE_DOUBLE_TWO_PI * Beat / 8.0 + static_cast<double>(Side) * UE_DOUBLE_PI);

				return {.Target = From - Axes.Up * 0.9 * ArmLength + Axes.Forward * (0.07 + Swing) * ArmLength + Out(Side) * 0.12 * ArmLength,
					.Pole = From - Axes.Up * 0.5 * ArmLength - Axes.Forward * 0.5 * ArmLength + Out(Side) * 0.1 * ArmLength,
					.Fingers = -Axes.Up + 0.15 * Axes.Forward,
					.Palm = -Out(Side)};
			}

			/**
			 * Elbows bent at the sides, fists loosely forward, rising and falling with the body.
			 */
			FHandAim Bent(const FPoseBuilder& Pose, const int32 Side, const double Dip) const
			{
				const FVector From = Shoulder(Pose, Side);

				return {.Target = From - Axes.Up * (0.5 + 0.06 * Dip) * ArmLength + Axes.Forward * 0.38 * ArmLength + Out(Side) * 0.08 * ArmLength,
					.Pole = From - Axes.Up * 0.5 * ArmLength - Axes.Forward * 0.4 * ArmLength + Out(Side) * 0.25 * ArmLength,
					.Fingers = Axes.Forward + 0.3 * Axes.Up,
					.Palm = -Out(Side)};
			}

			/**
			 * Both hands high, pumping up and forward on the beat.
			 */
			FHandAim HandsHigh(const FPoseBuilder& Pose, const int32 Side, const double Pump) const
			{
				const FVector From = Shoulder(Pose, Side);

				return {.Target = From + Axes.Up * (0.74 + 0.1 * Pump) * ArmLength + Axes.Forward * (0.2 + 0.12 * Pump) * ArmLength + Out(Side) * 0.14 * ArmLength,
					.Pole = From + Out(Side) * 0.6 * ArmLength - Axes.Forward * 0.2 * ArmLength,
					.Fingers = Axes.Up + 0.2 * Axes.Forward,
					.Palm = Axes.Forward};
			}

			/**
			 * Clapping above the face: the hands meet on the beat.
			 */
			FHandAim Clapping(const FPoseBuilder& Pose, const int32 Side, const double Phase) const
			{
				const FVector Middle = 0.5 * (Shoulder(Pose, 0) + Shoulder(Pose, 1));
				const double Gap = 2.0 + 30.0 * (1.0 - OnBeat(Phase));

				return {.Target = Middle + Axes.Up * 0.32 * ArmLength + Axes.Forward * 0.5 * ArmLength + Out(Side) * (0.5 * Gap + 3.0),
					.Pole = Shoulder(Pose, Side) - Axes.Up * 0.3 * ArmLength + Out(Side) * 0.6 * ArmLength,
					.Fingers = Axes.Up + 0.6 * Axes.Forward,
					.Palm = -Out(Side)};
			}

			/**
			 * Both arms thrown up wide, waving together from side to side over a bar.
			 */
			FHandAim Cheering(const FPoseBuilder& Pose, const int32 Side, const double Beat) const
			{
				const FVector From = Shoulder(Pose, Side);
				const double Wave = 0.14 * FMath::Sin(UE_TWO_PI * Beat / 4.0);

				return {.Target = From + Axes.Up * 0.8 * ArmLength + Out(Side) * 0.38 * ArmLength + Axes.Left * Wave * ArmLength + Axes.Forward * 0.1 * ArmLength,
					.Pole = From + Out(Side) * 0.7 * ArmLength - Axes.Up * 0.1 * ArmLength,
					.Fingers = Axes.Up + 0.4 * Out(Side),
					.Palm = Axes.Forward};
			}

			/**
			 * The right hand holding a phone up before the face, its screen toward the eyes, steady but for a slow
			 * drift.
			 */
			FHandAim Filming(const FPoseBuilder& Pose, const double Beat) const
			{
				const FVector From = Shoulder(Pose, 1);
				const double Drift = FMath::Sin(UE_TWO_PI * Beat / 8.0);

				return {.Target = From + Axes.Up * (0.3 + 0.02 * Drift) * ArmLength + Axes.Forward * 0.7 * ArmLength - Out(1) * (0.2 + 0.03 * Drift) * ArmLength,
					.Pole = From - Axes.Up * 0.4 * ArmLength + Out(1) * 0.5 * ArmLength,
					.Fingers = Axes.Up,
					.Palm = -Axes.Forward};
			}

			/**
			 * Brings a hand to its aim: the arm's chain reaches the target, the hand turns to the fingers' and palm's
			 * directions.
			 */
			void AimHand(FPoseBuilder& Pose, const int32 Side, const FHandAim& Aim) const
			{
				Perihelion::AimHand(Pose, Rig, Side, Aim, HandRest[Side]);
			}

			/**
			 * The skeleton posed.
			 */
			const FReferenceSkeleton& Bones;

			/**
			 * Which of its bones the motions move.
			 */
			const FStandInRig& Rig;

			/**
			 * Its reference pose.
			 */
			const FPoseBuilder Rest;

			/**
			 * The directions of the body in that pose.
			 */
			const FBodyAxes Axes;

			/**
			 * The length of an arm from the shoulder to the wrist, centimetres.
			 */
			double ArmLength = 60.0;

			/**
			 * Each hand's rotation in its own frame (fingers, palm) in the reference pose, left first.
			 */
			FQuat HandRest[2];
		};

		/**
		 * How a motion's clip is recorded and played.
		 */
		struct FClipShape
		{
			/**
			 * The motion of the repertoire it records.
			 */
			EPerihelionCrowdMotion Motion;

			/**
			 * Its name in the clip's asset name.
			 */
			const TCHAR* Name;

			/**
			 * The beats the clip lasts, after which it loops.
			 */
			int32 Beats;

			/**
			 * Whether it moves only the arms, over whatever the body does.
			 */
			bool bIsArmsOnly;
		};

		/**
		 * The repertoire's clips, in `EPerihelionCrowdMotion`'s order: each long enough for its motion to loop on a
		 * downbeat.
		 */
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
		TValueOrError<FStandInRig, FString> Rig = FindStandInRig(Bones, Skeleton.GetPathName());

		if (Rig.HasError())
		{
			return MakeError(Rig.StealError());
		}

		const FRepertoireBaker Baker(Bones, Rig.GetValue());
		TArray<FPerihelionCrowdMotionClip> Repertoire;

		for (const FClipShape& Shape : Clips)
		{
			// NOLINTNEXTLINE(misc-const-correctness): the repertoire holds the clip as a mutable pointer, as the engine's asset fields do.
			UAnimSequence& Sequence = WriteClip(Context, CrowdAssets::Path(FString::Printf(TEXT("A_Crowd_%s"), Shape.Name)), Skeleton, Shape.Beats, [&Baker, &Shape](const double Beat) {
				return Baker.PoseAt(Shape.Motion, Beat);
			});
			Repertoire.Add({.Motion = Shape.Motion, .Clip = &Sequence, .LoopBeats = static_cast<float>(Shape.Beats), .LoopStartSeconds = 0.0f, .bIsArmsOnly = Shape.bIsArmsOnly});
		}

		return MakeValue(MoveTemp(Repertoire));
	}
}
