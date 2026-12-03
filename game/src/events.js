// Weather with warning: each turn of the valley's weather is fixed on the calendar, announced two
// days before it lands, and bites the colony through one small table of multipliers.
import { EVENTS } from './config.js';
import { activeEvent, forecast } from './world.js';

/** What today's weather multiplies. Every system reads this, so one event touches the whole colony. */
export function eventEffects(world) {
  const event = activeEvent(world);
  const effects = { warmth: 1, work: 1, build: 1, berry: 1, ember: 1, id: event ? event.id : 'clear' };
  if (!event) return effects;
  if (event.id === 'coldsnap') effects.warmth = 1.55;
  if (event.id === 'blight') effects.berry = 0.35;
  if (event.id === 'gale') { effects.work = 0.62; effects.build = 0.6; }
  if (event.id === 'thawwind') effects.ember = 0.55;
  return effects;
}

/** One line of why it is happening, for the banner and the almanac. */
export function eventDetail(id) {
  return {
    coldsnap: 'Warmth drains half again as fast. Keep the hearth fed and the folk close.',
    blight: 'The bushes wither: a forager brings back a third of the usual.',
    gale: 'Wind scours the valley: work and building slow to a crawl.',
    thawwind: 'A soft wind off the lowlands: the hearths burn cheap today.',
  }[id] ?? '';
}

export const EVENT_TONE = {
  coldsnap: 'bad', blight: 'bad', gale: 'warn', thawwind: 'good',
};

/** The banner the top of the screen shows: what is happening, or what is two days out. */
export function bannerFor(world) {
  const event = activeEvent(world);
  if (event) {
    return {
      tone: EVENT_TONE[event.id] ?? 'warn',
      title: event.name,
      text: eventDetail(event.id),
      tag: 'today',
    };
  }
  const ahead = forecast(world);
  if (ahead) {
    return {
      tone: EVENT_TONE[ahead.event.id] ?? 'warn',
      title: `${ahead.event.name} in ${ahead.away} ${ahead.away === 1 ? 'day' : 'days'}`,
      text: ahead.event.text,
      tag: 'forecast',
    };
  }
  return null;
}

/** A plain almanac of the days still to come, for the panel's footer. */
export function almanac(world) {
  return EVENTS.filter((e) => e.day >= world.day).slice(0, 3).map((e) => ({
    day: e.day, name: e.name, away: e.day - world.day, id: e.id,
  }));
}
