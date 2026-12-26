# New Year Theme

A GNOME Shell 51 extension that replaces the wallpaper with New Year at the lake, the valley from the Winter theme a week later.

| Dates | What happens |
|---|---|
| 26–31 Dec | The year sign is mostly dark, with the odd distant firework |
| 31 Dec, from 23:00 | Live countdown |
| 1 Jan, 00:00 | The sign lights up, with ten minutes of fireworks |
| 1–6 Jan | "Happy <year>" and regular fireworks |
| 7–31 Jan | Fireworks thin out and stop after the 15th, with more snow |
| 1 Feb | Turns itself off until 26 December; the normal wallpaper is back |

It follows the light and dark style. Fireworks need the night scene, which is always used from 23:00 to 01:00 on New Year's Eve. The wallpaper setting is never changed.

The New Year tile in Quick Settings switches it on and off, along with each effect. **Preview Midnight** in its menu plays the countdown and show for a minute.

Turn off the Winter theme while using this one: both draw over the desktop.

## Install

    make install    # links it into ~/.local/share/gnome-shell/extensions
    # log out and back in
    make enable

`make disable` and `make uninstall` undo it.

## Development

`make check`, `make test` (dates), `make scene` (stills without a shell), `make preview` (throwaway headless shell; options in `tools/preview.sh`). The drawing is in `lib/scenePainter.js` and `lib/fireworks.js`, the calendar in `lib/season.js`. Bump `RENDER_VERSION` in `lib/wallpaper.js` when the drawing changes.
