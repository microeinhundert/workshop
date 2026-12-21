#include "Engine/Texture2D.h"
#include "MaterialEditingLibrary.h"
#include "Materials/Material.h"
#include "Materials/MaterialExpressionTextureObjectParameter.h"
#include "Math/RandomStream.h"

#include "FixtureOptics.h"
#include "Kernel/GeneratorContext.h"
#include "Kernel/GeneratorStep.h"
#include "Kernel/MaterialAssetWriter.h"
#include "StageAssets.h"
#include "Surfaces/TextureBaker.h"

namespace Perihelion::FixtureOpticsAssets
{
	namespace
	{
		using namespace FixtureOptics;

		/** A sum of plane waves of random directions, wavelengths and phases: smooth noise of mean 0 and spread about 0.5, whose level lines wander as tangled curves. */
		struct FWaves
		{
			TArray<FVector2D> Directions;
			TArray<double> Phases;

			FWaves(const int32 Seed, const int32 Count, const double Lowest, const double Highest)
			{
				const FRandomStream Stream(Seed);

				for (int32 Wave = 0; Wave < Count; ++Wave)
				{
					const double Angle = Stream.FRandRange(0.0, UE_DOUBLE_PI);
					Directions.Add(FVector2D(FMath::Cos(Angle), FMath::Sin(Angle)) * Stream.FRandRange(Lowest, Highest));
					Phases.Add(Stream.FRandRange(0.0, UE_DOUBLE_TWO_PI));
				}
			}

			double At(const FVector2D& Point) const
			{
				double Sum = 0.0;

				for (int32 Wave = 0; Wave < Directions.Num(); ++Wave)
				{
					Sum += FMath::Sin((Point | Directions[Wave]) + Phases[Wave]);
				}

				return Sum / FMath::Sqrt(static_cast<double>(Directions.Num()));
			}
		};

		/** A hash of a lattice point and a seed, in [0, 1). */
		double Hash(const int32 X, const int32 Y, const int32 Seed)
		{
			return (HashCombineFast(HashCombineFast(GetTypeHash(X), GetTypeHash(Y)), GetTypeHash(Seed)) & 0xFFFFFFu) / static_cast<double>(0x1000000u);
		}

		/** Value noise on a lattice of a pitch: the lattice's hashes, smoothly interpolated, in [0, 1). */
		double ValueNoise(const FVector2D& Point, const double Pitch, const int32 Seed)
		{
			const FVector2D Scaled = Point / Pitch;
			const int32 X = FMath::FloorToInt32(Scaled.X);
			const int32 Y = FMath::FloorToInt32(Scaled.Y);
			const double U = FMath::SmoothStep(0.0, 1.0, Scaled.X - X);
			const double V = FMath::SmoothStep(0.0, 1.0, Scaled.Y - Y);
			return FMath::Lerp(FMath::Lerp(Hash(X, Y, Seed), Hash(X + 1, Y, Seed), U), FMath::Lerp(Hash(X, Y + 1, Seed), Hash(X + 1, Y + 1, Seed), U), V);
		}

		/** An ellipse cut in a gobo: its centre, its semi-axes and its angle. */
		struct FEllipse
		{
			FVector2D Centre;
			FVector2D Axes;
			double Radians = 0.0;
		};

