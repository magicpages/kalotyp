---
"@magicpages/kalotyp-core": patch
"@magicpages/kalotyp-ui": patch
"@magicpages/kalotyp": patch
---

Redaction now hides what it covers. Blur left large text readable on big photos, and see-through pictures showed the original through blur and pixelation; both are averaged down far enough now. A redacted picture is saved under a random file name, because the old name led to the original file, and always without the original's metadata, such as where it was taken. With "strip metadata" turned off, a saved JPEG no longer keeps the embedded thumbnail and maker note, which can show the picture before it was cropped or redacted.
