# Review of the supplied specification

Source: docs/nri-map-codex-spec.md. The user confirmed this file replaces the previous specification on 2026-12-04.

Material differences from the currently implemented version:

- Players currently browse published locations; the supplied file restricts each player to a master-assigned location, enforced by server snapshots and image permissions.
- Explicit shared-screen selection and stop are now implemented. Browsing another map does not switch the display; snapshots and image permissions are scoped to the selected display location.
- Recent games, secure master recovery, one-time token recovery with access revocation, and game deletion require additional work.
- Group transfer, image replacement with coordinate remapping, an eraser, and the complete annotation workflow require additional work.
- The file specifies more precise role-specific navigation and empty states than the current shared tool dock.

Already implemented relevant foundations: shared map engine, persisted server-authoritative game state, role checks, WebSocket synchronization, camera independence, deliberate token placement, master-owned NPCs, per-location base size and token multipliers, private size preview, responsive floating panels and reduced-motion-aware movement animation.

This review is not an acceptance report. The current version must not be described as fully compliant with the supplied specification.
