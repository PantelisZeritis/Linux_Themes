// Quick Settings tile: switches the theme on or off, shows the countdown, and
// its menu switches the individual effects and previews midnight.

import Gio from 'gi://Gio';
import GObject from 'gi://GObject';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';
import {QuickMenuToggle, SystemIndicator} from 'resource:///org/gnome/shell/ui/quickSettings.js';

const ICON = 'starred-symbolic';
const EFFECTS = [
    ['fireworks-enabled', 'Fireworks'],
    ['snow-enabled', 'Falling snow'],
    ['message-enabled', 'Countdown and greeting'],
];

const NewYearToggle = GObject.registerClass(
class NewYearToggle extends QuickMenuToggle {
    _init(settings, clock) {
        super._init({title: 'New Year', iconName: ICON, toggleMode: true});
        settings.bind('active', this, 'checked', Gio.SettingsBindFlags.DEFAULT);

        const sync = () => {
            const {short, long} = clock.calendar;
            if (this.subtitle === short)
                return;
            this.subtitle = short;
            this.menu.setHeader(ICON, 'New Year', long);
        };
        const unwatch = clock.watch(sync);
        this.connect('destroy', unwatch);
        sync();

        for (const [key, label] of EFFECTS) {
            const item = new PopupMenu.PopupSwitchMenuItem(label, settings.get_boolean(key));
            item.connect('toggled', (_item, state) => settings.set_boolean(key, state));
            settings.connectObject(`changed::${key}`,
                () => item.setToggleState(settings.get_boolean(key)), item);
            this.menu.addMenuItem(item);
        }
        this.menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());
        this.menu.addAction('Preview Midnight', () => {
            Main.panel.closeQuickSettings();
            settings.set_boolean('active', true);
            clock.previewMidnight();
        });
    }
});

export const NewYearIndicator = GObject.registerClass(
class NewYearIndicator extends SystemIndicator {
    _init(settings, clock) {
        super._init();
        this.quickSettingsItems.push(new NewYearToggle(settings, clock));
        Main.panel.statusArea.quickSettings.addExternalIndicator(this);
    }

    destroy() {
        this.quickSettingsItems.forEach(item => item.destroy());
        this.quickSettingsItems = [];
        super.destroy();
    }
});
