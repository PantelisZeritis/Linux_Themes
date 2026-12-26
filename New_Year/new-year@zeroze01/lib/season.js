// What the theme does at a given local time. Pure, so tools/test-season.js can
// check it under plain gjs.
//
//   26 Dec – 31 Dec 23:00   prep    the odd distant firework, sign mostly dark
//   31 Dec from 23:00       eve     live countdown
//   1 Jan 00:00 – 00:10     show    the big show, sign fully lit
//   1 Jan – 6 Jan           party   greeting and regular fireworks
//   7 Jan – 31 Jan          quiet   fireworks thin out and stop, more snow
//   otherwise               off     nothing is drawn, the wallpaper is back

const DAY = 24 * 60 * 60 * 1000;
const LAST_FIREWORK_DAY = 15;

const plural = (n, unit) => `${n} ${unit}${n === 1 ? '' : 's'}`;

export function season(now) {
    const month = now.getMonth() + 1;
    const day = now.getDate();
    const december = month === 12 && day >= 26;
    if (!december && month !== 1)
        return {phase: 'off', on: false, short: 'Back 26 December', long: 'Returns on 26 December'};

    const year = now.getFullYear() + (december ? 1 : 0);
    const untilMidnight = new Date(year, 0, 1) - now;
    const state = {on: true, year, lit: !december, daylight: 0, flakes: 35, forceNight: false, message: null};

    if (december) {
        const seconds = Math.ceil(untilMidnight / 1000);
        const days = Math.round((Date.UTC(year, 0, 1) - Date.UTC(year - 1, 11, day)) / DAY);
        if (seconds > 3600) {
            return {...state, phase: 'prep', fireworks: day === 31 ? [15, 40] : [40, 90],
                short: day === 31 ? 'New Year’s Eve' : `${plural(days, 'day')} to go`,
                long: day === 31 ? `${year} begins tonight` : `${plural(days, 'day')} until ${year}`};
        }
        const clock = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
        return {...state, phase: 'eve', fireworks: [8, 20], forceNight: true, seconds,
            message: seconds <= 10 ? `${seconds}` : clock,
            short: 'Almost there', long: `${year} begins at midnight`};
    }

    const greeting = `Happy ${year}`;
    // The day scene's sun climbs through January.
    state.daylight = (day - 1) / 30;
    if (day <= 6) {
        const show = -untilMidnight < 10 * 60 * 1000;
        return {...state, phase: show ? 'show' : 'party', message: greeting,
            forceNight: -untilMidnight < 60 * 60 * 1000,
            fireworks: show ? [0.4, 1.5] : day === 1 ? [6, 16] : [15, 40],
            short: greeting, long: 'Happy New Year!'};
    }
    const thin = day - 6;
    return {...state, phase: 'quiet', flakes: 80,
        fireworks: day <= LAST_FIREWORK_DAY ? [30 * thin, 60 * thin] : null,
        short: `${day} January`, long: 'A quiet January'};
}
