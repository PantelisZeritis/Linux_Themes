// Fireworks as pure functions of time, drawn with Cairo (no shell imports).
// All sparks of a shell share one colour and one fade, so each shell needs
// only a few strokes however many sparks it has.

import Cairo from 'cairo';

import {TAU, hex} from './draw.js';

const RISE = 1.15;              // s from launch to burst
const COLORS = ['#ff5a6e', '#ffd166', '#5ad1ff', '#8dff9a', '#c58bff', '#ff9e4a', '#ff8ad8'];
const GOLD = '#ffc55c';

export class Fireworks {
    // `u` is the monitor height / 1080; `ground` is where rockets start.
    constructor(width, height, ground, random = Math.random) {
        this._width = width;
        this._height = height;
        this._ground = ground;
        this._u = height / 1080;
        this._random = random;
        this._shells = [];
    }

    get busy() {
        return this._shells.length > 0;
    }

    get count() {
        return this._shells.length;
    }

    clear() {
        this._shells = [];
    }

    // `distant` shells are small and burst low over the mountains.
    launch(t, {distant = false, x, y, kind} = {}) {
        const r = this._random;
        kind ??= ['peony', 'peony', 'double', 'ring', 'willow'][Math.floor(r() * 5)];
        x ??= this._width * (0.08 + r() * 0.84);
        y ??= this._height * (distant ? 0.36 + r() * 0.12 : 0.13 + r() * 0.27);
        const radius = (distant ? 55 + r() * 35 : 130 + r() * 110) * this._u;
        const color = kind === 'willow' ? GOLD : COLORS[Math.floor(r() * COLORS.length)];
        const layers = [];

        const sphere = (count, size, c) => {
            const sparks = [];
            for (let i = 0; i < count; i++) {
                // Evenly over a sphere, seen from the side.
                const z = r() * 2 - 1;
                const a = r() * TAU;
                const flat = Math.sqrt(1 - z * z) * (0.9 + r() * 0.14);
                sparks.push([Math.cos(a) * flat * size, Math.sin(a) * flat * size]);
            }
            layers.push({sparks, color: hex(c)});
        };
        const count = distant ? 40 : 100;
        if (kind === 'ring') {
            const tilt = r() * Math.PI;
            const sparks = [];
            for (let i = 0; i < 44; i++) {
                const a = TAU * i / 44;
                const px = Math.cos(a);
                const py = Math.sin(a) * 0.38;
                sparks.push([px * Math.cos(tilt) - py * Math.sin(tilt), px * Math.sin(tilt) + py * Math.cos(tilt)]);
            }
            layers.push({sparks, color: hex(color)});
            sphere(Math.round(count * 0.4), 0.45, GOLD);
        } else {
            sphere(count, 1, color);
            if (kind === 'double')
                sphere(Math.round(count * 0.5), 0.5, COLORS[Math.floor(r() * COLORS.length)]);
        }

        this._shells.push({
            born: t, x, y, x0: x + (r() - 0.5) * 120 * this._u, radius, layers,
            tint: hex(color),
            life: kind === 'willow' ? 3.4 : 2.3,
            drop: (kind === 'willow' ? 17 : 13) * this._u,
            tail: kind === 'willow' ? 0.42 : 0.17,
            thick: (distant ? 1.3 : 2) * this._u,
        });
    }

    // Forgets shells that have burnt out.
    prune(t) {
        this._shells = this._shells.filter(s => t - s.born < RISE + s.life);
    }

    paint(cr, t) {
        cr.setOperator(Cairo.Operator.ADD);
        this._paint(cr, t, 1, true);
    }

    // The sky squeezed into the strip of ice below `shore` (the true mirror
    // image of a high burst would lie far below the visible lake).
    paintReflection(cr, t, shore, depth) {
        cr.setOperator(Cairo.Operator.ADD);
        cr.translate(0, shore);
        cr.scale(1, -depth / this._ground);
        cr.translate(0, -this._ground);
        this._paint(cr, t, 0.5, false);
    }

