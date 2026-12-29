---
"@magicpages/kalotyp-core": minor
"@magicpages/kalotyp-ui": patch
"@magicpages/kalotyp": patch
---

Saved pictures come out right in four more cases. Straightening a photo that was turned by 90 degrees keeps the full frame instead of a small cut-out. See-through areas turn white in a JPEG, not black. Resizing with the ratio locked no longer distorts the picture at the 8000 px limit. Text waits up to a few seconds for its web font, so a slow connection no longer saves it in the system font. In core, `setPercent` and `setLockAspect` take the size of the picture.
