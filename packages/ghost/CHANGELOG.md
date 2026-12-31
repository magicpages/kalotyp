# @magicpages/kalotyp

## 1.0.1

### Patch Changes

- 888278c: A crop with a fixed shape no longer jumps when you drag a corner past the opposite one. When you write Japanese or Chinese, Escape cancels the word you're putting together and leaves the text open.
- 32f2b98: Close, undo and redo are easier to hit on touch screens. Their touch area is 44 px wide again.
- Updated dependencies [888278c]
- Updated dependencies [32f2b98]
  - @magicpages/kalotyp-core@1.0.1
  - @magicpages/kalotyp-ui@1.0.1

## 1.0.0

### Major Changes

- 4db0e5e: Kalotyp 1.0 gives your picture the space. The tools sit in the top bar and their settings in one slim row below the picture, so the picture is larger and no longer jumps when you switch tools. On a phone, the tools are at the bottom, in reach of your thumb.
  
  - Exact numbers fold away until you need them.
  - Finetune shows one slider at a time, and changed values stay visible.
  - Format, quality and metadata settings are all behind the arrow next to Save. The separate preferences dialog is gone.
  - Lines and text start at a size you can see on a large photo.
  - Opening the Filter or Frame tab no longer applies the filter or frame you used last time.
  - The part you keep is no longer darkened while you crop.
  - Escape deselects and closes menus inside Ghost.
  - Double-click a text to edit it again.
  - Closing with unsaved changes asks first.
  - The flip icons show the right direction.
  - In ui, `openPreferencesModal` is removed, `openOutputPopover` takes `preferences` instead of `canSave` and `onSaveAndClose`, and `UtilityNavEntry` needs an `icon`. In core, `defaultStylePalette` can take the picture size.

### Patch Changes

- Updated dependencies [4db0e5e]
  - @magicpages/kalotyp-core@1.0.0
  - @magicpages/kalotyp-ui@1.0.0

## 0.4.0

### Patch Changes

- 7a9947c: Clarity only sharpens or softens detail. Combined with brightness, contrast, exposure or gamma it also brightened or darkened flat areas. Its radius now follows the picture size, so the preview is closer to the saved picture on large photos. In core, `boxBlur` and `clarityRadius` replace `boxBlur3x3`, and `applyClarity` takes the unadjusted pixels and the tone table as well.
- b51402d: Crop and touch work as expected. With a fixed ratio, dragging an edge resizes the crop evenly from that edge. A pinch zooms wherever it starts, including on the crop box or a drawing, and no longer moves what is under the first finger. Two fingers moving side by side pan without zoom jitter. After pressing a drawing, the arrow keys move it; on the tab bar they only switch tabs.
- 9bee5da: Loading and big photos behave better. Finetune and filters no longer freeze the page on large photos. An SVG with a broken size can't lock up the browser. Pictures that a server sends without a file type open and keep their format. A picture too large for the browser shows a message; before, it could come out blank.
- b0dd148: Redaction now hides what it covers. Blur left large text readable on big photos, and see-through pictures showed the original through blur and pixelation; both are averaged down far enough now. A redacted picture is saved under a random file name, because the old name led to the original file, and always without the original's metadata, such as where it was taken. With "strip metadata" turned off, a saved JPEG no longer keeps the embedded thumbnail and maker note, which can show the picture before it was cropped or redacted.
- d752ea6: Saved pictures come out right in four more cases. Straightening a photo that was turned by 90 degrees keeps the full frame instead of a small cut-out. See-through areas turn white in a JPEG, not black. Resizing with the ratio locked no longer distorts the picture at the 8000 px limit. Text waits up to a few seconds for its web font, so a slow connection no longer saves it in the system font. In core, `setPercent` and `setLockAspect` take the size of the picture.
- cab3c41: A filter is saved when you save straight from the Filter tab. Until now it was only applied after switching to another tab first.
- Updated dependencies [7a9947c]
- Updated dependencies [b51402d]
- Updated dependencies [9bee5da]
- Updated dependencies [b0dd148]
- Updated dependencies [d752ea6]
  - @magicpages/kalotyp-core@0.4.0
  - @magicpages/kalotyp-ui@0.4.0

## 0.3.0

### Minor Changes