    _paint(cr, t, strength, detail) {
        // Butt caps and fast antialiasing: a fraction of the cost of round
        // caps, and no visible difference on moving sparks.
        cr.setLineCap(Cairo.LineCap.BUTT);
        cr.setAntialias(Cairo.Antialias.FAST);
        for (const s of this._shells) {
            const age = t - s.born - RISE;
            if (age < -RISE)
                continue;
            if (age < 0)
                this._paintRocket(cr, s, 1 + age / RISE, strength);
            else if (age < s.life)
                this._paintBurst(cr, s, age, strength, detail);
        }
    }

    _paintRocket(cr, s, f, strength) {
        const at = k => {
            const e = 1 - (1 - k) ** 2;
            return [s.x0 + (s.x - s.x0) * k, this._ground + (s.y - this._ground) * e];
        };
        const [x1, y1] = at(f);
        const [x0, y0] = at(Math.max(0, f - 0.12));
        const trail = new Cairo.LinearGradient(x0, y0, x1, y1 - 0.1);
        trail.addColorStopRGBA(0, 1, 0.7, 0.3, 0);
        trail.addColorStopRGBA(1, 1, 0.9, 0.65, 0.8 * strength * (1 - f * 0.5));
        cr.setSource(trail);
        cr.setLineWidth(s.thick);
        cr.moveTo(x0, y0);
        cr.lineTo(x1, y1);
        cr.stroke();
    }

    _paintBurst(cr, s, age, strength, detail) {
        const f = age / s.life;
        const fade = (1 - f) ** 1.3 * strength;

        // The flash, settling into a soft glow. Gradients are by far the most
        // expensive part, so the glow is compact and gone by mid-life.
        if (f < 0.5) {
            const glowR = s.radius * 0.95;
            const flash = (0.5 * Math.exp(-age * 9) + 0.2 * (1 - 2 * f) ** 2) * strength;
            const glow = new Cairo.RadialGradient(s.x, s.y, 0, s.x, s.y, glowR);
            glow.addColorStopRGBA(0, ...s.tint, flash);
            glow.addColorStopRGBA(0.4, ...s.tint, flash * 0.4);
            glow.addColorStopRGBA(1, ...s.tint, 0);
            cr.setSource(glow);
            cr.newSubPath();
            cr.arc(s.x, s.y, glowR, 0, TAU);
            cr.fill();
        }

        // Sparks fly out fast, are stopped by the air, then sink.
        const reach = a => s.radius * (1 - Math.exp(-a * 3.2));
        const sink = a => s.drop * a * a;
        const before = Math.max(0, age - s.tail * (1 + f));
        const [r1, y1, r0, y0] = [reach(age), sink(age), reach(before), sink(before)];
        const dot = s.thick * 1.3;
        for (const {sparks, color} of s.layers) {
            const trace = head => {
                sparks.forEach(([dx, dy], i) => {
                    // Late on, sparks crackle: a changing few go dark.
                    if (f > 0.45 && (i * 7 + Math.floor(age * 14) * 5) % 11 < (f - 0.45) * 14)
                        return;
                    const x = s.x + dx * r1;
                    const y = s.y + dy * r1 + y1;
                    if (head) {
                        cr.rectangle(x - dot / 2, y - dot / 2, dot, dot);
                    } else {
                        cr.moveTo(s.x + dx * r0, s.y + dy * r0 + y0);
                        cr.lineTo(x, y);
                    }
                });
            };
            trace(false);
            cr.setSourceRGBA(...color, Math.min(1, fade * 1.15));
            cr.setLineWidth(s.thick);
            cr.stroke();
            if (detail) {
                trace(true);
                cr.setSourceRGBA(1, 0.97, 0.88, fade);
                cr.fill();
            }
        }
    }
}
