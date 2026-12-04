# OPTIQ Card Studio - source

Readable sources for the Card Studio section on the homepage. The theme ships
minified copies (`optiq-live-theme/assets/optiq-cardstudio*.js|css`,
`optiq-qr.js`). Edit the files here, then run `./build.sh` to regenerate them.

Plain JavaScript, CSS 3D and canvas. There is no React, Tailwind or Three.js
dependency: Shopify themes have no build step, and a canvas-composited card
inside CSS 3D gives the same look at a fraction of the weight.

## Files

| File | Job |
| --- | --- |
| `optiq-cardstudio-data.js` | Everything customers can pick: 11 anodize colours, 4 finishes, 2 engraving metals, 6 fonts, icon glyphs, quantity tiers. Adding a colour, metal or font is a one-line change. |
| `optiq-qr.js` | Small QR encoder (byte mode, versions 1-10). Verified against ZXing. |
| `optiq-cardstudio-render.js` | Canvas renderer. Paints the anodized metal, then the engraving as bare aluminium with bevel, lip and shadow. Also the production SVG and the logo-to-laser-mask conversion. |
| `optiq-cardstudio-templates.js` | The five layouts, six gallery examples and the "Surprise me" looks. |
| `optiq-cardstudio-app.js` | The app: state and undo history, the 3D card (tilt, gyro, drag, flip, sheen), the editor, the five panels, pricing. |
| `optiq-cardstudio-extras.js` | Loaded on demand: laser animation, tap preview, PNG, video, production zip, share link, cart, order request. |
| `optiq-cardstudio.css` | Dark UI. All selectors use the `.ocs-` prefix. |
| `optiq-live-theme/sections/optiq-card-studio.liquid` | The section: heading, settings as JSON, and the request-an-order form. |

Names are deliberate: the theme already owns `assets/optiq-studio.css`
(header and footer), so nothing here may be called `optiq-studio*`.

## The look

The cards are calibrated against photos of the real OPTIQ Signature cards
(matte black, matte white, brushed gold), not against a generic "metal" look.

- **Matte is soft-touch.** `matte` has almost no specular (`gl .10`, `sw 0`), so
  the default card (Matte Black with silver engraving) shows no glare streak. The
  light falls off from the top-left corner the way the photographed cards do.
  `brushed`, `bead` and `mirror` add progressively more highlight.
- **Brushed is a fine micro-grain**, not long streaks: the `fine` texture is thin
  contour lines from band-passed noise, with its strength (`ta`) matched to the
  brushed gold photo. The streaky `brush` texture is kept for the bare metal
  inside the engraving, where the real cards show fine striations.
- **Engraving metal** (`INKS`: silver, gold) is what the laser exposes. Ink on a pale
  body uses the darker `deep` stops so it stays readable on Pearl White and
  Champagne.
- **Rim colours** (`rim: 1` on a colour: Rose Gold, Champagne, Bronze) get a thin
  polished edge, like the brushed gold card.
- **Wordmark.** The Minimal layout sets the business name in Michroma, wide-tracked
  and auto-grown to fill the card (`grow` / `fill` on the bound text element). The
  fixed OPTIQ mark on the back is the hidden `optiq` icon.

## Extending

- New colour: add an entry to `COLORS` in the data file (`stops` = highlight, body, shadow; `rim: 1` for a polished edge).
- New engraving metal: add to `INKS` (`stops` for dark bodies, `deep` for pale bodies, `lit`, `dot`) and to the `ink_prices` setting.
- New font: add to `FONTS` and to the Google Fonts URL in the same file.
- New icon: add to `ICONS` (SVG path data, stroke width `s` or filled).
- New layout: add an object to `TEMPLATES`. `build(brand, opts)` returns `{front, back}` element lists in card units (1000 x 630.5 = 85.6 x 53.98 mm).
- New export or tool: add a method to `OptiqCardStudio.extras` and a button that calls `core.later('name')`.

## Known limits

- Shopify charges variant price x quantity, so finish add-ons and quantity
  discounts are shown as an estimate and stored in hidden line item properties.
- Uploaded logos stay in the browser. They are not included in share links; a small
  one-colour copy goes in a hidden cart property when it fits.
- The Google, Yelp, Instagram, TikTok and Facebook glyphs are simplified stand-ins.
  Replace them with official artwork in `ICONS` before relying on them.
- Fonts load from Google Fonts. Without them the canvas falls back to system fonts.
- Michroma only approximates the OPTIQ wordmark letterforms. Swap in the exact
  vector wordmark (as an `ICONS` entry) if the front should match the brand mark.
- Any colour can be paired with either metal, so gold on a gold body is possible
  and low-contrast. The editor does not block it.