- f9cfc8e: Add a Sticker tab. It ships the EU labelling icons for AI-generated content ("AI", "AI generated", "AI modified") in black, white and 50% transparent variants. The emoji picker moves here from the Annotate tab. You can also upload your own logos and images (PNG, JPEG, WebP, GIF or SVG); the editor keeps them in a per-site library in your browser. Stickers and emoji can be moved, resized without distortion, rotated, nudged with the arrow keys and undone like any other edit.
- f5fd9e7: Save as WebP in Safari. Safari's canvas can't write WebP, so the editor now encodes it with the browser's own VP8 video encoder (WebCodecs) and wraps the frame in a WebP file itself. Transparency is kept. Chrome, Edge and Firefox keep using their canvas encoder. Nothing is downloaded and no request leaves the browser. Images wider or taller than the video encoder allows (16383 px in Safari) are saved as PNG instead.

### Patch Changes

- a4282a6: Fix the tab bar on phones, which no longer runs underneath the undo, redo, preferences and close buttons. Coordinate fields in Annotate now go back to the shape's current value when you type something that isn't a number, or a value that gets clamped, instead of staying blank or showing a number the shape doesn't use. Pressing Enter in a coordinate field now applies the value and keeps focus in the field.
- c5c2c52: Flipping an image no longer mirrors the stickers, emoji and text you placed before the flip. They move to the mirrored spot and stay readable, both in the Flip tab preview and in the saved image.
- 53771a3: Clicking a second tab while the editor is still applying the previous one no longer records that edit twice. Undo and redo wait for a pending tab switch too.
- Updated dependencies [a4282a6]
- Updated dependencies [c5c2c52]
- Updated dependencies [f9cfc8e]
- Updated dependencies [f5fd9e7]
  - @magicpages/kalotyp-ui@0.3.0
  - @magicpages/kalotyp-core@0.3.0

## 0.2.6

### Patch Changes

- 94aa7f6: `'auto'` output now preserves the source image's own format instead of transcoding everything to WebP. Previously, when the runtime supported WebP, every edited image was re-encoded to WebP and Ghost served those files straight into newsletters — email clients such as Outlook Classic (Word engine) cannot decode WebP, so images broke or overflowed the layout. JPEG stays JPEG, PNG stays PNG, and so on; only a source format the runtime cannot encode falls back by alpha (JPEG for opaque, PNG otherwise). Explicit format choices are unchanged.

  Also fixed the runtime encoder-support probe: it encoded from a contextless `OffscreenCanvas`, which throws `InvalidStateError` in Chromium and made the probe report every format unsupported there. The probe now acquires a 2D context first, matching the real encode path.

- Updated dependencies [94aa7f6]
  - @magicpages/kalotyp-core@0.2.6
  - @magicpages/kalotyp-ui@0.2.6

## 0.2.5

### Patch Changes

- 1210270: Fix the editor leaving Ghost's React admin stuck after a save. `openDefaultEditor()` now returns an instance with a `destroy()` method, and the editor emits a `destroy` event whenever it tears itself down.

  Ghost's React admin — the tag detail screen and the settings image fields — tracks whether the editor is open and drives teardown itself, unlike the Ember admin and the Koenig post editor. It listens for `destroy` to learn the editor closed, and calls `destroy()` when its host component unmounts. Neither existed, so editing a tag image played out as: the edited image uploaded fine, then the tag's own Save button stayed disabled and the pencil stopped reopening the editor (the host still believed the editor was open, because Save closes without consulting `willClose`), and navigating away threw `TypeError: … destroy is not a function` out of a React cleanup effect, crashing the route.

  `destroy()` is idempotent, so calling it after the editor already closed itself is a no-op, and it is deliberately not vetoable by `willClose` — that hook guards user dismissal, and refusing a host's unmount would leak the modal into the next route. `docs/ghost-contract.md` gains a Teardown section covering both obligations.

## 0.2.4

### Patch Changes

- Updated dependencies [d2fb5da]
  - @magicpages/kalotyp-core@0.2.4
  - @magicpages/kalotyp-ui@0.2.4

## 0.2.3

### Patch Changes

