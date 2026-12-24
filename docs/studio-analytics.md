# Pixel Durham studio reports

Each Quest game has a public page at /playground/{slug} and a private analytics view under /analytics. Start with apezone or pocket-racers-vr. The pages use the same API, and an owner can switch between games. The HTML contains the sign-in shell only. The dashboard requests data from the same origin after the page loads. Do not add credentials or report files to the repository.

## Access

Access stays locked without an owner verifier and the existing Upstash REST connection. The production endpoint accepts a randomly generated 32-byte base64url key over HTTPS. It checks the SHA-256 verifier using constant-time comparison. Only use high-entropy keys. A password chosen by a person is unsuitable. The server-only STUDIO_OWNER_SHA256 environment variable takes precedence over the provisioned verifier. Rotation invalidates old sessions. Opaque session cookies are secure, host-only and HTTP-only. Sessions expire after 12 hours. Sign out on shared devices.

## Reports

- Open the matching game's Meta Funnel link. Choose a reporting period and download the CSV under Funnel events by surface with Totals selected. Keep its original filename. The file has no game ID, so check the game selector before confirming the preview. The importer uses the All row to avoid double counting sources.
- For ApeZone, select production on Unity Lobby and Relay, choose matching periods, then enter All Requests, hosted allocations and total bandwidth in KiB. Leave unavailable fields blank. Neither Unity figure is a player count. Pocket Racers has no confirmed Unity Cloud project link.
- Save a new snapshot to update the display without redeploying. The latest 90 snapshots per game per source are retained. Windows may overlap. The report time is the save time, not a claim of live synchronisation.
- The dashboard does not ingest player identifiers, individual sessions, recordings or replays. Meta engagement, crash and performance reports open in the developer console.
- For another title add a slug and label to lib/studio/report.ts, configure its provider links in components/studio/dashboard.tsx, add the analytics page wrapper and update SiteShell. Never inherit another title's project URLs.

## Checks

Run node --experimental-strip-types --test scripts/test-studio.mjs with Node 24, then npm run lint and npm run build. Verify signed-out GET returns 401, cross-origin POST returns 403, a valid session can read reports only from the selected game, and sign-out revokes the cookie. Use a temporary database and synthetic reports for regression tests.
