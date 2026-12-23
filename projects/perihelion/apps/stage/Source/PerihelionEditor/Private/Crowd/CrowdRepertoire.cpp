#include "Animation/AnimSequence.h"
#include "Animation/Skeleton.h"

#include "Crowd/CrowdCast.h"
#include "Crowd/People/HeadForm.h"
#include "Crowd/People/PersonSkeleton.h"
#include "Crowd/PoseBuilder.h"
#include "Crowd/StandInRig.h"
#include "Kernel/GeneratorContext.h"
#include "PerihelionCrowd.h"
#include "Score.h"

namespace Perihelion::CrowdCast
{
	namespace
	{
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
						Jump(Pose, Beat, Phase);
						break;
					case EPerihelionCrowdMotion::HandsUp:
						for (int32 Side = 0; Side < 2; ++Side)
						{
							const double Pump = OnBeat(FMath::Frac(Beat + (Side == 0 ? 0.0 : 0.04)));
							AimHand(Pose, Side, HandsHigh(Pose, Side, Pump));
						}
						break;
					case EPerihelionCrowdMotion::FistUp:
						AimHand(Pose, 0, Bent(Pose, 0, OnBeat(Phase)));
						AimHand(Pose, 1, Punching(Pose, 1, OnBeat(Phase) * Vigour(Beat)));
						break;
					case EPerihelionCrowdMotion::Clap:
						for (int32 Side = 0; Side < 2; ++Side)
						{
							AimHand(Pose, Side, Clapping(Pose, Side, Phase));
						}
						break;
					case EPerihelionCrowdMotion::ClapHigh:
						for (int32 Side = 0; Side < 2; ++Side)
						{
							AimHand(Pose, Side, ClappingHigh(Pose, Side, Phase));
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
					case EPerihelionCrowdMotion::PhoneHigh:
						AimHand(Pose, 0, Hanging(Pose, 0, Beat));
						AimHand(Pose, 1, FilmingHigh(Pose, Beat));
						break;
					case EPerihelionCrowdMotion::RaiseBoth:
						for (int32 Side = 0; Side < 2; ++Side)
						{
							AimHand(Pose, Side, Raising(Bent(Pose, Side, 0.5), HandsHigh(Pose, Side, 0.5), Shoulder(Pose, Side), Raised(Beat)));
						}
						break;
					case EPerihelionCrowdMotion::RaiseOne:
						AimHand(Pose, 0, Bent(Pose, 0, 0.5));
						AimHand(Pose, 1, Raising(Bent(Pose, 1, 0.5), Punching(Pose, 1, 0.6), Shoulder(Pose, 1), Raised(Beat)));
						break;
					case EPerihelionCrowdMotion::RaisePhone:
						AimHand(Pose, 0, Hanging(Pose, 0, 0.0));
						AimHand(Pose, 1, Raising(Hanging(Pose, 1, 0.0), FilmingHigh(Pose, 0.0), Shoulder(Pose, 1), Raised(Beat)));
						break;
					case EPerihelionCrowdMotion::HoldRail:
						Sway(Pose, Beat);
						HoldRail(Pose);
						break;
					case EPerihelionCrowdMotion::BounceAtRail:
						Bounce(Pose, Beat, Phase);
						HoldRail(Pose);
						break;
					case EPerihelionCrowdMotion::RaiseFromRail:
						// Hands leave the rail, and come back to it, on the beat, the body at its lowest.
						Bounce(Pose, 0.0, 0.0);

						for (int32 Side = 0; Side < 2; ++Side)
						{
							AimHand(Pose, Side, Raising(OnRail(Side), HandsHigh(Pose, Side, 0.5), Shoulder(Pose, Side), Raised(Beat)));
						}
						break;
					case EPerihelionCrowdMotion::LiftPhone:
						AimHand(Pose, 0, Hanging(Pose, 0, 0.0));
						AimHand(Pose, 1, Raising(Hanging(Pose, 1, 0.0), Filming(Pose, 0.0), Shoulder(Pose, 1), Raised(Beat)));
						break;
				}

