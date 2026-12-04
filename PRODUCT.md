# Рядом

## Platform
web — desktop browsers, mobile PWA, and a Capacitor Android wrapper.

## Users and purpose
A tabletop RPG master and players share uploaded location images. They need to see where tokens are, move them deliberately, draw, and leave notes without managing character sheets or game rules. A read-only shared screen follows the master's camera.

## Confirmed constraints
Russian interface. Independent locations and personal cameras. Browsing never moves a token. Server-authorized actions, persistence, reconnect, self-hosting. Master controls all tokens and NPCs; players control their assigned token. No grid, combat mechanics, fog of war, chat, or mandatory accounts.

## Design preference
User explicitly asked for a modern convenient interface 'like Apple'. Prioritize clear tasks, readable typography, a large map, and restrained controls. The app must remain functional, not a visual prototype.


## Current specification
The user confirmed docs/nri-map-codex-spec.md as the replacement specification on 2026-12-04. It supersedes conflicting earlier requirements, particularly player-assigned location visibility, explicit broadcast selection, persistent access recovery and role-specific tools. docs/spec-review.md records known gaps; current implementation is not full acceptance.
