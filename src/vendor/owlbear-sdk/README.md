# Official Owlbear Rodeo modules

Source: https://github.com/owlbear-rodeo/sdk/tree/f40847243b2c90eeb39acf63d68de74de5be8c00
Version in upstream package.json: 3.1.0 (SDK version, not the version of the hosted application).
License: MIT, included at LICENSE.

The following files are vendored **unchanged** from this pinned revision:
- `src/math/Math2.ts`
- `src/math/MathM.ts`
- `src/math/index.ts`
- `src/common/number.ts`
- `src/types/Vector2.ts`
- `src/types/BoundingBox.ts`
- `src/types/Matrix.ts`
- `src/types/items/Item.ts`
- `src/types/Metadata.ts`
- `LICENSE`

`src/types/index.ts` is a local dependency-boundary file, not a copy of the complete upstream barrel. It exports only BoundingBox, which Math2 needs. The original implementation files are not modified.

Usage in Рядом:
- Math2: pointer distance and midpoint, grab offset, world/screen coordinates, camera interpolation.
- MathM: actual Konva layer transformation for map and objects.

Only host-independent modules are imported. The root SDK entry point creates a MessageBus to the Owlbear host; the official extensions (including ranges and prefabs) use host APIs such as scene.items, interaction and player. They cannot run unmodified in a standalone app without an implementing host. No Legacy source code is used in this import. Do not equate the SDK version with Owlbear Rodeo 2.x application versions.

Update policy: pin the exact upstream revision, copy source and license together, verify blob hashes, run geometry and application tests. Keep local application permissions, network transport and persistence outside the vendor directory.