				// Everyone blinks now and then, each clip at a beat of its own.
				Blink(Pose, FMath::Max(Closed(Beat, 2.6), Closed(Beat, 6.9)));

				return Pose.Local;
			}

		private:
			/**
			 * How far the lids are closed at a beat of the clip by a blink that falls on one: shut in a tenth of a
			 * second, open again in two.
			 */
			static double Closed(const double Beat, const double At)
			{
				const double From = (Beat - At) * 60.0 / Score::Tempo;

				return From < 0.0 ? FMath::SmoothStep(-0.1, 0.0, From) : 1.0 - FMath::SmoothStep(0.03, 0.22, From);
			}

			/**
			 * Lowers the upper lids by a share of their way over the eyes.
			 */
			void Blink(FPoseBuilder& Pose, const double Share) const
			{
				if (Share <= 0.0)
				{
					return;
				}

				const FQuat Nod = Pose.Component[Rig.Head].GetRotation() * Rest.Component[Rig.Head].GetRotation().Inverse();

				for (const TCHAR* const Lid : PersonSkeleton::Lids)
				{
					Pose.Turn(Bones.FindBoneIndex(Lid), FQuat(Nod.RotateVector(Axes.Left), FMath::DegreesToRadians(-HeadForm::LidTurn * Share)));
				}
			}

			/**
			 * How hard a body goes at each beat of a clip: nobody repeats a move the same.
			 */
			static constexpr double Vigours[] = {1.0, 0.8, 0.94, 0.7, 1.05, 0.9, 0.76, 0.88};

			/**
			 * How hard it goes at a moment, eased from beat to beat.
			 */
			static double Vigour(const double Beat)
			{
				const int32 Now = FMath::FloorToInt32(Beat);
				constexpr int32 Count = UE_ARRAY_COUNT(Vigours);

				return FMath::Lerp(Vigours[Now % Count], Vigours[(Now + 1) % Count], FMath::SmoothStep(0.0, 1.0, FMath::Frac(Beat)));
			}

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
				const double Dip = OnBeat(Phase) * Vigour(Beat);
				const double Shift = FMath::Sin(UE_PI * Beat) * Vigour(Beat + 3.0);
				Pose.Move(Rig.Pelvis, -Axes.Up * (1.5 + 7.0 * Dip) + Axes.Left * 1.0 * Shift);
				PlantFeet(Pose, 0.0);
				BendTrunk(Pose, 4.0 + 4.0 * Dip, 1.5 * Shift, 4.0 + 8.0 * Dip);

