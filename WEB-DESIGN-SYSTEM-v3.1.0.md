# Web Design System v3.1.0

## Art direction
- Tone: premium product editorial; calm, restrained, precise.
- Canvas: near-black graphite/navy (`#080d16`).
- Surfaces: layered navy/graphite (`#111a29` to `#142032`).
- Accent: restrained iOS-like blue (`#397fdf`, `#4d8fff`) rather than neon gradients.
- Borders: thin cool neutral lines with low opacity.
- Shadows: soft, deep, used for hierarchy rather than decoration.
- Radius: consistent 10–24px based on component size.
- Type: system/Inter stack, tight display tracking, readable body line-height.

## Iconography
- UI icons use inline SVG path, consistent 24x24 viewBox, stroke-based paths, rounded caps/joins.
- No emoji, Unicode pictographs, or generic AI icon glyphs for navigation/actions/status controls.
- User-generated content such as emoji reactions, stickers, and status content remains available as content.

## Surfaces
- Public landing page: editorial hero, feature narrative, product interface preview, FAQ and download section.
- Web client: dark glass sidebar/conversation, measured blur, thin separators, responsive action grid.
- Admin: restrained KPI, tables, settings and audit surfaces.
- Documentation/legal pages: shared `brand-system.css` so identity remains consistent outside the app shell.

## Accessibility and behavior
- Visible keyboard focus remains enabled.
- Reduced motion media query remains respected in Web client stylesheet.
- SVG icons use `aria-hidden` when decorative; action buttons keep `aria-label`/title.
- Existing interaction IDs and handlers are preserved.