		/**
		 * The twelve gobos, each a transmission at a point of its disc in gate radii: the rotating wheel's Tangle, Slashes, Leaves, Grain, Shards and Water glass, then the static wheel's Three
		 * rings, Dash ring, Dots, Blades, Stars and Gravel (`FFixturePersonality`'s names). Each is drawn from code and a fixed seed, in the manner of its namesake in a high-end profile's wheels:
		 * etched metal (open or closed) but for the water glass, a dichroic glass that passes between a quarter and all.
		 */
		class FGobos
		{
		public:
			FGobos() : Tangle(4101, 9, 3.0, 7.0), Water(4106, 12, 2.0, 6.0)
			{
				const FRandomStream LeafStream(4103);

				for (int32 Leaf = 0; Leaf < 38; ++Leaf)
				{
					const double Radius = FMath::Sqrt(LeafStream.FRand()) * 0.95;
					const double Angle = LeafStream.FRandRange(0.0, UE_DOUBLE_TWO_PI);
					Leaves.Add({FVector2D(FMath::Cos(Angle), FMath::Sin(Angle)) * Radius, FVector2D(LeafStream.FRandRange(0.09, 0.2), LeafStream.FRandRange(0.035, 0.065)), LeafStream.FRandRange(0.0, UE_DOUBLE_PI)});
				}

				const FRandomStream ShardStream(4105);

				for (int32 Shard = 0; Shard < 26; ++Shard)
				{
					Shards.Add(FVector2D(ShardStream.FRandRange(-1.1, 1.1), ShardStream.FRandRange(-1.1, 1.1)));
				}

				const FRandomStream StarStream(4111);

				for (int32 Star = 0; Star < 22; ++Star)
				{
					const double Radius = FMath::Sqrt(StarStream.FRand()) * 0.9;
					const double Angle = StarStream.FRandRange(0.0, UE_DOUBLE_TWO_PI);
					Stars.Add({FVector2D(FMath::Cos(Angle), FMath::Sin(Angle)) * Radius, FVector2D(StarStream.FRandRange(0.05, 0.12), 0.0), StarStream.FRandRange(0.0, UE_DOUBLE_TWO_PI)});
				}
			}

			/** The transmission of a gobo (its tile in `GoboTexture`) at a point of its disc, gate radii: 0 past its aperture. */
			double At(const int32 Tile, const FVector2D& Point) const
			{
				const double Radius = Point.Size();

				if (Radius > GoboAperture)
				{
					return 0.0;
				}

				const double Angle = FMath::Atan2(Point.Y, Point.X);
				const auto Open = [](const bool bIsOpen) {
					return bIsOpen ? 1.0 : 0.0;
				};

				switch (Tile)
				{
					case 0:
						// Tangle: the level lines of smooth noise, a web of wandering open lines.
						return Open(FMath::Abs(Tangle.At(Point)) < 0.07);

					case 1:
					{
						// Slashes: rows of open bars of random lengths, leaning across the gate.
						const FVector2D Turned = Point.GetRotated(35.0);
						const int32 Row = FMath::FloorToInt32(Turned.Y / 0.17);
						const double InRow = Turned.Y / 0.17 - Row;
						const double From = Hash(Row, 0, 4102) * 1.4 - 1.2;
						const double To = From + 0.4 + Hash(Row, 1, 4102) * 1.2;
						return Open(InRow > 0.22 && InRow < 0.72 && Turned.X > From && Turned.X < To);
					}

					case 2:
						// Leaves: open leaves strewn over the gate.
						return Open(Leaves.ContainsByPredicate([&Point](const FEllipse& Leaf) {
							const FVector2D Local = (Point - Leaf.Centre).GetRotated(-FMath::RadiansToDegrees(Leaf.Radians));
							return FMath::Square(Local.X / Leaf.Axes.X) + FMath::Square(Local.Y / Leaf.Axes.Y) < 1.0;
						}));

					case 3:
						// Grain: a fine speckle of open flecks.
						return Open(ValueNoise(Point, 0.045, 4104) > 0.6);

					case 4:
					{
						// Shards: broken glass, open cells between dark seams.
						double Nearest = TNumericLimits<double>::Max();
						double Next = TNumericLimits<double>::Max();

						for (const FVector2D& Shard : Shards)
						{
							const double Distance = FVector2D::Distance(Point, Shard);
							Next = Distance < Nearest ? Nearest : FMath::Min(Next, Distance);
							Nearest = FMath::Min(Nearest, Distance);
						}

						return Open(Next - Nearest > 0.045);
					}

					case 5:
						// Water glass: rippled glass that passes between a quarter and all.
						return FMath::Clamp(0.62 + 0.38 * Water.At(Point * 1.4), 0.25, 1.0);

					case 6:
						// Three rings.
						return Open((Radius > 0.14 && Radius < 0.26) || (Radius > 0.46 && Radius < 0.58) || (Radius > 0.78 && Radius < 0.92));

					case 7:
						// Dash ring: a ring broken into eighteen dashes.
						return Open(Radius > 0.62 && Radius < 0.84 && FMath::Frac(Angle * 18.0 / UE_DOUBLE_TWO_PI) < 0.62);

					case 8:
					{
						// Dots: round holes on a hexagonal lattice.
						constexpr double Pitch = 0.22;
						const double Row = FMath::RoundToDouble(Point.Y / (Pitch * 0.866));
						const double Shift = FMath::Fmod(FMath::Abs(Row), 2.0) * Pitch * 0.5;
						const double Column = FMath::RoundToDouble((Point.X - Shift) / Pitch);
						const FVector2D Centre(Column * Pitch + Shift, Row * Pitch * 0.866);
						return Open(FVector2D::Distance(Point, Centre) < 0.075 && Radius < 0.98);
					}

					case 9:
						// Blades: nine open wedges round a closed hub.
						return Open(Radius > 0.12 && FMath::Frac(Angle * 9.0 / UE_DOUBLE_TWO_PI) < 0.45);

					case 10:
						// Stars: five-pointed stars strewn over the gate.
						return Open(Stars.ContainsByPredicate([&Point](const FEllipse& Star) {
							const FVector2D Local = Point - Star.Centre;
							const double Arm = FMath::Pow(FMath::Abs(FMath::Cos(2.5 * (FMath::Atan2(Local.Y, Local.X) - Star.Radians))), 4.0);
							return Local.Size() < Star.Axes.X * (0.4 + 0.6 * Arm);
						}));

					case 11:
						// Gravel: coarse open blobs.
						return Open(0.65 * ValueNoise(Point, 0.2, 4112) + 0.35 * ValueNoise(Point, 0.08, 4113) > 0.55);

					default:
						return 1.0;
				}
			}

