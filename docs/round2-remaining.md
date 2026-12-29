# Round 2 polish: what is left

Independent review of the build before these fixes: 30/40 design, 15/20 technical. Targets: 35 and 17.

Fixed in source: F1 (hero brief shows only confirmed words), F2 ("no rush"), F3 (scrubber after a throw), F4 (hero crop, seen at 1440 and 390 only), F11 (built-in rules misfiling), F10 (loading overlap, layout shift, heading sizes; not rechecked in a build).

Still open:
- F3: `aria-valuetext` on the scrubber ("Message", "Gate", "Brief").
- F4: check 768, 1024 and 360. At 1440, "simple" briefly crosses "for my" in mid-flight.
- F5: focus falls to the page after removing a question (`brief-pane.tsx`). Move it to the next row or Undo Remove.
- F6: gate pill and clarity ring labels must start with their visible words; keep a screen-reader h2 for the Review pane on phones.
- F7: "7 quotes found", "2 of 7 settled, 1 partly", plain words in the proof readout, "Not ready to price".
- F8: 2x2 sample grid on phones, short gate pill on phones, Lab & Tools wrapping at 768.
- F9: one colour for the exclusion flag on both pages; PII marks should not be amber.
- F12: 32px touch targets on phones.
- Rebuild, rerun every browser check, then audit pass 2 and a second independent score.
