// Puts the scene on the desktop, behind every window. It covers each monitor
// completely, so the wallpaper is hidden while it is on.
//
// Static layers are painted once. Only small boxes (sign, fire) are repainted
// on a timer, and the fireworks layer only while a shell is in the air. All
// animation stops on a monitor whose desktop cannot be seen.

import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import Meta from 'gi://Meta';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {Fireworks} from './fireworks.js';
import {
    layoutScene, paintSkyLayer, paintBackdrop, paintLandLayer, clipToLake,
    paintSignLights, paintFire, PALETTES,
} from './scenePainter.js';

const FIRE_INTERVAL = 150;      // ms between frames of the bonfire
const SIGN_STEPS = 5;           // the sign's bulbs change every this many fire frames
const FIREWORK_INTERVAL = 33;   // ms between frames while a shell is in the air
const FIREWORK_SCALE = 2;       // fireworks are drawn at 1/2 resolution and scaled up
const MAX_SHELLS = 6;           // in the air at once on one monitor

const seconds = () => GLib.get_monotonic_time() / 1e6;

// True while a fullscreen or maximised window covers the monitor.
export function desktopHidden(monitor) {
    if (Main.overview.visible)
        return false;
    if (global.display.get_monitor_in_fullscreen(monitor))
        return true;
    const workspace = global.workspace_manager.get_active_workspace();
    return workspace.list_windows().some(win =>
        win.get_monitor() === monitor &&
        win.get_maximize_flags() === Meta.MaximizeFlags.BOTH &&
        win.showing_on_its_workspace());
}

export class Scenery {
    constructor(settings, clock) {
        this._settings = settings;
        this._clock = clock;
        this._views = [];
        this._key = null;
        this._phase = 0;
        this._fireTimerId = 0;
        this._launchTimerId = 0;
        this._launchKey = null;
        this._frameTimerId = 0;

        // Children of the background group stay below all windows; a new
        // wallpaper actor is always inserted at the bottom, beneath this one.
        this.actor = new Clutter.Actor({name: 'new-year-scenery', reactive: false});
        Main.layoutManager._backgroundGroup.add_child(this.actor);

        this._unwatch = clock.watch(() => this._sync());
        this._settingsIds = [
            settings.connect('changed::fireworks-enabled', () => this._sync()),
            settings.connect('changed::message-enabled', () => this._sync()),
        ];
        this._monitorsId = Main.layoutManager.connect('monitors-changed', () => {
            this._key = null;
            this._sync();
        });
        this._sync();
    }

    destroy() {
        this._unwatch();
        this._settingsIds.forEach(id => this._settings.disconnect(id));
        Main.layoutManager.disconnect(this._monitorsId);
        this._clear();
        this.actor.destroy();
        this.actor = null;
    }

    _stop(timer) {
        if (this[timer])
            GLib.source_remove(this[timer]);
        this[timer] = 0;
    }

    _clear() {
        this._stop('_fireTimerId');
        this._stop('_launchTimerId');
        this._stop('_frameTimerId');
        this._launchKey = null;
        this._views = [];
        this.actor.destroy_all_children();
    }

    _sync() {
        const {state, night} = this._clock;
        // The picture itself only depends on these; the rest is animation.
        const key = state.on ? `${state.year}-${night ? 'night' : state.daylight}` : 'off';
        if (key !== this._key) {
            this._key = key;
            this._clear();
            if (state.on)
                this._build(state, night);
        }
        if (!state.on)
            return;

        if (this._lit !== state.lit) {
            this._lit = state.lit;
            this._views.forEach(view => view.sign.queue_repaint());
        }
        this._syncMessage(state);
        this._syncFireworks(state, night);
    }