		private:
			FWaves Tangle;
			FWaves Water;
			TArray<FEllipse> Leaves;
			TArray<FVector2D> Shards;
			TArray<FEllipse> Stars;
		};

		/** The gobos' texture's pattern: each gobo in its tile, its disc filling the tile's `GoboTileReach`. */
		FTexturePattern GobosPattern()
		{
			const TSharedRef<const FGobos> Gobos = MakeShared<const FGobos>();
			FTexturePattern Pattern;
			Pattern.Name = GoboTexture;
			Pattern.Width = GoboAtlasTiles * GoboTileTexels;
			Pattern.Height = GoboAtlasTiles * GoboTileTexels;
			Pattern.Content = ETextureContent::Mask;
			Pattern.Supersampling = 3;
			Pattern.Value = [Gobos](const FVector2D Point) {
				const FVector2D Scaled = Point * GoboAtlasTiles;
				const int32 Column = FMath::Clamp(FMath::FloorToInt32(Scaled.X), 0, GoboAtlasTiles - 1);
				const int32 Row = FMath::Clamp(FMath::FloorToInt32(Scaled.Y), 0, GoboAtlasTiles - 1);
				const FVector2D InTile = Scaled - FVector2D(Column, Row);
				const FVector2D Disc = FVector2D(InTile.X - 0.5, 0.5 - InTile.Y) * 2.0 * GoboTileReach;
				return FLinearColor(static_cast<float>(Gobos->At(Row * GoboAtlasTiles + Column, Disc)), 0.0f, 0.0f, 1.0f);
			};
			return Pattern;
		}

