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
| `optiq-cardstudio-data.js` | Everything customers can pick: 10 anodize colours, 4 finishes, 5 fonts, icon glyphs, quantity tiers. Adding a colour or font is a one-line change. |
| `optiq-qr.js` | Small QR encoder (byte mode, versions 1-10). Verified against ZXing. |
| `optiq-cardstudio-render.js` | Canvas renderer. Paints the anodized metal, then the engraving as bare aluminium with bevel, lip and shadow. Also the production SVG and the logo-to-laser-mask conversion. |
| `optiq-cardstudio-templates.js` | The five layouts, six gallery examples and the "Surprise me" looks. |
| `optiq-cardstudio-app.js` | The app: state and undo history, the 3D card (tilt, gyro, drag, flip, sheen), the editor, the five panels, pricing. |
| `optiq-cardstudio-extras.js` | Loaded on demand: laser animation, tap preview, PNG, video, production zip, share link, cart, order request. |
| `optiq-cardstudio.css` | Dark UI. All selectors use the `.ocs-` prefix. |
| `optiq-live-theme/sections/optiq-card-studio.liquid` | The section: heading, settings as JSON, and the request-an-order form. |

Names are deliberate: the theme already owns `assets/optiq-studio.css`
(header and footer), so nothing here may be called `optiq-studio*`.

## Extending

- New colour: add an entry to `COLORS` in the data file (`stops` = highlight, body, shadow).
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