				for (int32 Side = 0; Side < 2; ++Side)
				{
					AimHand(Pose, Side, Bent(Pose, Side, Dip));
				}
			}

			/**
			 * A jump on every beat: down on the beat, off the floor through the half beat after, landing into the next.
			 */
			void Jump(FPoseBuilder& Pose, const double Beat, const double Phase) const
			{
				// In the air from a third of the beat to four fifths of it, a parabola as gravity draws it: at 128
				// beats a minute the feet leave the floor by about 8 cm.
				constexpr double TakeOff = 0.3;
				constexpr double Landing = 0.8;
				const double Air = Phase >= TakeOff && Phase < Landing ? (Phase - TakeOff) / (Landing - TakeOff) : -1.0;
				const double Ground = Air < 0.0 ? FMath::Frac(Phase - Landing + 1.0) / (1.0 - Landing + TakeOff) : 0.0;
				// No two jumps of the clip are as high.
				const double Lift = Air < 0.0 ? 0.0 : 4.0 * 8.0 * Vigours[FMath::FloorToInt32(Beat) % UE_ARRAY_COUNT(Vigours)] * Air * (1.0 - Air);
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
			 * An arm hanging loose at the side, close by the hip, swinging a little with the weight.
			 */
			FHandAim Hanging(const FPoseBuilder& Pose, const int32 Side, const double Beat) const
			{
				const FVector From = Shoulder(Pose, Side);
				const double Swing = 0.02 * FMath::Sin(UE_DOUBLE_TWO_PI * Beat / 8.0 + static_cast<double>(Side) * UE_DOUBLE_PI);

				return {.Target = From - Axes.Up * 0.92 * ArmLength + Axes.Forward * (0.14 + Swing) * ArmLength + Out(Side) * 0.2 * ArmLength,
					.Pole = From - Axes.Up * 0.5 * ArmLength - Axes.Forward * 0.35 * ArmLength + Out(Side) * 0.35 * ArmLength,
					.Fingers = -Axes.Up + 0.15 * Axes.Forward,
					.Palm = -Out(Side),
					.Grip = {.Curl = 4.0, .Roll = 3.0, .Thumb = 4.0}};
			}

			/**
			 * A hand on the rail of the barrier before the body, a little wider than the shoulders, the fingers hooked
			 * over it and the thumb along its top: wherever the body goes, the rail stays.
			 */
			FHandAim OnRail(const int32 Side) const
			{
				const FVector Rail = Axes.Up * CrowdAssets::RailHeight + Axes.Forward * CrowdAssets::RailAhead;

				return {.Target = Rail + Axes.Up * (CrowdAssets::RailRadius + 3.9) - Axes.Forward * 7.5 + Out(Side) * 20.0,
					.Pole = Rest.Where(Rig.UpperArm[Side]) - Axes.Up * 0.6 * ArmLength - Axes.Forward * 0.1 * ArmLength + Out(Side) * 0.32 * ArmLength,
					.Fingers = Axes.Forward - 0.12 * Axes.Up,
					.Palm = -Axes.Up,
					.Grip = {.Curl = 20.0, .Roll = 1.0, .Spread = 2.0, .ThumbLift = 26.0}};
			}

			/**
			 * Puts both hands on the rail, however the body stands.
			 */
			void HoldRail(FPoseBuilder& Pose) const
			{
				for (int32 Side = 0; Side < 2; ++Side)
				{
					AimHand(Pose, Side, OnRail(Side));
				}
			}

			/**
			 * Elbows bent by the ribs, fists loosely before the chest as in a press of people, rising and falling with
			 * the body.
			 */
			FHandAim Bent(const FPoseBuilder& Pose, const int32 Side, const double Dip) const
			{
				const FVector From = Shoulder(Pose, Side);

				return {.Target = From - Axes.Up * (0.34 + 0.06 * Dip) * ArmLength + Axes.Forward * 0.48 * ArmLength - Out(Side) * 0.08 * ArmLength,
					.Pole = From - Axes.Up * 1.0 * ArmLength + Axes.Forward * 0.2 * ArmLength + Out(Side) * 0.37 * ArmLength,
					.Fingers = Axes.Up + 0.35 * Axes.Forward - 0.2 * Out(Side),
					.Palm = -Out(Side),
					.Grip = {.Curl = 38.0 + 6.0 * Dip, .Roll = 3.0, .Thumb = 22.0}};
			}

			/**
			 * Both hands high over the head's own column, pumping up on the beat, the elbows before the ears.
			 */
			FHandAim HandsHigh(const FPoseBuilder& Pose, const int32 Side, const double Pump) const
			{
				const FVector From = Shoulder(Pose, Side);

				return {.Target = From + Axes.Up * (0.76 + 0.12 * Pump) * ArmLength + Axes.Forward * (0.14 + 0.05 * Pump) * ArmLength + Out(Side) * 0.02 * ArmLength,
					.Pole = From + Axes.Up * 0.4 * ArmLength + Out(Side) * 0.18 * ArmLength + Axes.Forward * 0.9 * ArmLength,
					.Fingers = Axes.Up + 0.05 * Axes.Forward,
					.Palm = Axes.Forward,
					.Grip = Side == 0 ? FGrip{.Curl = -14.0 + 8.0 * Pump, .Roll = 2.0, .Spread = 7.0, .Thumb = -10.0} : FGrip{.Curl = -9.0 + 9.0 * Pump, .Roll = 4.0, .Spread = 5.0, .Thumb = -4.0}};
			}

			/**
			 * One fist punched into the air on the beat, from beside the brow to a straight arm.
			 */
			FHandAim Punching(const FPoseBuilder& Pose, const int32 Side, const double Pump) const
			{
				const FVector From = Shoulder(Pose, Side);

				return {.Target = From + Axes.Up * (0.52 + 0.4 * Pump) * ArmLength + Axes.Forward * (0.24 - 0.06 * Pump) * ArmLength + Out(Side) * 0.03 * ArmLength,
					.Pole = From + Out(Side) * 0.18 * ArmLength + Axes.Forward * 0.9 * ArmLength,
					.Fingers = Axes.Up + 0.1 * Axes.Forward,
					.Palm = Axes.Forward - 0.4 * Out(Side),
					.Grip = {.Curl = 58.0, .Roll = 2.0, .Thumb = 34.0}};
			}

			/**
			 * Clapping before the chin: the hands meet on the beat, the elbows down.
			 */
			FHandAim Clapping(const FPoseBuilder& Pose, const int32 Side, const double Phase) const
			{
				const FVector Middle = 0.5 * (Shoulder(Pose, 0) + Shoulder(Pose, 1));
				const double Gap = 2.0 + 18.0 * (1.0 - OnBeat(Phase));

				return {.Target = Middle - Axes.Up * 0.02 * ArmLength + Axes.Forward * 0.44 * ArmLength + Out(Side) * (0.5 * Gap + 3.0),
					.Pole = Shoulder(Pose, Side) - Axes.Up * 1.0 * ArmLength + Axes.Forward * 0.1 * ArmLength + Out(Side) * 0.6 * ArmLength,
					.Fingers = Axes.Up + 0.2 * Axes.Forward,
					.Palm = -Out(Side),
					.Grip = {.Curl = -10.0, .Roll = 2.0, .Spread = 2.0, .Thumb = -4.0}};
			}

			/**
			 * Clapping over the head, the arms all but straight.
			 */
			FHandAim ClappingHigh(const FPoseBuilder& Pose, const int32 Side, const double Phase) const
			{
				const FVector Middle = 0.5 * (Shoulder(Pose, 0) + Shoulder(Pose, 1));
				const double Gap = 2.0 + 26.0 * (1.0 - OnBeat(Phase));

				return {.Target = Middle + Axes.Up * (0.86 - 0.03 * OnBeat(Phase)) * ArmLength + Axes.Forward * 0.24 * ArmLength + Out(Side) * (0.5 * Gap + 3.0),
					.Pole = Shoulder(Pose, Side) + Axes.Up * 0.3 * ArmLength + Out(Side) * 0.25 * ArmLength + Axes.Forward * 0.9 * ArmLength,
					.Fingers = Axes.Up + 0.15 * Axes.Forward,
					.Palm = -Out(Side),
					.Grip = {.Curl = -10.0, .Roll = 2.0, .Spread = 2.0, .Thumb = -4.0}};
			}

			/**
			 * Both arms thrown up and wide, waving together from side to side over a bar: for whoever has the room.
			 */
			FHandAim Cheering(const FPoseBuilder& Pose, const int32 Side, const double Beat) const
			{
				const FVector From = Shoulder(Pose, Side);
				const double Wave = 0.08 * FMath::Sin(UE_TWO_PI * Beat / 4.0);

				return {.Target = From + Axes.Up * 0.84 * ArmLength + Out(Side) * 0.16 * ArmLength + Axes.Left * Wave * ArmLength + Axes.Forward * 0.1 * ArmLength,
					.Pole = From + Axes.Up * 0.3 * ArmLength + Out(Side) * 0.35 * ArmLength + Axes.Forward * 0.8 * ArmLength,
					.Fingers = Axes.Up + 0.25 * Out(Side),
					.Palm = Axes.Forward,
					.Grip = {.Curl = -12.0, .Roll = 1.5, .Spread = 8.0, .Thumb = -12.0}};
			}

			/**
			 * The right hand holding a phone up before the face, its screen toward the eyes, steady but for a slow
			 * drift, the elbow down by the ribs.
			 */
			FHandAim Filming(const FPoseBuilder& Pose, const double Beat) const
			{
				const FVector From = Shoulder(Pose, 1);
				const double Drift = FMath::Sin(UE_TWO_PI * Beat / 8.0);

				return {.Target = From + Axes.Up * (0.26 + 0.02 * Drift) * ArmLength + Axes.Forward * 0.56 * ArmLength - Out(1) * (0.18 + 0.02 * Drift) * ArmLength,
					.Pole = From - Axes.Up * 1.0 * ArmLength + Out(1) * 0.12 * ArmLength,
					.Fingers = Axes.Up,
					.Palm = -Axes.Forward,
					.Grip = {.Curl = 14.0, .Roll = 4.0, .Spread = 3.0, .Thumb = 16.0}};
			}

			/**
			 * The phone held up over the heads before it, the arm all but straight.
			 */
			FHandAim FilmingHigh(const FPoseBuilder& Pose, const double Beat) const
			{
				const FVector From = Shoulder(Pose, 1);
				const double Drift = FMath::Sin(UE_TWO_PI * Beat / 8.0);

				return {.Target = From + Axes.Up * (0.82 + 0.02 * Drift) * ArmLength + Axes.Forward * 0.26 * ArmLength - Out(1) * (0.1 + 0.02 * Drift) * ArmLength,
					.Pole = From + Axes.Up * 0.2 * ArmLength + Out(1) * 0.18 * ArmLength + Axes.Forward * 0.9 * ArmLength,
					.Fingers = Axes.Up - 0.12 * Axes.Forward,
					.Palm = -Axes.Forward - 0.12 * Axes.Up,
					.Grip = {.Curl = 14.0, .Roll = 4.0, .Spread = 3.0, .Thumb = 16.0}};
			}

			/**
			 * How far a raise has come at a beat of its clip, 0 to 1: up over the first beat, down again over the
			 * second.
			 */
			static double Raised(const double Beat)
			{
				return Beat <= 1.0 ? Beat : 2.0 - Beat;
			}

			/**
			 * A hand on its way to over the head: from before the chest straight up through a place before the face,
			 * from the hip in a bow before the belly and the chest. The elbow goes from where the arm leaves it past
			 * the ribs and then up before the ear, never through the trunk nor far out from it.
			 */
			FHandAim Raising(const FHandAim& Low, const FHandAim& High, const FVector& From, const double Share) const
			{
				const FVector Beside = Axes.Left * FMath::Sign(FVector::DotProduct(From, Axes.Left));

				/**
				 * A place off the shoulder, in lengths of the arm: out, ahead and up.
				 */
				const auto Off = [&](const double Aside, const double Ahead, const double Above) {
					return From + (Beside * Aside + Axes.Forward * Ahead + Axes.Up * Above) * ArmLength;
				};
				const bool bIsFromHip = FVector::DotProduct(Low.Target - From, Axes.Up) < -0.6 * ArmLength;
				const FVector Past = bIsFromHip ? Off(0.05, 0.7, -0.1) : Off(-0.03, 0.36, 0.24);
				const FVector Leaves = bIsFromHip ? Off(0.13, -0.07, -0.47) : Off(0.2, 0.09, -0.44);
				const FVector Ribs = Off(0.165, 0.075, -0.435);
				// Where the elbow ends: before the ear, or still low before the ribs for a hand that stays before the
				// face.
				const bool bEndsLow = FVector::DotProduct(High.Target - From, Axes.Up) < 0.5 * ArmLength;
				const FVector Ear = bEndsLow ? Off(-0.02, 0.44, -0.2) : Off(0.055, 0.35, 0.34);
				// The share of the way at which the elbow passes the ribs.
				constexpr double AtRibs = 0.45;
				const double Before = 1.0 - Share;
				FHandAim Aim = Share < 0.5 ? Low : High;
				Aim.Target = Before * Before * Low.Target + 2.0 * Share * Before * Past + Share * Share * High.Target;
				Aim.Pole = Share < AtRibs ? FMath::Lerp(Leaves, Ribs, FMath::SmoothStep(0.0, AtRibs, Share)) : FMath::Lerp(Ribs, Ear, FMath::SmoothStep(AtRibs, 1.0, Share));
				Aim.Fingers = FMath::Lerp(Low.Fingers.GetSafeNormal(), High.Fingers.GetSafeNormal(), Share);
				Aim.Palm = FMath::Lerp(Low.Palm.GetSafeNormal(), High.Palm.GetSafeNormal(), Share);
				Aim.Grip = {.Curl = FMath::Lerp(Low.Grip.Curl, High.Grip.Curl, Share),
					.Roll = FMath::Lerp(Low.Grip.Roll, High.Grip.Roll, Share),
					.Spread = FMath::Lerp(Low.Grip.Spread, High.Grip.Spread, Share),
					.Thumb = FMath::Lerp(Low.Grip.Thumb, High.Grip.Thumb, Share),
					.ThumbLift = FMath::Lerp(Low.Grip.ThumbLift, High.Grip.ThumbLift, Share)};

				return Aim;
			}

			/**
			 * Brings a hand to its aim: the arm's chain reaches the target, the hand turns to the fingers' and palm's
			 * directions. It starts from the arm hanging, so that the engine, which blends two poses joint by joint,
			 * takes an arm from any of them to another by bending its elbow, and not through the trunk.
			 */
			void AimHand(FPoseBuilder& Pose, const int32 Side, const FHandAim& Aim) const
			{
				const FHandAim Loose = Hanging(Pose, Side, 0.0);
				Pose.Reach(Rig.UpperArm[Side], Rig.LowerArm[Side], Rig.Hand[Side], Loose.Target, Loose.Pole);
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
			{EPerihelionCrowdMotion::Bounce, TEXT("Bounce"), 8, false},
			{EPerihelionCrowdMotion::Jump, TEXT("Jump"), 8, false},
			{EPerihelionCrowdMotion::HandsUp, TEXT("HandsUp"), 4, true},
			{EPerihelionCrowdMotion::FistUp, TEXT("FistUp"), 8, true},
			{EPerihelionCrowdMotion::Clap, TEXT("Clap"), 2, true},
			{EPerihelionCrowdMotion::ClapHigh, TEXT("ClapHigh"), 2, true},
			{EPerihelionCrowdMotion::Cheer, TEXT("Cheer"), 4, true},
			{EPerihelionCrowdMotion::PhoneUp, TEXT("PhoneUp"), 8, true},
			{EPerihelionCrowdMotion::PhoneHigh, TEXT("PhoneHigh"), 8, true},
			{EPerihelionCrowdMotion::RaiseBoth, TEXT("RaiseBoth"), 2, true},
			{EPerihelionCrowdMotion::RaiseOne, TEXT("RaiseOne"), 2, true},
			{EPerihelionCrowdMotion::RaisePhone, TEXT("RaisePhone"), 2, true},
			{EPerihelionCrowdMotion::LiftPhone, TEXT("LiftPhone"), 2, true},
			{EPerihelionCrowdMotion::HoldRail, TEXT("HoldRail"), 8, false},
			{EPerihelionCrowdMotion::BounceAtRail, TEXT("BounceAtRail"), 8, false},
			{EPerihelionCrowdMotion::RaiseFromRail, TEXT("RaiseFromRail"), 2, true},
		};
		static_assert(UE_ARRAY_COUNT(Clips) == PerihelionCrowdMotionCount);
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
