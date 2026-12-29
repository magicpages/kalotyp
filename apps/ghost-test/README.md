# Testing Kalotyp in a real Ghost

These tests start an actual Ghost, install Kalotyp the way you would under **Settings → Integrations**, and edit pictures in a real post. They run in Playwright.

## Run them

1. Start Ghost in Docker:

   ```bash
   pnpm --filter @magicpages/kalotyp-ghost-test ghost:up
   ```

2. Open http://localhost:2368/ghost and create the owner account. The tests can't do this for you, but you only have to do it once.
3. Build Kalotyp:

   ```bash
   pnpm --filter @magicpages/kalotyp build
   ```

4. Run the tests with the account you just created:

   ```bash
   GHOST_ADMIN_EMAIL=you@example.com \
   GHOST_ADMIN_PASSWORD='<password>' \
   pnpm --filter @magicpages/kalotyp-ghost-test test
   ```

If the tests that need Ghost show up as skipped, the email or password is missing.

## Settings

| Variable | What it's for | Default |
| --- | --- | --- |
| `GHOST_ADMIN_EMAIL`, `GHOST_ADMIN_PASSWORD` | Your Ghost login | none |
| `GHOST_BASE_URL` | Where Ghost runs | `http://localhost:2368` |
| `KALOTYP_JS_URL`, `KALOTYP_CSS_URL` | Where Ghost loads Kalotyp from | `http://localhost:5174/kalotyp.js` and `.css` |

## What the tests cover

| File | What it checks |
| --- | --- |
| `contract.spec.ts` | Ghost can load the editor, gets the edited file back, and the editor closes after saving |
| `transform.spec.ts` | Crop, rotate, flip and resize |
| `annotate.spec.ts` | Placing and editing text, shapes, arrows, drawings and highlights |
| `filter.spec.ts`, `finetune.spec.ts` | The filter and color adjustment panels |
| `redact.spec.ts` | Redacted text can't be read in the saved file |
| `mobile.spec.ts`, `zoom.spec.ts` | Touch gestures, panning and zooming |
| `axe.spec.ts` | No accessibility violations in any panel |
| `keyboard-only.spec.ts` | You can use the whole editor without a mouse |

The redact, axe and keyboard tests don't need Ghost, so they also run in CI. They use the small page in `tests/fixtures/axe-host/`. The test picture is `tests/fixtures/feature.png`.
