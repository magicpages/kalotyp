# Security policy

## Found a security problem?

Please don't open a public issue for it. Tell us privately instead:

- through GitHub's [private vulnerability reporting](https://github.com/magicpages/kalotyp/security/advisories/new), or
- by email to **jannis@magicpages.co**.

We'll get back to you within a few business days and keep you posted on the fix. Once it's released we're happy to credit you, unless you'd rather stay anonymous.

## What we're most interested in

Kalotyp runs entirely in the browser, and the published files have no runtime dependencies. These problems matter most:

- Scripts that run because of an image's metadata, its file name or an editor option (DOM-based XSS).
- An image or option that makes the editor send data somewhere. The only thing Kalotyp loads from another server is the text tool's fonts, from fonts.bunny.net.
- Something you redacted that can still be recovered from the saved picture.

Scanner alerts about our build and test tools (Vite, Vitest, Playwright and so on) don't affect your site, because none of them end up in `kalotyp.js` or `kalotyp.css`. We keep them up to date with Dependabot anyway.

## Which versions get fixes

The latest release. We don't backport fixes to older versions, so updating is the way to get them.
