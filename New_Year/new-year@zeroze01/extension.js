import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';

import {SeasonClock} from './lib/clock.js';
import {NewYearIndicator} from './lib/indicator.js';
import {Scenery} from './lib/scenery.js';
import {Snow} from './lib/snow.js';
import {SceneWallpaper} from './lib/wallpaper.js';

export default class NewYearExtension extends Extension {
    enable() {
        const settings = this.getSettings();
        this._clock = new SeasonClock(settings);
        this._scenery = new Scenery(settings, this._clock);
        this._snow = new Snow(settings, this._clock);
        this._wallpaper = new SceneWallpaper(this, this._clock);
        this._indicator = new NewYearIndicator(settings, this._clock);
    }

    disable() {
        for (const part of ['_indicator', '_wallpaper', '_snow', '_scenery', '_clock']) {
            this[part].destroy();
            this[part] = null;
        }
    }
}