		/** The animation wheel's pattern over its angle (across) and its radius (down, hub to rim): open spiral slots, broken by a wave, round a closed hub. */
		FTexturePattern AnimationPattern()
		{
			FTexturePattern Pattern;
			Pattern.Name = AnimationTexture;
			Pattern.Width = AnimationTexelsRound;
			Pattern.Height = AnimationTexelsOut;
			Pattern.Content = ETextureContent::Mask;
			Pattern.Supersampling = 3;
			Pattern.Value = [](const FVector2D Point) {
				const double Round = Point.X;
				const double Out = Point.Y;
				const double Slot = FMath::Frac(14.0 * Round + 2.2 * Out + 0.05 * FMath::Sin(UE_DOUBLE_TWO_PI * (5.0 * Round + 3.0 * Out)));
				const bool bIsOpen = Out > 0.25 && Slot < 0.42;
				return FLinearColor(bIsOpen ? 1.0f : 0.0f, 0.0f, 0.0f, 1.0f);
			};
			return Pattern;
		}

		/** The blank that stands for the images' atlas until the rig sets it: black, linear. */
		FTexturePattern BlankPattern()
		{
			FTexturePattern Pattern;
			Pattern.Name = BlankImages;
			Pattern.Width = 4;
			Pattern.Height = 4;
			Pattern.Content = ETextureContent::Masks;
			Pattern.Supersampling = 1;
			Pattern.Value = [](const FVector2D) {
				return FLinearColor::Black;
			};
			return Pattern;
		}

		/** A texture object parameter for the images' atlas, the blank its default. */
		FGraphValue ImagesObject(FMaterialGraph& Graph, UTexture& Blank)
		{
			UMaterialExpressionTextureObjectParameter* const Images = Cast<UMaterialExpressionTextureObjectParameter>(UMaterialEditingLibrary::CreateMaterialExpression(&Graph.GetMaterial(), UMaterialExpressionTextureObjectParameter::StaticClass()));
			Images->ParameterName = ImagesParameter;
			Images->Texture = &Blank;
			Images->SamplerType = SAMPLERTYPE_LinearColor;
			return FGraphValue{.Graph = &Graph, .Expression = Images};
		}

		/** The image material: one head's image over its tile (`StageOpticsImage`), from its vector parameters. */
		TValueOrError<void, FString> BuildImage(FMaterialGraph& Graph, UTexture& Gobos, UTexture& Wheel)
		{
			TArray<TPair<FName, FGraphValue>> Inputs = {{TEXT("UV"), Graph.TextureCoordinate(0)}, {TEXT("Gobos"), Graph.TextureObject(Gobos)}, {TEXT("Wheel"), Graph.TextureObject(Wheel)}};

			for (const TCHAR* const Name : ImageVectorNames())
			{
				Inputs.Add({Name, Graph.Colour(Name, FLinearColor::Black)});
			}

			const TCHAR* const Body = TEXT(R"(
				float3 Blades[4] = {Blade0, Blade1, Blade2, Blade3};
				return StageOpticsImage(UV, Field, NearColour, FarColour, Rotating, Static, Animation, Prism, Blades, Gobos, GobosSampler, Wheel, WheelSampler);
			)");
			Graph.Connect(MP_EmissiveColor, Graph.Custom(TEXT("Image"), CMOT_Float3, Body, Inputs, {TEXT("StageOptics.ush")}));
			return MakeValue();
		}

