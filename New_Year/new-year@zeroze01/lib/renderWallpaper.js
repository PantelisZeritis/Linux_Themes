// Renders a still of the scene to a PNG, for the overview (see wallpaper.js):
//   gjs -m renderWallpaper.js OUT.png day|night WIDTH HEIGHT SCALE SEED YEAR DAYLIGHT LIT(0|1)
// WIDTH and HEIGHT are logical pixels; SCALE is the monitor's scale factor.
import Cairo from 'cairo';
import GLib from 'gi://GLib';

import {layoutScene, paintScene, PALETTES} from './scenePainter.js';

const [out, mode, w, h, scaleArg, seed, year, daylight, lit] = ARGV;
const scale = Number(scaleArg);
const surface = new Cairo.ImageSurface(Cairo.Format.RGB24,
    Math.round(Number(w) * scale), Math.round(Number(h) * scale));
const cr = new Cairo.Context(surface);
cr.scale(scale, scale);
paintScene(cr, layoutScene(Number(w), Number(h), Number(seed), Number(year), Number(daylight)),
    PALETTES[mode], lit === '1');

// Write to a temporary name and rename, so a half-written file is never loaded.
surface.writeToPNG(`${out}.tmp`);
GLib.rename(`${out}.tmp`, out);
