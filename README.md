# Kalotyp

Kalotyp is a free, open-source image editor for [Ghost](https://ghost.org). Once it's installed, you can crop a photo, add an arrow or hide a phone number without leaving your post.

**[Try it in your browser](https://magicpages.github.io/kalotyp/)**. No Ghost site needed.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/crop-dark.webp">
  <img src="docs/images/crop-light.webp" alt="Kalotyp open in Ghost, cropping a mountain photo to 16:9">
</picture>

The name comes from the Greek *kalos* (beautiful) and *typos* (impression). Say it like "KAL-oh-tip".

## Using it

Hover over an image in your post and click the pencil. Kalotyp opens, you make your changes, and **Save and close** puts the edited picture back in your post.

![A Ghost post with the pencil button in the top right corner of the feature image](docs/images/edit-button.webp)

It works on feature images, on images inside your posts, and on most other places where Ghost lets you upload a picture.

## What you can do with it

### Point something out

Add text, arrows, boxes, circles, highlights or a freehand scribble. You can move and change them until you switch to another tool, and undo always works.

![White text and an arrow pointing at a mountain peak](docs/images/annotate.webp)

### Hide something private

Drag a box over a name, an address or a booking code, then pixelate it, blur it or paint it over. For anything sensitive, use Solid fill.

![A boarding pass with the name pixelated, the booking code blurred and the ticket number blacked out](docs/images/redact.webp)

The hidden part is really gone from the saved picture. Kalotyp also removes the photo's metadata and gives the file a random name. The picture you first uploaded stays on your Ghost server, though, so anyone who already has its link can still open it.

### Change the mood

Pick one of six filters, or adjust brightness, contrast, saturation, exposure, clarity and gamma yourself.

![The filter tab with a black and white version of the photo](docs/images/filter.webp)

### Add a sticker

There are ready-made labels for AI-generated and AI-modified images, a searchable emoji picker, and room for your own logo.

![An "AI modified" label in the corner of a photo](docs/images/sticker.webp)

### And the basics

You can also rotate, flip, resize and frame your pictures. All of it works on a phone and with just a keyboard, and the editor follows Ghost's light or dark mode.

<img src="docs/images/phone.webp" alt="Kalotyp on a phone" width="300">

## Install it

If your site is hosted with [Magic Pages](https://www.magicpages.co), Kalotyp is already there. If you host Ghost yourself, it takes two files:

1. Download [`kalotyp.js`](https://github.com/magicpages/kalotyp/releases/latest/download/kalotyp.js) and [`kalotyp.css`](https://github.com/magicpages/kalotyp/releases/latest/download/kalotyp.css).
2. In Ghost, go to **Settings → Integrations → Pintura** and turn it on.
3. Upload `kalotyp.js` as the script and `kalotyp.css` as the styles.

Open a post, hover over an image, and the pencil is there. To update later, upload the two new files the same way.

Prefer to load the files from a CDN, so you don't have to upload them again for each update? [Here's how](docs/configuration.md).

> **Why does it say Pintura?** That's the name Ghost gave its slot for image editors. Kalotyp is an independent project. It isn't affiliated with or endorsed by Pintura.

## Your pictures stay yours

Editing happens in your browser. The picture only goes to your own Ghost site, when you save. There's no tracking.

Kalotyp removes metadata such as the GPS location when you save. To keep it, click the arrow next to **Save and close**. That works for JPEGs you save as JPEG, as long as you haven't redacted anything. You can pick a different file format and quality there, too.

The one thing it loads from elsewhere is a set of fonts for the text tool. They come from [Bunny Fonts](https://fonts.bunny.net), and only when you open the Annotate tab.

## Something not working?

[Open an issue](https://github.com/magicpages/kalotyp/issues) and tell us what you did and what happened. A screenshot helps a lot. If you've found a security problem, please [report it privately](SECURITY.md).

One limit to know about: Kalotyp won't open pictures larger than 120 megapixels, or wider or taller than 16,384 pixels. It shows a message when that happens.

## For developers

You need Node.js and pnpm. No Ghost required:

```bash
pnpm install
pnpm dev    # opens a playground at http://localhost:5173
```

The code is split into three packages: `packages/core` does the image work, `packages/ui` is what you see, and `packages/ghost` connects both to Ghost and builds the two files. Together they're about 88 KB gzipped, with no runtime dependencies.

Please read [CONTRIBUTING.md](CONTRIBUTING.md) before you open a pull request, especially the clean-room policy. [How Ghost talks to the editor](docs/ghost-contract.md) is written down as well.

## License

[MIT](LICENSE). Use it, change it, share it.
