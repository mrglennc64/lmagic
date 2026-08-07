// Phases that exist in the portal but are not yet visible to the client.
//
// Hidden phases are filtered out server-side in lib/data.ts, so their
// deliverables never reach the client's browser at all — they are absent from
// the page payload, and from every count and progress figure derived from it.
//
// To reveal a phase to the client, remove its number from this list and redeploy.
// Phase 6 (Power Goals LIVE) stays hidden until the launch fee is paid.
export const HIDDEN_PHASES: number[] = [6];
