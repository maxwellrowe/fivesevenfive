# Haiku design system

**A little space. A lot to say.** Creativity thrives within constraints.

## Architecture

Bootstrap 5.3.3 provides baseline utilities and forms. `style.css` owns the design tokens and shared primitives; `app.js` owns social interactions and the English syllable estimator; `accounts.js` connects account dialogs and the feed to the PHP/SQLite API. `theme.js` applies the stored theme before styles load, then listens for system or manual changes. The PHP backend requires PDO SQLite, mbstring, and GD; no front-end framework was added.

## Color and typography

Core colors: Primary Green `#38704D`, Ivory `#FAF6EC`, Warm Cream `#F3D5A3`, Vermilion `#BC390B`, Earth Brown `#655148`, Golden Ochre `#EDB045`, Sand `#A67C54`.

Components use semantic `--color-*` tokens for surfaces, text, borders, actions, focus, selection, success, notices, and disabled states. The dark theme overrides semantic values without changing component rules. Primary Green anchors the logo and hero, with Ivory as the light background. Vermilion actions use Ivory lettering; dark mode uses accessible lighter vermilion with dark lettering. Warm Cream supports highlights, Earth Brown provides muted light-theme text, and Golden Ochre supplies dark-theme focus. Sand is available as a supporting brand color. Dark surfaces use green shades derived from the primary color.

Manrope is the UI and live wordmark font. Newsreader distinguishes published poems and editorial headings. Noto Sans JP is available for Japanese-language content. Google Fonts use `display=swap`, preconnected hosts, and system fallbacks. Japanese composition is not supported by the English syllable estimator.

Spacing uses a 4px base. Corner radii are 6, 10, 16, 24px, and pill. Shared primitives include `.btn-ink`, `.text-button`, `.icon-button`, `.verse-input`, `.count`, `.avatar`, `.nav-item`, and `.prompt-card`.

## Logo assets

The supplied Minimalist Ivory Gate Icon PNG was manually traced into SVG. The trace preserves the reference's distinctive silhouette and asymmetry; it is not a claim to recover the exact original vector geometry or to encode 5–7–5 literally.

- `assets/brand/icon-primary.svg`: Ivory symbol on Primary Green.
- `assets/brand/icon-reversed.svg`: Primary Green symbol on Ivory.
- `assets/brand/icon-black.svg`: black symbol, transparent background.
- `assets/brand/icon-white.svg`: white symbol, transparent background.
- `assets/brand/lockup.svg`: primary icon plus wordmark.
- `assets/brand/wordmark.svg`: standalone wordmark.

Wordmark SVGs contain editable text and use Manrope when installed, otherwise a sans-serif fallback. The live app uses the loaded Manrope font. For final print assets, outline the wordmark after approving the typography. `brand.html` provides a 24/32/48/64px review sheet. The app uses `.brand` for the horizontal lockup and the primary SVG as its favicon.

## Themes, interaction, and accessibility

The header offers System, Light, and Dark. New visits follow the OS; existing saved choices remain respected. System mode tracks OS changes live. Selection is stored separately from demo social data.

The composer retains three inputs, real count logic, and disabled submission until estimated 5–7–5 counts match. A check mark provides non-color success feedback; accessible count updates are announced politely. Over-target counts use a gentle notice palette. Unsupported input receives explanatory text in the field description.

Thin-stroke decorative SVG icons are hidden from assistive technology. Buttons retain accessible names. Controls have visible focus rings, responsive reflow, and reduced-motion support. Primary interactions remain usable at narrow widths with bottom navigation.

## Validation and remaining limits

JavaScript syntax, social-interaction smoke tests, and system/manual-theme tests pass. Thirteen semantic text pairs per theme were calculated at ≥4.5:1; input borders pass ≥3:1 against their surfaces. All six SVG assets parse successfully. These checks are not a full WCAG audit: rendered layout, logo legibility at small sizes, keyboard traversal, screen-reader behavior, and zoom need live browser review, which was unavailable during implementation.

Fictional demo authors and approximate English syllable detection remain prototype constraints. Account data and new posts are stored server-side; theme preferences remain browser-local.

## Image attachments

One optional image can accompany each validated haiku or reply. Accept JPG, PNG, and WebP up to 10 MB and 40 megapixels. The browser resizes to at most 1440px on the longest side and re-encodes as JPEG; complex images are reduced further to keep the data URL under 600,000 characters. Transparent pixels are composited on Ivory. Source metadata is not retained. Preview, replace, remove, and optional alt text are supported. Image descriptions are accessibility metadata and are not part of the haiku syllable count.

Images are uploaded with authenticated posts to SQLite after server-side decoding, dimension checks, and re-encoding. Failed requests preserve the draft/image. The earlier localStorage demo data is not imported automatically. API integration tests cover image publishing and persistence; actual rendered upload flow remains unverified.
