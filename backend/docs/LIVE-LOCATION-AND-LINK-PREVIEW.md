# Live location and safe link preview (v2.2)

## Live location API
- `GET /api/conversations/:id/live-locations` — active shares visible to conversation members.
- `POST /api/conversations/:id/live-locations` — start a share. Body: `durationMinutes` (5–480) and `payload: { latitude, longitude, accuracy }`.
- `PATCH /api/live-locations/:id` — owner-only coordinate update.
- `POST /api/live-locations/:id/stop` — owner-only stop.

The Web Client offers one-time location and a separate live-location control. Browser geolocation requires HTTPS and explicit permission. The browser attempts updates no more often than once per five seconds. Shares expire automatically by timestamp even if the browser closes. Live location is visible to every member of the selected conversation; users should choose the correct chat and stop sharing when finished.

## Link preview API
`GET /api/link-preview?url=<encoded-url>` is authenticated and rate-limited. Only public HTTPS pages are fetched; hostnames are DNS-resolved and private/reserved/link-local addresses are rejected. Redirects are disabled, response type must be HTML, body is capped at 512 KiB, fetch times out after seven seconds, and cache lifetime is ten minutes. The preview returns title, description, site name and final requested URL only; it does not fetch remote images or execute page scripts.

SSRF note: DNS checks and redirect blocking reduce risk but do not replace outbound firewall rules. Production deployment should block all internal/private address ranges at the host/container egress layer.
