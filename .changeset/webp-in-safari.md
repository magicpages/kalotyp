---
"@magicpages/kalotyp-core": minor
"@magicpages/kalotyp-ui": minor
"@magicpages/kalotyp": minor
---

Save as WebP in Safari. Safari's canvas can't write WebP, so the editor now encodes it with the browser's own VP8 video encoder (WebCodecs) and wraps the frame in a WebP file itself. Transparency is kept. Chrome, Edge and Firefox keep using their canvas encoder. Nothing is downloaded and no request leaves the browser. Images wider or taller than the video encoder allows (16383 px in Safari) are saved as PNG instead.
