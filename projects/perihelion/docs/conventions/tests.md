# Tests

- **Automation Specs** (`BEGIN_DEFINE_SPEC`) in `Private/Tests/` of the module they test, one per type, named `<Type>Spec.cpp`, with the test path `Perihelion.<Type>`. `npm run unreal:test` runs every test below `Perihelion`.
- **Names and cases** are the repository's ([The shape of a case](../../../../docs/conventions/tests.md#the-shape-of-a-case)): behaviour in the third-person present tense (`"keeps a direction's length"`).
- **Design facts**: a Spec checks the stage against the design sheet's numbers (the LED wall at 16.9 m upstage, 384 fixtures), not against numbers recomputed by the code under test, with a tolerance a viewer could see: millimetres, a tenth of a degree, 1/255 of a colour. No Spec holds a mesh to a vertex count, an index order or its bits.
