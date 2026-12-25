# Website photography

Note and testimonial photography comes from Unsplash. The source photos,
photographer links, photo URLs and license records are in
[`unsplash/credits.json`](unsplash/credits.json). These are illustrative business
scenes, not screenshots or photographs of the actual projects/customers.
ThisisEngineering photography is credited as **© This is Engineering**.

Project artwork and generation prompts are in
[`project-covers/`](project-covers/README.md). Project cards, detail pages, and
social previews share the same artwork.

Product visuals used within the project case studies are stored in `projects/`.

| Visual | Source |
| --- | --- |
| `compose-editor.jpg` | Compose local preview, visual editor showcase dialog |
| `meri-library.jpg` | Meri Mobile local documentation, live FormPanel example |
| `report-confirm.png`, `report-submitted.png`, `report-review.png` | AI reporting mini program demo screens in `user-report-web`. The confirmation and receipt have project, contact, and reference details redacted. |
| `report-field-*.png`, `report-legacy-*.png` | Field photos and legacy reporting screens from the supplied AI reporting case PDF. The form excerpt excludes the contact fields. |
| `risk-guidance.png` | Risk response test example in `meos-bot-web/docs/tasks/evidence` |
| `meos-field-*.png` | Mobile work detail and feedback test examples in `meos-apptodo-server/docs/vibe/changes` |
| `housely-home.png`, `housely-editor.png` | WeChat Developer Tools simulator, guest introduction and new record editor |
| `mixology-home.png`, `mixology-recipe.png` | WeChat Developer Tools simulator, recipe discovery and the built-in Classic Negroni recipe |
| `niuma-home.png`, `niuma-work.png` | WeChat Developer Tools simulator, home and the blank Work Value form |

`npm run images` (Python 3 with Pillow) creates local WebP variants at real pixel
widths and updates responsive `srcset`, gallery data, bilingual alt text and
matching route covers.
Original images are retained for rebuilds. SVG logos remain lossless and the
small PNG favicon remains compatible with browsers. Animated input images retain
their frames. `image-manifest.json` records source and output dimensions/bytes.

`npm run build` only includes referenced images and gallery candidates; unused
source photos and archived template files do not ship. There are no runtime
requests to Unsplash. Image frames reserve their existing dimensions and use a
theme-aware shimmer until decode completes; failures offer a local retry.
Content placeholders disappear once the document/localized copy is ready,
independently of below-fold lazy images. Reduced-motion and no-JavaScript
preferences retain usable content.
