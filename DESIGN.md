# Design system

## Direction
Apple-inspired utility interface for collaborative maps. Light neutral surfaces, blue action color, system typography, compact rounded controls, and subtle offset shadows. Product identity remains Рядом. No Apple logos or proprietary assets.

## Tokens
- Background: #f5f5f7; canvas surround: #e9e9ed.
- Surface: #ffffff; raised: #eeeef0; divider: #dedee3.
- Text: #1d1d1f; secondary: #65656b.
- Action: #0066d6; action text: #ffffff; destructive: #c62828.
- System UI type stack, 16px base; labels 12–14px; readable input text 16px.
- Control radius 12px; panel radius 22px; editor radius 26px.
- Hit targets at least 44px for primary interface controls.
- Shadow: 0 8px 32px #22223312, 0 1px 3px #22223308.

## Composition and behavior
The map fills the viewport. No full-width header: location/status is an independent upper-left chip and extra session actions are separate. Main actions are Tokens, Annotation, Display for master; Choose token or My token and Annotation for player. Portrait tools sit at the bottom, landscape tools on the right, with a two-column rail on short landscape screens.

Annotation replaces the ordinary map controls with its own floating tools, color/thickness, Done and Undo. Choosing a tool keeps the mode open. Exactly one tool is active. Opening an object editor temporarily returns the canvas to pan/zoom and hides competing tool controls; taps cannot replace the form or move its target.

All object forms and temporary lists use one nonmodal Surface primitive. Header and form actions stay visible; fields scroll separately. Anchored panels flip/clamp within the visual viewport, portrait panels become bottom sheets above the tool area. No backdrop or scroll lock on the canvas. Escape and Close share the unsaved-changes guard; focus enters the heading without opening the keyboard, and returns unless the user has moved to the map.

Display uses explicit Show current map / Stop display. Preparing other locations never switches it. Screen clients receive only the selected location, objects and authorized images.

## States and accessibility
Visible keyboard focus, descriptive names for icon controls, tooltips, pressed states, reduced motion support, safe-area spacing, offline status. Draft location publication is explicit. NPC tokens default to master control and cannot be claimed by players. Free tokens are an explicit choice.

## Artwork
src/ui/MapIllustration.tsx is an original authored SVG onboarding illustration. It does not create game objects or seed gameplay data. No external fonts or stock raster assets required.

## Updated responsive contract
Portrait: individual floating tool buttons at the bottom. Landscape: tools on the right, compact icon controls on short phone viewports. Location/status is a small independent chip; additional session actions are separate from the map tool dock. No full-width header. Nonmodal editors keep header and actions fixed while fields scroll. Location sizing is a nonmodal live preview; the canvas resizes into the unobscured region. Standard diameter belongs to location; token presets multiply it by 1, 1.5 or 2. Visual token radius scales with the map; hit radius has a separate touch minimum.

The token initial keeps a fixed proportion to the token diameter and scales with it. Token geometry and its initial use world units; controls use screen units. 4K is checked as a CSS viewport, not inferred physical monitor size.
