# Рядом

## Platform
web — desktop browsers, mobile PWA, and a Capacitor Android wrapper.

## Users and purpose
A tabletop RPG master and players share uploaded location images. They need to see where tokens are, move them deliberately, draw, and leave notes without managing character sheets or game rules. A read-only shared screen follows the master's camera.

## Confirmed constraints
Russian interface. Independent locations and personal cameras. Browsing never moves a token. Server-authorized actions, persistence, reconnect, self-hosting. Master controls all tokens and NPCs; players control their assigned token. No grid, combat mechanics, fog of war, chat, or mandatory accounts.

## Design preference
Current direction (2026-12-04): reproduce the Owlbear Rodeo 2 interface and responsive behavior; simplify only the feature set. Match phone/tablet/desktop in portrait and landscape, including GM/player differences. Observed live: Roboto, background #1e2231, accent #bb99ff, translucent blurred panels, 40px tools on the right, participants top left, Extras bottom left. Dock uses a compact header below 600px; resource manager is full screen below 900px, otherwise centered with 32px vertical margins and maximum width 1248px. This supersedes the earlier Apple direction. The supplied audit is reference material; preserve current scene and ownership rules until changes are agreed. Player-specific visual states still require comparison with an actual original player session.


## Current specification
The user confirmed docs/nri-map-codex-spec.md as the replacement specification on 2026-12-04. It supersedes conflicting earlier requirements, particularly player-assigned location visibility, explicit broadcast selection, persistent access recovery and role-specific tools. docs/spec-review.md records known gaps; current implementation is not full acceptance.

## Appearance update
User requested neutral light and dark themes without the original violet accent. Support system appearance and a user-selected accent (color picker or HEX), persisted per device. Keep text on solid accent buttons readable. On screens narrower than 600px, Extras belongs inside the Dock header; on wider screens it remains at the bottom left of the room.
