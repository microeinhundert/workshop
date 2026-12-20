#include "Misc/AutomationTest.h"

#include "Kernel/CatmullRomCurve3.h"
#include "Kernel/Shape2d.h"
#include "Kernel/ThreePrimitives.h"
#include "Tests/OriginalGolden.h"

#if WITH_DEV_AUTOMATION_TESTS

// Each case's numbers are what three.js r179 (the bundle on line 10 of reference/Perihelion.html, decoded and imported in Node) gives for the three.js call its name gives, or the original's
// `bevel` (line 234) for a bevel; OriginalGolden.h defines the signatures.
BEGIN_DEFINE_SPEC(FThreePrimitivesSpec, "Perihelion.ThreePrimitives", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

/** The profile of the original's knob lathe, (radius, y) in metres. */
TArray<FVector2D> Profile() const
{
	return {{0.001, -0.278}, {0.108, -0.278}, {0.149, -0.258}, {0.179, -0.201}, {0.193, -0.111}, {0.197, -0.012}, {0.183, 0.051}, {0.168, 0.082}, {0.168, 0.214}, {0.184, 0.234}, {0.184, 0.281}, {0.17, 0.302}, {0.146, 0.302}, {0.142, 0.268}, {0.001, 0.268}};
}

/** The points of the original's lamp spline. */
TArray<FVector2D> SplineControlPoints() const
{
	return {{0.075, -0.28}, {0.127, -0.276}, {0.162, -0.253}, {0.178, -0.214}, {0.186, -0.154}, {0.19, -0.054}, {0.192, -0.01}, {0.184, 0.04}, {0.159, 0.088}, {0.16, 0.155}, {0.166, 0.212}, {0.181, 0.239}, {0.182, 0.271}, {0.176, 0.291}, {0.164, 0.3},
		{0.142, 0.3}, {0.139, 0.288}, {0.14, 0.256}};
}

/** The outline of the original's fork arm (line 336). */
Perihelion::FShape2d ArmShape() const
{
	Perihelion::FShape2d Shape;
	Shape.MoveTo(-0.128, -0.31);
	Shape.QuadraticCurveTo(-0.13, -0.26, -0.102, -0.17);
	Shape.LineTo(-0.093, 0.025);
	Shape.BezierCurveTo(-0.075, 0.145, 0.076, 0.145, 0.097, 0.025);
	Shape.LineTo(0.11, -0.19);
	Shape.QuadraticCurveTo(0.144, -0.31, 0.088, -0.312);
	Shape.ClosePath();

	return Shape;
}

END_DEFINE_SPEC(FThreePrimitivesSpec)

void FThreePrimitivesSpec::Define()
{
	using Perihelion::OriginalGolden::FGolden;
	using Perihelion::OriginalGolden::Test;
	namespace Three = Perihelion::ThreePrimitives;

	Describe(TEXT("Box"), [this]() {
		It(TEXT("matches new BoxGeometry()"), [this]() {
			Test(*this, Three::Box(),
				FGolden{.VertexCount = 24,
					.IndexCount = 36,
					.Groups = {{0, 6, 0}, {6, 6, 1}, {12, 6, 2}, {18, 6, 3}, {24, 6, 4}, {30, 6, 5}},
					.Min = FVector(-0.5, -0.5, -0.5),
					.Max = FVector(0.5, 0.5, 0.5),
					.Indices = 1246,
					.Positions = 15.0,
					.Normals = 2.0,
					.TextureCoordinates = 138.0,
					.Samples = {
						{0, FVector(0.5, 0.5, 0.5), FVector(1.0, 0.0, 0.0), FVector2D(0.0, 1.0)}, {12, FVector(-0.5, -0.5, 0.5), FVector(0.0, -1.0, 0.0), FVector2D(0.0, 1.0)}, {23, FVector(-0.5, -0.5, -0.5), FVector(0.0, 0.0, -1.0), FVector2D(1.0, 0.0)}}});
		});

		It(TEXT("matches new BoxGeometry(2, 3, 4, 2, 3, 4)"), [this]() {
			Test(*this, Three::Box(2.0, 3.0, 4.0, 2, 3, 4),
				FGolden{.VertexCount = 94,
					.IndexCount = 312,
					.Groups = {{0, 72, 0}, {72, 72, 1}, {144, 48, 2}, {192, 48, 3}, {240, 36, 4}, {276, 36, 5}},
					.Min = FVector(-1.0, -1.5, -2.0),
					.Max = FVector(1.0, 1.5, 2.0),
					.Indices = 41642,
					.Positions = -86.0,
					.Normals = -15.0,
					.TextureCoordinates = 547.000004,
					.Samples = {
						{0, FVector(1.0, 1.5, 2.0), FVector(1.0, 0.0, 0.0), FVector2D(0.0, 1.0)}, {47, FVector(0.0, 1.5, 0.0), FVector(0.0, 1.0, 0.0), FVector2D(0.5, 0.5)}, {93, FVector(-1.0, -1.5, -2.0), FVector(0.0, 0.0, -1.0), FVector2D(1.0, 0.0)}}});
		});
	});

	Describe(TEXT("Bevel"), [this]() {
		It(TEXT("matches the original's bevel(.68, .148, .404, .054, 2)"), [this]() {
			Test(*this, Three::Bevel(0.68, 0.148, 0.404, 0.054, 2),
				FGolden{.VertexCount = 216,
					.IndexCount = 900,
					.Groups = {{0, 150, 0}, {150, 150, 1}, {300, 150, 2}, {450, 150, 3}, {600, 150, 4}, {750, 150, 5}},
					.Min = FVector(-0.340000004, -0.074000001, -0.202000007),
					.Max = FVector(0.340000004, 0.074000001, 0.202000007),
					.Indices = 290550,
					.Positions = 12.9539413,
					.Normals = 17.8507576,
					.TextureCoordinates = 1302.00002,
					.Samples = {{0, FVector(0.317176908, 0.0511769131, 0.179176912), FVector(0.577350259, 0.577350259, 0.577350259), FVector2D(0.0, 1.0)},
						{108, FVector(-0.317176908, -0.0511769131, 0.179176912), FVector(-0.577350259, -0.577350259, 0.577350259), FVector2D(0.0, 1.0)},
						{215, FVector(-0.317176908, -0.0511769131, -0.179176912), FVector(-0.577350259, -0.577350259, -0.577350259), FVector2D(1.0, 0.0)}}});
		});

		It(TEXT("matches the original's bevel(.016, .006, .107, .002, 1)"), [this]() {
			Test(*this, Three::Bevel(0.016, 0.006, 0.107, 0.002, 1),
				FGolden{.VertexCount = 96,
					.IndexCount = 324,
					.Groups = {{0, 54, 0}, {54, 54, 1}, {108, 54, 2}, {162, 54, 3}, {216, 54, 4}, {270, 54, 5}},
					.Min = FVector(-0.00800000038, -0.00300000003, -0.0535000004),
					.Max = FVector(0.00800000038, 0.00300000003, 0.0535000004),
					.Indices = 46175,
					.Positions = 2.49427176,
					.Normals = -2.11415797,
					.TextureCoordinates = 574.333342,
					.Samples = {{0, FVector(0.00715470081, 0.00215470046, 0.0526547022), FVector(0.577350318, 0.577350259, 0.577350259), FVector2D(0.0, 1.0)},
						{48, FVector(-0.00715470081, -0.00215470046, 0.0526547022), FVector(-0.577350318, -0.577350259, 0.577350259), FVector2D(0.0, 1.0)},
						{95, FVector(-0.00715470081, -0.00215470046, -0.0526547022), FVector(-0.577350318, -0.577350259, -0.577350259), FVector2D(1.0, 0.0)}}});
		});
	});

	Describe(TEXT("Cylinder"), [this]() {
		It(TEXT("matches new CylinderGeometry(.104, .104, .104, 24)"), [this]() {
			Test(*this, Three::Cylinder(0.104, 0.104, 0.104, 24),
				FGolden{.VertexCount = 148,
					.IndexCount = 288,
					.Groups = {{0, 144, 0}, {144, 72, 1}, {216, 72, 2}},
					.Min = FVector(-0.104000002, -0.0520000011, -0.104000002),
					.Max = FVector(0.104000002, 0.0520000011, 0.104000002),
					.Indices = 54645,
					.Positions = 4.9062644,
					.Normals = 14.1964569,
					.TextureCoordinates = 882.290582,
					.Samples = {{0, FVector(0.0, 0.0520000011, 0.104000002), FVector(0.0, 0.0, 1.0), FVector2D(0.0, 1.0)}, {74, FVector(0.0, 0.0520000011, 0.104000002), FVector(0.0, 1.0, 0.0), FVector2D(1.0, 0.5)},
						{147, FVector(-2.54726531e-17, -0.0520000011, 0.104000002), FVector(0.0, -1.0, 0.0), FVector2D(1.0, 0.5)}}});
		});

		It(TEXT("matches new CylinderGeometry(.02, .02, .5, 8, 1, true), open at both ends"), [this]() {
			Test(*this, Three::Cylinder(0.02, 0.02, 0.5, 8, 1, true),
				FGolden{.VertexCount = 18,
					.IndexCount = 48,
					.Groups = {{0, 48, 0}},
					.Min = FVector(-0.0199999996, -0.25, -0.0199999996),
					.Max = FVector(0.0199999996, 0.25, 0.0199999996),
					.Indices = 1217,
					.Positions = -2.36627416,
					.Normals = -18.3137083,
					.TextureCoordinates = 95.125,
					.Samples = {{0, FVector(0.0, 0.25, 0.0199999996), FVector(0.0, 0.0, 1.0), FVector2D(0.0, 1.0)}, {9, FVector(0.0, -0.25, 0.0199999996), FVector(0.0, 0.0, 1.0), FVector2D(0.0, 0.0)},
						{17, FVector(-4.89858716e-18, -0.25, 0.0199999996), FVector(-2.44929371e-16, 0.0, 1.0), FVector2D(1.0, 0.0)}}});
		});

		It(TEXT("matches new CylinderGeometry(.1, .2, .3, 5, 2, false, .3, 4), a cone cut to a part"), [this]() {
			Test(*this, Three::Cylinder(0.1, 0.2, 0.3, 5, 2, false, 0.3, 4.0),
				FGolden{.VertexCount = 40,
					.IndexCount = 90,
					.Groups = {{0, 60, 0}, {60, 15, 1}, {75, 15, 2}},
					.Min = FVector(-0.183233187, -0.150000006, -0.187291339),
					.Max = FVector(0.189260021, 0.150000006, 0.191067293),
					.Indices = 4185,
					.Positions = -3.63935311,
					.Normals = 29.3305063,
					.TextureCoordinates = 234.48282,
					.Samples = {{0, FVector(0.0295520201, 0.150000006, 0.0955336466), FVector(0.280355096, 0.316227764, 0.90631175), FVector2D(0.0, 1.0)}, {20, FVector(0.0, 0.150000006, 0.0), FVector(0.0, 1.0, 0.0), FVector2D(0.5, 0.5)},
						{39, FVector(-0.183233187, -0.150000006, -0.0801598355), FVector(0.0, -1.0, 0.0), FVector2D(0.299600422, 0.958082974)}}});
		});
	});

	Describe(TEXT("Sphere"), [this]() {
		It(TEXT("matches new SphereGeometry(1, 36, 10, 0, 2π, 0, π/2), an upper half"), [this]() {
			Test(*this, Three::Sphere(1.0, 36, 10, 0.0, UE_DOUBLE_TWO_PI, 0.0, UE_DOUBLE_HALF_PI),
				FGolden{.VertexCount = 407,
					.IndexCount = 2052,
					.Groups = {},
					.Min = FVector(-1.0, 6.12323426e-17, -1.0),
					.Max = FVector(1.0, 1.0, 1.0),
					.Indices = 1305112,
					.Positions = 1990.62794,
					.Normals = 1990.62794,
					.TextureCoordinates = 2434.53056,
					.Samples = {{0, FVector(0.0, 1.0, 0.0), FVector(0.0, 1.0, 0.0), FVector2D(0.013888889, 1.0)}, {203, FVector(0.707106769, 0.707106769, 8.6595606e-17), FVector(0.707106769, 0.707106769, 8.6595606e-17), FVector2D(0.5, 0.5)},
						{406, FVector(-1.0, 6.12323426e-17, -2.44929371e-16), FVector(-1.0, 6.12323426e-17, -2.44929371e-16), FVector2D(1.0, 0.0)}}});
		});

		It(TEXT("matches new SphereGeometry(.052, 32, 20)"), [this]() {
			Test(*this, Three::Sphere(0.052, 32, 20),
				FGolden{.VertexCount = 693,
					.IndexCount = 3648,
					.Groups = {},
					.Min = FVector(-0.0520000011, -0.0520000011, -0.0520000011),
					.Max = FVector(0.0520000011, 0.0520000011, 0.0520000011),
					.Indices = 3785930,
					.Positions = -3.50031858,
					.Normals = -67.3138183,
					.TextureCoordinates = 4149.44375,
					.Samples = {{0, FVector(0.0, 0.0520000011, 0.0), FVector(0.0, 1.0, 0.0), FVector2D(0.015625, 1.0)}, {346, FVector(0.0520000011, 3.18408163e-18, 6.36816327e-18), FVector(1.0, 6.12323426e-17, 1.22464685e-16), FVector2D(0.5, 0.5)},
						{692, FVector(-6.36816327e-18, -0.0520000011, -1.55975023e-33), FVector(-1.22464685e-16, -1.0, -2.99951951e-32), FVector2D(0.984375, 0.0)}}});
		});
	});

	Describe(TEXT("Torus"), [this]() {
		It(TEXT("matches new TorusGeometry(.168, .005, 6, 36)"), [this]() {
			Test(*this, Three::Torus(0.168, 0.005, 6, 36),
				FGolden{.VertexCount = 259,
					.IndexCount = 1296,
					.Groups = {},
					.Min = FVector(-0.172999993, -0.172999993, -0.00433012703),
					.Max = FVector(0.172999993, 0.172999993, 0.00433012703),
					.Indices = 501404,
					.Positions = 4.78128002,
					.Normals = 15.4560121,
					.TextureCoordinates = 1563.33334,
					.Samples = {{0, FVector(0.172999993, 0.0, 0.0), FVector(1.0, 0.0, 0.0), FVector2D(0.0, 0.0)}, {129, FVector(-0.163000003, 1.99617426e-17, 6.12323395e-19), FVector(1.0, -1.22464685e-16, 1.22464685e-16), FVector2D(0.5, 0.5)},
						{258, FVector(0.172999993, -4.23727802e-17, -1.22464679e-18), FVector(1.0, -2.44929371e-16, -2.44929371e-16), FVector2D(1.0, 1.0)}}});
		});

		It(TEXT("matches new TorusGeometry(.155, .015, 8, 36, π), half a ring"), [this]() {
			Test(*this, Three::Torus(0.155, 0.015, 8, 36, UE_DOUBLE_PI),
				FGolden{.VertexCount = 333,
					.IndexCount = 1728,
					.Groups = {},
					.Min = FVector(-0.170000002, 0.0, -0.0149999997),
					.Max = FVector(0.170000002, 0.170000002, 0.0149999997),
					.Indices = 860140,
					.Positions = 258.549398,
					.Normals = 183.372558,
					.TextureCoordinates = 1991.27778,
					.Samples = {{0, FVector(0.170000002, 0.0, 0.0), FVector(1.0, 0.0, 0.0), FVector2D(0.0, 0.0)}, {166, FVector(8.57252764e-18, 0.140000001, 1.83697024e-18), FVector(-6.12323426e-17, -1.0, 1.22464685e-16), FVector2D(0.5, 0.5)},
						{332, FVector(-0.170000002, 2.08189962e-17, -3.67394048e-18), FVector(-1.0, 1.22464685e-16, -2.44929371e-16), FVector2D(1.0, 1.0)}}});
		});
	});

	Describe(TEXT("Lathe"), [this]() {
		It(TEXT("matches new LatheGeometry(profile, 36), the last point's normal unnormalised as three.js leaves it"), [this]() {
			Test(*this, Three::Lathe(Profile(), 36),
				FGolden{.VertexCount = 555,
					.IndexCount = 3024,
					.Groups = {},
					.Min = FVector(-0.196999997, -0.277999997, -0.196999997),
					.Max = FVector(0.196999997, 0.301999986, 0.196999997),
					.Indices = 2512946,
					.Positions = 289.310553,
					.Normals = 86.0535744,
					.TextureCoordinates = 3328.97223,
					.Samples = {{0, FVector(0.0, -0.277999997, 0.00100000005), FVector(0.0, -1.0, 0.0), FVector2D(0.0, 0.0)}, {277, FVector(2.05740663e-17, 0.0820000023, -0.167999998), FVector(1.21949398e-16, 0.0916373432, -0.995792449), FVector2D(0.5, 0.5)},
						{554, FVector(-2.44929368e-19, 0.268000007, 0.00100000005), FVector(0.0, 0.141000003, 0.0), FVector2D(1.0, 1.0)}}});
		});

		It(TEXT("matches new LatheGeometry(new SplineCurve(points).getPoints(78), 88)"), [this]() {
			Test(*this, Three::Lathe(Three::SplinePoints(SplineControlPoints(), 78), 88),
				FGolden{.VertexCount = 7031,
					.IndexCount = 41184,
					.Groups = {},
					.Min = FVector(-0.192232475, -0.280000001, -0.192232475),
					.Max = FVector(0.192232475, 0.301294118, 0.192232475),
					.Indices = 434285283,
					.Positions = 4106.01867,
					.Normals = -155.947396,
					.TextureCoordinates = 42177.9859,
					.Samples = {{0, FVector(0.0, -0.280000001, 0.075000003), FVector(0.0, -0.99952513, 0.0308144968), FVector2D(0.0, 0.0)},
						{3515, FVector(1.92958407e-17, 0.120937496, -0.157562494), FVector(1.22342514e-16, -0.0446565971, -0.999002397), FVector2D(0.5, 0.5)},
						{7030, FVector(-3.42901105e-17, 0.256000012, 0.140000001), FVector(1.27683455e-18, -0.000225596988, -0.00521307252), FVector2D(1.0, 1.0)}}});
		});
	});

	Describe(TEXT("SplinePoints"), [this]() {
		It(TEXT("matches new SplineCurve(points).getPoints(78)"), [this]() {
			const TArray<FVector2D> Points = Three::SplinePoints(SplineControlPoints(), 78);

			TestEqual(TEXT("Points"), Points.Num(), 79);
			TestTrue(TEXT("Point 0"), Points[0].Equals(FVector2D(0.075, -0.28), 1e-9));
			TestTrue(TEXT("Point 39"), Points[39].Equals(FVector2D(0.1575625, 0.1209375), 1e-9));
			TestTrue(TEXT("Point 78"), Points[78].Equals(FVector2D(0.14, 0.256), 1e-9));
		});
	});

	Describe(TEXT("Tube"), [this]() {
		It(TEXT("matches new TubeGeometry(new CatmullRomCurve3(bracket), 22, .012, 8)"), [this]() {
			const Perihelion::FCatmullRomCurve3 Bracket({FVector(-0.24, -0.43, -0.19), FVector(-0.389, -0.334, -0.32), FVector(-0.497, -0.506, -0.29), FVector(-0.572, -0.609, -0.27), FVector(-0.93, -0.616, -0.287)});

			Test(*this, Three::Tube(Bracket, 22, 0.012, 8),
				FGolden{.VertexCount = 207,
					.IndexCount = 1056,
					.Groups = {},
					.Min = FVector(-0.930606842, -0.638396859, -0.335608065),
					.Max = FVector(-0.231627718, -0.320290536, -0.180958599),
					.Indices = 326323,
					.Positions = -1968.51655,
					.Normals = 70.6473147,
					.TextureCoordinates = 1234.29546,
					.Samples = {{0, FVector(-0.236049861, -0.419205844, -0.186552882), FVector(0.329178393, 0.899512708, 0.287260354), FVector2D(0.0, 0.0)},
						{103, FVector(-0.500783026, -0.535911083, -0.283530623), FVector(0.889660001, -0.434443265, 0.14058505), FVector2D(0.5, 0.5)},
						{206, FVector(-0.930100918, -0.604299307, -0.289661527), FVector(-0.00841197185, 0.975057304, -0.221793771), FVector2D(1.0, 1.0)}}});
		});

		It(TEXT("matches new TubeGeometry(new CatmullRomCurve3(hang), 40, .027, 12)"), [this]() {
			const Perihelion::FCatmullRomCurve3 Hang({FVector(0.45, 5.64, 0.0), FVector(0.48, 1.3, -0.56), FVector(0.52, -0.28, -0.71), FVector(0.45, -3.6, -0.72), FVector(0.55, -6.5, -1.03), FVector(0.48, -8.14, -1.84)});

			Test(*this, Three::Tube(Hang, 40, 0.027, 12),
				FGolden{.VertexCount = 533,
					.IndexCount = 2880,
					.Groups = {},
					.Min = FVector(0.422559172, -8.15196037, -1.86420619),
					.Max = FVector(0.576632559, 5.64345551, 0.0267779808),
					.Indices = 2299280,
					.Positions = -9119.06818,
					.Normals = 164.454348,
					.TextureCoordinates = 3190.29167,
					.Samples = {{0, FVector(0.476999372, 5.64018345, 0.0000236763717), FVector(0.999976516, 0.00679565687, 0.000876902603), FVector2D(0.0, 0.0)},
						{266, FVector(0.473120034, -1.33721268, -0.71877116), FVector(-0.999543667, 0.0301823635, -0.00122199522), FVector2D(0.5, 0.5)},
						{532, FVector(0.506980181, -8.14090252, -1.84050465), FVector(0.99926585, -0.0334410705, -0.0186922271), FVector2D(1.0, 1.0)}}});
		});
	});

	Describe(TEXT("Extrude"), [this]() {
		It(TEXT("extracts the arm's outline as new Shape(…).extractPoints(18) does"), [this]() {
			TestEqual(TEXT("Points"), ArmShape().ExtractPoints(18).Num(), 58);
		});

		It(TEXT("matches new ExtrudeGeometry(arm, {bevelSegments: 6, bevelSize: .014, bevelThickness: .017, curveSegments: 18, depth: .062}).translate(0, 0, -.031)"), [this]() {
			Perihelion::FOriginalGeometry Arm = Three::Extrude(ArmShape(), {.CurveSegments = 18, .Depth = 0.062, .BevelThickness = 0.017, .BevelSize = 0.014, .BevelSegments = 6});
			Arm.Translate(FVector(0.0, 0.0, -0.031));

			Test(*this, Arm,
				FGolden{.VertexCount = 4776,
					.IndexCount = 0,
					.Groups = {{0, 330, 0}, {330, 4446, 1}},
					.Min = FVector(-0.142131135, -0.326006383, -0.0480000004),
					.Max = FVector(0.136840031, 0.129043013, 0.0480000041),
					.Indices = 0,
					.Positions = -5537.69279,
					.Normals = 3421.2691,
					.TextureCoordinates = 31910.9027,
					.Samples = {{0, FVector(-0.128000006, -0.310000002, -0.0480000004), FVector(0.0, 0.0, -1.0), FVector2D(-0.128000006, -0.310000002)},
						{2388, FVector(0.0485765785, 0.117082059, -0.035399925), FVector(0.380244434, 0.918583632, -0.107788302), FVector2D(0.0485765785, 1.0043999)},
						{4775, FVector(-0.128129631, -0.304320991, 0.0480000041), FVector(-0.157820463, -0.00360230124, 0.987461269), FVector2D(-0.304320991, 0.921000004)}}});
		});
	});

	Describe(TEXT("Plane"), [this]() {
		It(TEXT("matches new PlaneGeometry(.384, .185)"), [this]() {
			Test(*this, Three::Plane(0.384, 0.185),
				FGolden{.VertexCount = 4,
					.IndexCount = 6,
					.Groups = {},
					.Min = FVector(-0.192000002, -0.0925000012, 0.0),
					.Max = FVector(0.192000002, 0.0925000012, 0.0),
					.Indices = 31,
					.Positions = -0.356000006,
					.Normals = 30.0,
					.TextureCoordinates = 12.0,
					.Samples = {{0, FVector(-0.192000002, 0.0925000012, 0.0), FVector(0.0, 0.0, 1.0), FVector2D(0.0, 1.0)}, {2, FVector(-0.192000002, -0.0925000012, 0.0), FVector(0.0, 0.0, 1.0), FVector2D(0.0, 0.0)},
						{3, FVector(0.192000002, -0.0925000012, 0.0), FVector(0.0, 0.0, 1.0), FVector2D(1.0, 0.0)}}});
		});

		It(TEXT("matches new PlaneGeometry(3.28, .948, 110, 24)"), [this]() {
			Test(*this, Three::Plane(3.28, 0.948, 110, 24),
				FGolden{.VertexCount = 2775,
					.IndexCount = 15840,
					.Groups = {},
					.Min = FVector(-1.63999999, -0.474000007, 0.0),
					.Max = FVector(1.63999999, 0.474000007, 0.0),
					.Indices = 65915520,
					.Positions = -5.39363694,
					.Normals = 33282.0,
					.TextureCoordinates = 16637.8152,
					.Samples = {{0, FVector(-1.63999999, 0.474000007, 0.0), FVector(0.0, 0.0, 1.0), FVector2D(0.0, 1.0)}, {1387, FVector(0.0, 0.0, 0.0), FVector(0.0, 0.0, 1.0), FVector2D(0.5, 0.5)},
						{2774, FVector(1.63999999, -0.474000007, 0.0), FVector(0.0, 0.0, 1.0), FVector2D(1.0, 0.0)}}});
		});
	});
}

#endif