		/**
		 * The light function: the head's tile read at the pool's defocus, mixed with its frosted read, each band a share of the light's own colour (`EnvelopeParameter`), which the light carries:
		 * the engine's colour atlas (`r.LightFunctionAtlas.Format=1`) holds shares from 0 to 1, and an element of the train only ever takes light, so no band of the image passes its light's. The
		 * atlas hands a spot light's function its position in the cone as its texture coordinate, up the light's z axis (the gate's top) across and its y axis (the image's right) down.
		 */
		TValueOrError<void, FString> BuildLightFunction(FMaterialGraph& Graph, UTexture& Blank)
		{
			UMaterial& Material = Graph.GetMaterial();
			// The texture coordinate it reads makes the translator take it for one that moves its coordinates and keep it out of the light function atlas, which would light the head
			// unshaped (`HLSLMaterialTranslator.cpp`); the coordinate is the slot's own, so it draws there as it is.
			Material.bForceCompatibleWithLightFunctionAtlas = true;

			const TPair<FName, FGraphValue> Inputs[] = {
				{TEXT("UV"), Graph.TextureCoordinate(0)},
				{TEXT("Images"), ImagesObject(Graph, Blank)},
				{TEXT("Tile"), Graph.Scalar(TileParameter, 0.0f)},
				{TEXT("PoolBlur"), Graph.Scalar(PoolBlurParameter, 0.0f)},
				{TEXT("Frost"), Graph.Colour(FrostParameter, FLinearColor::Black)},
				{TEXT("Envelope"), Graph.Colour(EnvelopeParameter, FLinearColor::White)},
			};
			const TCHAR* const Body = TEXT(R"(
				const float2 Field = float2(UV.y, UV.x) * 2.0 - 1.0;
				const float3 Sharp = StageOpticsTile(Images, ImagesSampler, Tile, Field, PoolBlur);
				const float3 Seen = Frost.x > 0.0 ? lerp(Sharp, StageOpticsTile(Images, ImagesSampler, Tile, Field, max(PoolBlur, Frost.y)), Frost.x) : Sharp;
				return saturate(Seen / max(Envelope, 1e-4));
			)");
			Graph.Connect(MP_EmissiveColor, Graph.Custom(TEXT("Projection"), CMOT_Float3, Body, Inputs, {TEXT("StageOptics.ush")}));
			return MakeValue();
		}

		TValueOrError<void, FString> Write(FGeneratorContext& Context)
		{
			TArray<UTexture2D*> Baked;

			for (const FTexturePattern& Pattern : {GobosPattern(), AnimationPattern(), BlankPattern()})
			{
				TValueOrError<UTexture2D*, FString> Texture = TextureBaker::Bake(Context, Pattern);

				if (Texture.HasError())
				{
					return MakeError(Texture.StealError());
				}

				Baked.Add(Texture.GetValue());
			}

			const FMaterialSettings ImageSettings = {.Domain = MD_Surface, .Blend = BLEND_Opaque, .ShadingModel = MSM_Unlit};
			const TValueOrError<UMaterial*, FString> Image = MaterialAssetWriter::WriteGraphMaterial(Context, ImageMaterial, ImageSettings, [&Baked](FMaterialGraph& Graph) {
				return BuildImage(Graph, *Baked[0], *Baked[1]);
			});

			if (Image.HasError())
			{
				return MakeError(Image.GetError());
			}

			const FMaterialSettings ProjectionSettings = {.Domain = MD_LightFunction, .Blend = BLEND_Opaque, .ShadingModel = MSM_Unlit};
			const TValueOrError<UMaterial*, FString> Projection = MaterialAssetWriter::WriteGraphMaterial(Context, LightFunctionMaterial, ProjectionSettings, [&Baked](FMaterialGraph& Graph) {
				return BuildLightFunction(Graph, *Baked[2]);
			});

			if (Projection.HasError())
			{
				return MakeError(Projection.GetError());
			}

			return MaterialAssetWriter::Compile(TArray<UMaterialInterface*>{Image.GetValue(), Projection.GetValue()});
		}
	}
}

// The moving heads' optics: the gobos and the animation wheel baked from their designs, the material that draws a head's image and the light function that projects it.
PERIHELION_GENERATOR_STEP(FixtureOptics, Perihelion::StepOrder::Textures)
{
	return Perihelion::FixtureOpticsAssets::Write(Context);
}
