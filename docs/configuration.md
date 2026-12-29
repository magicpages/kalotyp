# Configuration

Most people don't need this page. Uploading the two files, as described in the [README](../README.md#install-it), is enough. This is for you if you want to load Kalotyp from a CDN or your site has a strict content security policy.

## Load Kalotyp from a CDN

Ghost's upload fields don't accept a URL, but its config does. Turn the integration on under **Settings → Integrations → Pintura**, then use one of these two options and restart Ghost.

As environment variables, for example in Docker:

```bash
pintura__js=https://cdn.jsdelivr.net/npm/@magicpages/kalotyp@0.4.0/dist/kalotyp.js
pintura__css=https://cdn.jsdelivr.net/npm/@magicpages/kalotyp@0.4.0/dist/kalotyp.css
```

Or in `config.production.json`:

```json
{
  "pintura": {
    "js": "https://cdn.jsdelivr.net/npm/@magicpages/kalotyp@0.4.0/dist/kalotyp.js",
    "css": "https://cdn.jsdelivr.net/npm/@magicpages/kalotyp@0.4.0/dist/kalotyp.css"
  }
}
```

These links stay on version 0.4.0 until you change the number. You'll find the newest one on the [releases page](https://github.com/magicpages/kalotyp/releases/latest). If you'd rather get updates automatically, leave out `@0.4.0`.

The same files are on unpkg, at `https://unpkg.com/@magicpages/kalotyp/dist/kalotyp.js` and `kalotyp.css`.

## Fonts and content security policies

The text tool offers the same web fonts as Ghost's admin. They load from [fonts.bunny.net](https://fonts.bunny.net) when you open the Annotate tab.

If your site has a content security policy, allow `fonts.bunny.net` in `style-src` and `font-src`. Without it, Kalotyp uses your system font, and so does the saved picture.

## Stickers

Your own stickers are saved in your browser, so they don't follow you to another device.

They're also tied to the address your images load from. If some of your images come from a CDN on another domain, those get their own sticker collection.

Emoji come from your operating system. They look a little different on a Mac than on Windows, but once you save, everyone sees the same picture. Emoji can't be scaled up endlessly, because they'd turn blurry on most systems.
