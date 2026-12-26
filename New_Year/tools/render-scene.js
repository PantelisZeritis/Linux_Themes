// Renders the scene to a PNG without a running shell, or times the drawing:
//   gjs -m tools/render-scene.js OUT.png day|night [DATE] [fireworks|bench] [WIDTH] [HEIGHT]
// DATE is like 2027-01-01T00:05 and decides the year, sign and sun.
import Cairo from 'cairo';
import GLib from 'gi://GLib';

import {rng} from '../new-year@zeroze01/lib/draw.js';
import {Fireworks} from '../new-year@zeroze01/lib/fireworks.js';
import * as P from '../new-year@zeroze01/lib/scenePainter.js';
import {season} from '../new-year@zeroze01/lib/season.js';

const [out, mode = 'night', date = '2027-01-01T00:05', extra = '', w = '1920', h = '1080'] = ARGV;
const [width, height] = [Number(w), Number(h)];
const state = season(new Date(date));
const pal = P.PALETTES[mode];
const scene = P.layoutScene(width, height, 2024, state.year, state.daylight);
const surface = new Cairo.ImageSurface(Cairo.Format.ARGB32, width, height);
const cr = new Cairo.Context(surface);

const fw = new Fireworks(width, height, scene.skyBottom, rng(5));
const spots = [[0.2, 0.25, 'peony', 0], [0.4, 0.17, 'willow', -1], [0.57, 0.3, 'double', 0.2],
    [0.72, 0.2, 'ring', 0], [0.88, 0.32, 'peony', -0.3], [0.32, 0.4, 'double', 0.7]];
for (const [x, y, kind, born] of spots)
    fw.launch(born, {x: x * width, y: y * height, kind});

if (extra === 'bench') {
    const small = new Cairo.ImageSurface(Cairo.Format.ARGB32, width / 2, scene.skyBottom / 2);
    const start = GLib.get_monotonic_time();
    for (let i = 0; i < 60; i++) {
        const c = new Cairo.Context(small);
        c.scale(0.5, 0.5);
        fw.paint(c, 1.6 + i / 60);
        c.$dispose();
    }
    print(`6 shells at half size: ${((GLib.get_monotonic_time() - start) / 60000).toFixed(2)} ms per frame`);
} else if (extra === 'fireworks') {
    const layer = f => { cr.save(); f(); cr.restore(); };
    layer(() => P.paintSkyLayer(cr, scene, pal));
    layer(() => {
        // Half resolution, scaled up, as in the shell.
        const small = new Cairo.ImageSurface(Cairo.Format.ARGB32, width / 2, scene.skyBottom / 2);
        const sc = new Cairo.Context(small);
        sc.scale(0.5, 0.5);
        fw.paint(sc, 2);
        cr.scale(2, 2);
        cr.setSourceSurface(small, 0, 0);
        cr.paint();
    });
    layer(() => P.paintBackdrop(cr, scene, pal));
    layer(() => {
        P.clipToLake(cr, scene);
        fw.paintReflection(cr, 2, scene.shoreY, scene.land.lake.visible);
    });
    layer(() => P.paintLandLayer(cr, scene, pal));
    layer(() => { cr.translate(scene.signBox.x, scene.signBox.y); P.paintSignLights(cr, scene, 1, state.lit); });
    layer(() => { cr.translate(scene.fireBox.x, scene.fireBox.y); P.paintFire(cr, scene, 3); });
    surface.writeToPNG(out);
} else {
    P.paintScene(cr, scene, pal, state.lit);
    surface.writeToPNG(out);
}