    _build(state, night) {
        const palette = PALETTES[night ? 'night' : 'day'];
        this._lit = state.lit;

        for (const monitor of Main.layoutManager.monitors) {
            const {x, y, width, height} = monitor;
            // The same seeds as the Winter theme, so it is the same valley.
            const scene = layoutScene(width, height, 2024 + monitor.index * 7919,
                state.year, state.daylight);

            const area = (box, paint, scale = 1) => {
                const actor = new St.DrawingArea({
                    x: x + box.x, y: y + box.y,
                    width: Math.ceil(box.width / scale), height: Math.ceil(box.height / scale),
                    scale_x: scale, scale_y: scale, reactive: false,
                });
                actor.connect('repaint', a => {
                    const cr = a.get_context();
                    cr.scale(1 / scale, 1 / scale);
                    paint(cr);
                    cr.$dispose();
                });
                this.actor.add_child(actor);
                return actor;
            };
            const full = {x: 0, y: 0, width, height};
            const view = {monitor: monitor.index, fireworks: new Fireworks(width, height, scene.skyBottom)};

            area(full, cr => paintSkyLayer(cr, scene, palette));
            view.message = new St.Label({
                reactive: false, visible: false,
                style: `font-weight: 300; color: rgba(255, 244, 220, 0.92); font-size: ${Math.round(height * 0.085)}px;` +
                    'text-shadow: 0 0 24px rgba(30, 20, 60, 0.55);',
            });
            // Centred across the monitor, whatever the text's width.
            const holder = new St.Bin({
                x, y: y + Math.round(height * 0.17), width, reactive: false, child: view.message,
            });
            this.actor.add_child(holder);
            view.sky = area({x: 0, y: 0, width, height: scene.skyBottom},
                cr => view.fireworks.paint(cr, seconds()), FIREWORK_SCALE);
            area(full, cr => paintBackdrop(cr, scene, palette));

            const {lake} = scene.land;
            const ice = {
                x: Math.floor(lake.left), y: Math.floor(scene.shoreY),
                width: Math.ceil(width - lake.left), height: Math.ceil(lake.visible),
            };
            view.ice = area(ice, cr => {
                if (!view.fireworks.busy)
                    return;
                cr.translate(-ice.x, -ice.y);
                clipToLake(cr, scene);
                view.fireworks.paintReflection(cr, seconds(), scene.shoreY, lake.visible);
            }, FIREWORK_SCALE);
            area(full, cr => paintLandLayer(cr, scene, palette));
            view.sign = area(scene.signBox, cr => paintSignLights(cr, scene, this._phase, this._lit));
            view.fire = area(scene.fireBox, cr => paintFire(cr, scene, seconds() % 10000));
            this._views.push(view);
        }

        let frame = 0;
        this._fireTimerId = GLib.timeout_add(GLib.PRIORITY_LOW, FIRE_INTERVAL, () => {
            const blink = ++frame % SIGN_STEPS === 0;
            if (blink)
                this._phase++;
            for (const view of this._visibleViews()) {
                view.fire.queue_repaint();
                if (blink)
                    view.sign.queue_repaint();
            }
            return GLib.SOURCE_CONTINUE;
        });
    }

    _visibleViews() {
        return this._views.filter(view => view.fire.mapped && !desktopHidden(view.monitor));
    }

    _syncMessage(state) {
        const text = this._settings.get_boolean('message-enabled') ? state.message : null;
        for (const {message} of this._views) {
            message.visible = !!text;
            if (text && message.text !== text)
                message.text = text;
        }
    }

    // Fireworks need a dark sky; the day scene has none.
    _syncFireworks(state, night) {
        const delays = night && this._settings.get_boolean('fireworks-enabled') ? state.fireworks : null;
        const key = delays ? `${state.phase}-${delays}` : null;
        if (key === this._launchKey)
            return;
        this._launchKey = key;
        this._stop('_launchTimerId');
        if (!delays)
            return;

        // The show opens with a volley.
        if (state.phase === 'show') {
            for (const view of this._visibleViews()) {
                for (let i = 0; i < 4; i++)
                    view.fireworks.launch(seconds() + i * 0.18);
            }
            this._animate();
        }
        this._scheduleLaunch(delays, state.phase === 'prep' || state.phase === 'quiet');
    }

    _scheduleLaunch([lo, hi], distant) {
        const delay = Math.round((lo + Math.random() * (hi - lo)) * 1000);
        this._launchTimerId = GLib.timeout_add(GLib.PRIORITY_LOW, delay, () => {
            this._launchTimerId = 0;
            if (St.Settings.get().enable_animations) {
                for (const view of this._visibleViews()) {
                    if (view.fireworks.count < MAX_SHELLS)
                        view.fireworks.launch(seconds(), {distant});
                }
                this._animate();
            }
            this._scheduleLaunch([lo, hi], distant);
            return GLib.SOURCE_REMOVE;
        });
    }

    // Repaints until the last shell has burnt out, then stops.
    _animate() {
        if (this._frameTimerId || !this._views.some(view => view.fireworks.busy))
            return;
        this._frameTimerId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, FIREWORK_INTERVAL, () => {
            const now = seconds();
            let busy = false;
            for (const view of this._views) {
                if (!view.fireworks.busy)
                    continue;
                view.fireworks.prune(now);
                if (desktopHidden(view.monitor))
                    view.fireworks.clear();
                // Also after the last one, to wipe the layer.
                view.sky.queue_repaint();
                view.ice.queue_repaint();
                busy ||= view.fireworks.busy;
            }
            if (busy)
                return GLib.SOURCE_CONTINUE;
            this._frameTimerId = 0;
            return GLib.SOURCE_REMOVE;
        });
    }
}