- 8bb022b: Render emoji purely with the OS colour-emoji font; remove the OpenMoji SVG artwork entirely. Previously emoji could upgrade to bundled OpenMoji SVGs when the `emoji/` directory was served next to the bundle — which meant a system-emoji → SVG swap in the picker, a network request per emoji, ~5 MB of vendored SVGs, and a hosting dependency. Now the picker and the canvas both use the OS font consistently: no artwork bundled or fetched, no CDN, no `emoji/` directory, no `window.__KALOTYP_EMOJI_BASE__` / `setEmojiAssetBase`. The Ghost bundle drops ~7 KB gzip (and the package sheds the SVG directory). Emoji stay crisp within the size clamp (`EMOJI_MAX_SIZE`); the emoji list still comes from `unicode-emoji-json`.
- Updated dependencies [8bb022b]
  - @magicpages/kalotyp-core@0.2.3
  - @magicpages/kalotyp-ui@0.2.3

## 0.2.2

### Patch Changes

- 770597d: Keep emoji stickers crisp by clamping their maximum size. Emoji render with the OS colour-emoji font, which is bitmap on macOS/iOS (Apple Color Emoji, ~160px strikes) and Android/Linux (Noto); drawing a glyph larger than its native strike just upscales the bitmap and blurs. Emoji boxes are now capped at `EMOJI_MAX_SIZE` (160px, image-space) everywhere they're sized — the default placement size, corner-handle resize, and the Size coordinate input — so a sticker is never drawn past its crisp resolution. (Closes #31.)
- d038279: Emoji now work with **no bundled artwork and no CDN** on the documented "upload the JS + CSS" setup. The emoji picker previously rendered each cell as an OpenMoji SVG `<img>`; where those SVGs aren't served next to the bundle (e.g. only the two files were uploaded into Ghost's integration settings, without the sibling `emoji/` directory) the cells showed broken images. The picker now renders the OS native colour-emoji glyph as the base and only reveals the OpenMoji SVG when that artwork actually loads — matching the canvas, which already falls back to the same OS font. Result: the picker and the baked image are consistent everywhere, crisp OpenMoji is used wherever the `emoji/` directory is served, and the bundle stays ~76 KB gzip (nothing embedded, no third-party request).
- Updated dependencies [770597d]
- Updated dependencies [d038279]
  - @magicpages/kalotyp-core@0.2.2
  - @magicpages/kalotyp-ui@0.2.2

## 0.2.1

### Patch Changes

- 58ab95a: Fix an annotate selection glitch where the coordinate inputs (X / Y / Size / Angle) trapped focus. After typing a value and committing with Enter the field kept focus, so a subsequent drag-resize on the canvas left the Size field frozen at the typed value (it only refreshed after clicking outside the canvas), and Delete/Backspace edited the number field instead of removing the selected annotation. A pointer interaction on the stage now blurs a focused coordinate input, so the field syncs live with the drag, Delete removes the shape, and the selection no longer feels "stuck". Typing a value and pressing Delete _inside_ the field still edits the number, as before.
- e5dd04c: Fix two annotate bugs:

  - **Text:** pressing Enter now inserts a newline (text annotations are multi-line). Commit the text by clicking outside the editor or with Cmd/Ctrl+Enter — previously Enter closed the editor. Multi-line text, including empty and trailing lines, now stays aligned with the caret while editing (the inline editor is a `<textarea>`, so its content round-trips as clean `\n` text instead of drifting).
  - **Emoji:** artwork now loads from the same origin the bundle was served from — the editor resolves the `emoji/` directory relative to its own URL (`import.meta.url`), so stickers work out of the box on hosted installs with no CDN and no per-site config. Previously the default `/emoji/` path resolved against the Ghost site root and 404'd. The Ghost bundle is now published as an ES module (every host already loads it via dynamic `import()`); to serve the SVGs from elsewhere, set `window.__KALOTYP_EMOJI_BASE__` or call `setEmojiAssetBase`.

- Updated dependencies [58ab95a]
- Updated dependencies [e5dd04c]
  - @magicpages/kalotyp-ui@0.2.1
  - @magicpages/kalotyp-core@0.2.1

## 0.2.0

### Minor Changes

