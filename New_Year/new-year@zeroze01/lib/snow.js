// A light snowfall on the desktop only, behind the windows. All flakes share
// one small image and are moved by one slow timer, which stops while no desktop
// is visible. (A widget per flake on the frame clock cost four times as much.)

import Clutter from 'gi://Clutter';
import Cogl from 'gi://Cogl';
import GLib from 'gi://GLib';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {desktopHidden} from './scenery.js';

const REFERENCE_AREA = 1920 * 1080;
const INTERVAL = 45;            // ms; the flakes move at most 3 px per step
const MAX_STEP = 1 / 10;        // s
const SPRITE = 16;

// A soft white dot, as premultiplied RGBA.
function makeSprite() {
    const data = new Uint8Array(SPRITE * SPRITE * 4);
    const c = (SPRITE - 1) / 2;
    for (let i = 0; i < SPRITE * SPRITE; i++) {
        const d = Math.hypot(i % SPRITE - c, Math.floor(i / SPRITE) - c) / (SPRITE / 2);
        data.fill(Math.round(255 * Math.max(0, Math.min(1, (1 - d) * 2.5))), i * 4, i * 4 + 4);
    }
    const content = St.ImageContent.new_with_preferred_size(SPRITE, SPRITE);
    content.set_bytes(global.stage.context.get_backend().get_cogl_context(),
        new GLib.Bytes(data), Cogl.PixelFormat.RGBA_8888_PRE, SPRITE, SPRITE, SPRITE * 4);
    return content;
}

export class Snow {
    constructor(settings, clock) {
        this._settings = settings;
        this._clock = clock;
        this._fields = [];
        this._key = null;
        this._last = 0;

        // Created after the scenery, so it sits above it in the same group.
        this.actor = new Clutter.Actor({name: 'new-year-snow', reactive: false});
        Main.layoutManager._backgroundGroup.add_child(this.actor);

        this._sprite = makeSprite();
        this._timerId = 0;

        this._unwatch = clock.watch(() => this._sync());
        this._settingsId = settings.connect('changed::snow-enabled', () => this._sync());
        this._monitorsId = Main.layoutManager.connect('monitors-changed', () => {
            this._key = null;
            this._sync();
        });
        // Windows covering the desktop pause the snow.
        this._pollId = GLib.timeout_add(GLib.PRIORITY_LOW, 1000, () => {
            this._syncRunning();
            return GLib.SOURCE_CONTINUE;
        });
        this._sync();
    }

    destroy() {
        GLib.source_remove(this._pollId);
        this._unwatch();
        this._settings.disconnect(this._settingsId);
        Main.layoutManager.disconnect(this._monitorsId);
        this._stop();
        this._fields = [];
        this.actor.destroy();
        this.actor = null;
    }

    _sync() {
        const {state} = this._clock;
        const count = state.on && this._settings.get_boolean('snow-enabled') ? state.flakes : 0;
        if (count !== this._key) {
            this._key = count;
            this._fields = [];
            this.actor.destroy_all_children();
            if (count > 0)
                Main.layoutManager.monitors.forEach(monitor => this._addField(monitor, count));
        }
        this._syncRunning();
    }

    _addField(monitor, count) {
        const {x, y, width, height, index} = monitor;
        const box = new Clutter.Actor({x, y, width, height, clip_to_allocation: true, reactive: false});
        this.actor.add_child(box);
        const flakes = [];
        const total = Math.round(count * width * height / REFERENCE_AREA);
        for (let i = 0; i < total; i++) {
            const depth = Math.random();
            const size = Math.round((2 + depth * 4) * height / 1080);
            const actor = new Clutter.Actor({
                width: size + 2, height: size + 2, reactive: false,
                opacity: Math.round(110 + depth * 130), content: this._sprite,
            });
            box.add_child(actor);
            flakes.push({
                actor, x: Math.random() * width, y: Math.random() * height,
                speed: (22 + depth * 38) * height / 1080,
                sway: 6 + Math.random() * 14, rate: 0.3 + Math.random() * 0.5, phase: Math.random() * 6.3,
            });
        }
        this._fields.push({index, width, height, flakes, hidden: false});
    }

    _syncRunning() {
        let any = false;
        for (const field of this._fields) {
            field.hidden = desktopHidden(field.index);
            any ||= !field.hidden;
        }
        const run = any && this.actor.mapped && St.Settings.get().enable_animations;
        if (!run) {
            this._stop();
        } else if (!this._timerId) {
            this._timerId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, INTERVAL, () => {
                this._onFrame();
                return GLib.SOURCE_CONTINUE;
            });
        }
    }

    _stop() {
        if (this._timerId)
            GLib.source_remove(this._timerId);
        this._timerId = 0;
    }

    _onFrame() {
        const now = GLib.get_monotonic_time() / 1e6;
        const step = now - this._last;
        this._last = now;
        const dt = Math.min(step, MAX_STEP);
        for (const {width, height, flakes, hidden} of this._fields) {
            if (hidden)
                continue;
            for (const f of flakes) {
                f.y += f.speed * dt;
                if (f.y > height) {
                    f.y = -8;
                    f.x = Math.random() * width;
                }
                f.actor.set_translation(f.x + Math.sin(now * f.rate + f.phase) * f.sway, f.y, 0);
            }
        }
    }
}
