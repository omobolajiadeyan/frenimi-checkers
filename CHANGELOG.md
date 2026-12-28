# Changelog

## [Unreleased]

### Fixed

- Being crowned by a capture now ends the turn in the English and USA rules, as
  documented. The page used to let the new king keep jumping, which could also
  give the computer an extra move.
- Undo after a multiple jump by the computer returns to your own turn instead
  of stopping halfway through its move.
- With optional captures, the computer no longer plans jumps that continue
  after its turn has ended.
- The Midnight theme is readable, and every theme now recolours the board and page.
- Hints during a multiple jump only suggest the piece that must keep jumping.
- The move search no longer reuses cut-off scores as if they were exact.
- The offline cache could fail to store updates. The page and its rules engine
  are now loaded fresh when online and from the cache when offline.

### Changed

- New players start against the computer, with no clock, a faster reply, and
  illegal moves blocked instead of losing the turn. Saved games keep their
  settings.
- The page and the computer player share one rules engine for every variant.
- The game status is shown next to the board.
- All themes are free on the web. The shop, coins and ads appear only in the
  mobile apps, and ranked play only where a game server answers.
- Variant notes state which rules each one uses.

### Maintenance

- Node.js 22.23.1 is now used consistently for local work, Render and Docker.
- Updated better-sqlite3, express-rate-limit, helmet, ws and the pinned
  GitHub Actions.

### Security

- Added configurable global HTTP rate limiting before API and static-file
  handlers, while retaining stricter session and gameplay action limits.
- Added server-side online session revocation, matchmaking cleanup, and
  realtime disconnect behavior.
- Removed bearer tokens from exported/imported player data.

### Testing

- Added WebSocket abuse-case coverage (#10): malformed JSON payloads are
  rejected with a predictable error while the connection stays usable, and
  oversized frames are closed at the protocol level (`maxPayload`) before
  reaching application logic.
