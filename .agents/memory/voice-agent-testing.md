---
name: Live voice verification limits
description: Distinguish real agent verification from synthetic browser audio checks.
---
The automated browser can open an ElevenLabs websocket and receive agent messages while its AudioWorklet module loader remains unresolved. A synthetic microphone alone does not prove live browser audio works.

**Why:** The automated browser had no microphone; even a fresh synthetic stream for each getUserMedia request could not complete audio setup. A standalone AudioWorklet probe also hung.

**How to apply:** Check audio capability before opening paid sessions, report browser-audio verification limits honestly, and verify conversation memory and transcript extraction separately through actual provider sessions. Do not call an API-only test an end-to-end voice test.
