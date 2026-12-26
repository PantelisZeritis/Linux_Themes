// Watches the time, the settings and the light/dark style, and tells the other
// components when the season's state changes. It wakes every 30 s, or on every
// second during the last hour of the year.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import {season} from './season.js';

const PREVIEW_LEAD = 12;        // s of countdown in the midnight preview
const PREVIEW_LENGTH = 60;      // s until the preview ends

export class SeasonClock {
    constructor(settings) {
        this._settings = settings;
        this._interface = new Gio.Settings({schema_id: 'org.gnome.desktop.interface'});
        this._watchers = new Set();
        this._offset = 0;       // ms added to the real time while previewing
        this._previewEnd = 0;
        this._timerId = 0;

        this._settingsId = settings.connect('changed::active', () => this.update());
        this._schemeId = this._interface.connect('changed::color-scheme', () => this.update());
        this.update();
    }

    destroy() {
        this._settings.disconnect(this._settingsId);
        this._interface.disconnect(this._schemeId);
        if (this._timerId)
            GLib.source_remove(this._timerId);
        this._timerId = 0;
        this._watchers.clear();
    }

    // Calls `callback` after every update; returns a function that stops it.
    watch(callback) {
        this._watchers.add(callback);
        return () => this._watchers.delete(callback);
    }

    // Pretends it is `date` for `seconds`, then returns to the real time.
    pretend(date, seconds) {
        this._offset = date - Date.now();
        this._previewEnd = GLib.get_monotonic_time() + seconds * 1e6;
        this.update();
    }

    previewMidnight() {
        const now = new Date();
        const year = now.getFullYear() + (now.getMonth() === 0 ? 0 : 1);
        this.pretend(new Date(year, 0, 1) - PREVIEW_LEAD * 1000, PREVIEW_LENGTH);
    }

    update() {
        if (this._timerId)
            GLib.source_remove(this._timerId);

        if (this._previewEnd && GLib.get_monotonic_time() >= this._previewEnd) {
            this._previewEnd = 0;
            this._offset = 0;
        }
        const now = new Date(Date.now() + this._offset);
        this.calendar = season(now);
        this.state = this._settings.get_boolean('active') ? this.calendar : {...this.calendar, on: false};
        this.night = this.state.forceNight ||
            this._interface.get_string('color-scheme') === 'prefer-dark';

        const everySecond = this.state.phase === 'eve' || this._previewEnd;
        const delay = everySecond ? 1005 - now.getMilliseconds() : 30000;
        this._timerId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, delay, () => {
            this._timerId = 0;
            this.update();
            return GLib.SOURCE_REMOVE;
        });

        for (const callback of [...this._watchers])
            callback();
    }
}