- fc7350d: Add an emoji sticker tool to the annotate utility. A new Emoji tool opens a searchable picker (the full set, with category tabs) and places the chosen emoji on the image as its own object: click to place, drag to move, drag a corner to resize uniformly, and drag the rotate handle (or type an angle) to rotate. Emojis render as OpenMoji vector artwork — crisp at any size and identical across platforms — loaded on demand from same-origin assets shipped with the package, with the OS emoji font as a fallback. The picker scrolls without zooming the image.
- 7e4c16f: Rework the text annotation tool. Text shapes gain a font family picker (the same set Ghost loads from fonts.bunny.net), bold/italic toggles, alignment buttons, and a font-size control in the panel. Clicking an existing text annotation with the text tool re-opens its editor instead of stacking a new one, and the inline editor no longer shows a duplicate selection frame while editing. Text size is set from the panel rather than by dragging handles.

### Patch Changes

- Updated dependencies [fc7350d]
- Updated dependencies [7e4c16f]
  - @magicpages/kalotyp-core@0.2.0
  - @magicpages/kalotyp-ui@0.2.0

## 0.1.2

### Patch Changes

- 12ac8f6: Upgrade the build toolchain to latest stable (TypeScript 6, Vite 8, Vitest 4, Biome 2.4, jsdom 29) and clear all dependency audit alerts. No public API or runtime behaviour changes; the Ghost bundle still ships `kalotyp.js` plus a standalone `kalotyp.css`.
- Updated dependencies [12ac8f6]
  - @magicpages/kalotyp-core@0.1.2
  - @magicpages/kalotyp-ui@0.1.2

## 0.1.1

### Patch Changes

- Fix the published dependency ranges. 0.1.0 was published with `npm publish`,
  which left the internal `workspace:*` protocol in the manifests verbatim, so
  `npm install @magicpages/kalotyp` failed with `EUNSUPPORTEDPROTOCOL`. Republished
  via `pnpm publish`, which rewrites those to real version ranges. (The CDN bundle
  was unaffected — it inlines its dependencies at build time.)
- Updated dependencies
  - @magicpages/kalotyp-core@0.1.1
  - @magicpages/kalotyp-ui@0.1.1

## 0.1.0

### Minor Changes

- d38e55b: First public release of Kalotyp — an MIT-licensed image editor that drops into Ghost CMS through the standard Settings → Integrations → Pintura flow.

  What's in v0.1.0:

  - **The integration contract.** Kalotyp satisfies the integration surface Ghost's admin actually invokes: `window.pintura.openDefaultEditor`, the `process` event with a `{ dest: File }` payload, the `loaderror` and `willClose` callbacks, every documented option key, the two class hooks Ghost's runtime requires to theme and dismiss the editor, and the locale callbacks Ghost uses to override frame preset labels. Everything else Kalotyp renders uses its own `kalotyp-*` namespace. No changes to Ghost itself are required.
  - **A focused tool set.** Crop (with aspect-ratio presets), rotate (quarter-turn + free-angle straighten), flip, resize, finetune (six tone adjustments), six filter presets, annotate (text /rect / ellipse / arrow / freehand / highlight), redact (pixelate / blur / solid fill), frame (five presets with colour control).
  - **A destructive-edit model.** Each tool, when you leave its tab, bakes its result into a working image. The next tool sees the baked composite. The save chain is the order you actually used the tools.
  - **Editor extras beyond the contract.** Output popover with format conversion (Auto / PNG / JPEG / WebP / AVIF) and a quality slider, EXIF auto-orient on load, per-site Preferences in LocalStorage,and a keyboard cheatsheet (`?`).
  - **Accessibility.** Full keyboard surface (Tab through controls, arrow-key nudging for annotations and redactions, keyboard placement of shapes, Esc to dismiss, Ctrl+Z / Ctrl+Shift+Z undo / redo). Focus trap, polite live region announcer, ARIA dialog / tablist / tabpanel / radiogroup wiring. axe-core clean on every surface.
  - **Mobile.** Touch-emulated viewport gestures, WCAG 2.5.5 touch targets, responsive layout for narrow screens.
  - **Engineered for adoption.** Under 50 KB gzipped (budget 300 KB), no runtime dependencies in the published bundle, no telemetry, no license keys.

  Install: upload `kalotyp.js` and `kalotyp.css` to Ghost's **Settings → Integrations → Pintura**, toggle the integration on, save. That's the entire setup.

### Patch Changes

- Updated dependencies [d38e55b]
  - @magicpages/kalotyp-core@0.1.0
  - @magicpages/kalotyp-ui@0.1.0
