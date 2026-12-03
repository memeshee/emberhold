// The panel outside the map: the four counters, the day ring, the roster with its need bars, the
// build menu that opens over the valley, the forecast banner and the end card. ui.js only reads
// the state and calls back into input.js; it never moves a colonist or a resource itself.
import { BUILDINGS, BUILD_ORDER, COLONISTS, COLORS, ROLE_LABEL, SEASONS } from './config.js';
import { costLabel } from './economy.js';
import { drawBuildingIcon } from './render.js';
import { seasonOf, clockLabel } from './world.js';
import { bannerFor } from './events.js';

const ICON = {
  wood: '<svg viewBox="0 0 24 24"><rect x="2.5" y="9" width="17" height="7" rx="3.5" fill="#8a5a34"/><rect x="4" y="10.4" width="13" height="1.6" rx="0.8" fill="#a97a4a"/><ellipse cx="19" cy="12.5" rx="2.6" ry="3.4" fill="#c19a6b"/><ellipse cx="19" cy="12.5" rx="1.3" ry="1.8" fill="none" stroke="#8a5a34" stroke-width="1"/></svg>',
  stone: '<svg viewBox="0 0 24 24"><path d="M4 15.5 6.5 8l6-2.5 6 4-1 7.5-7 2z" fill="#8a9099"/><path d="M6.5 8 12.5 5.5 18.5 9.5 12 12z" fill="#aab0b8"/><path d="M12 12l6.5-2.5-1 7.5-6 2z" fill="#767c85"/></svg>',
  food: '<svg viewBox="0 0 24 24"><circle cx="8.5" cy="13" r="4.2" fill="#a34a5c"/><circle cx="15" cy="15" r="3.4" fill="#8d3c50"/><circle cx="13.5" cy="8.6" r="3.6" fill="#b3556b"/><circle cx="7.4" cy="11.8" r="1" fill="#d98ba0"/><circle cx="14.6" cy="7.6" r="0.9" fill="#d98ba0"/><path d="M13 5.4c1.6-2 4-2.3 5.4-1.8-1 1.9-3 2.8-5.4 1.8z" fill="#6d8a5a"/></svg>',
  ember: '<svg viewBox="0 0 24 24"><path d="M12 2.5c2.8 4.4 6.2 6.7 6.2 11A6.2 6.2 0 0 1 12 19.7a6.2 6.2 0 0 1-6.2-6.2c0-2.7 1.7-4.4 3-6.3.7 1.5 1.4 2.2 2.3 2.7.2-2.6-.2-4.6.9-7.4Z" fill="#ff7a33"/><path d="M12 9.6c1.5 2 3 3.2 3 5.3a3 3 0 0 1-6 0c0-1.5.9-2.6 2-4 .4.9.8 1.3 1 1.5.2-1 0-1.8 0-2.8Z" fill="#ffcf6a"/></svg>',
};

const NEED_ICON = [
  '<svg viewBox="0 0 10 10"><circle cx="5" cy="5.4" r="3.3" fill="#d9a05a"/><path d="M5 2.2c.9-1 2-1.2 2.8-.9-.5 1-1.5 1.5-2.8.9z" fill="#7d9455"/></svg>',
  '<svg viewBox="0 0 10 10"><path d="M5 1.1c1.7 2.1 2.9 3.2 2.9 5.2A2.9 2.9 0 0 1 5 9.2a2.9 2.9 0 0 1-2.9-2.9c0-1.7 1.1-2.7 2-3.8.3.8.6 1.1.9 1.3.1-1-.1-1.7 0-2.7Z" fill="#e2703a"/></svg>',
  '<svg viewBox="0 0 10 10"><path d="M7.7 7A3.7 3.7 0 0 1 3.2 2.4 3.8 3.8 0 1 0 7.7 7Z" fill="#a58bc4"/></svg>',
];

const STATE_WORD = {
  chop: 'felling pine', forage: 'gathering berries', quarry: 'cutting stone',
  build: 'raising a building', stoke: 'feeding the hearth', haul: 'hauling the load',
  eat: 'eating at the store', warm: 'warming by the fire', sleep: 'sleeping',
  doze: 'dozing rough', rest: 'resting', goto: 'walking where sent', use: 'at work',
};

function el(id) { return document.getElementById(id); }

function stateLabel(c) {
  if (c.dead) return 'lost to the frost';
  if (c.state === 'down') return 'collapsed — freezing';
  if (c.health < 55) return 'failing, needs warmth';
  const intent = c.intent;
  if (!intent) return c.order ? 'following orders' : 'waiting for work';
  if (intent.kind === 'build' && intent.site) return `raising the ${BUILDINGS[intent.site.type].name.toLowerCase()}`;
  if (intent.kind === 'haul' && c.carry) return `hauling ${c.carry.amount} ${c.carry.resource}`;
  return STATE_WORD[intent.kind] ?? 'working';
}

export function initUI(state, handlers) {
  const ui = {
    stores: {},
    cards: {},
    folk: [],
    handlers,
    lastBanner: '',
    toastT: 0,
  };

  const storeHost = el('stores');
  for (const key of ['wood', 'stone', 'food', 'ember']) {
    const node = document.createElement('div');
    node.className = 'store';
    node.innerHTML = `${ICON[key]}<div><div class="num">0</div><div class="lab">${key}</div></div><div class="cap">/80</div>`;
    storeHost.appendChild(node);
    ui.stores[key] = { node, num: node.querySelector('.num'), cap: node.querySelector('.cap') };
  }

  const folkHost = el('folk');
  for (const def of COLONISTS) {
    const row = document.createElement('div');
    row.className = 'folk';
    row.innerHTML = `
      <div class="frow1"><span class="dot" style="background:${def.cloak};color:${def.cloak}"></span>
        <span class="fname">${def.name}</span><span class="frole">${ROLE_LABEL[def.role]}</span></div>
      <div class="fstate">waiting for work</div>
      <div class="bars">
        <div class="bar"><div class="bl"><span>${NEED_ICON[0]}</span><span>0</span></div><div class="track"><div class="fill"></div></div></div>
        <div class="bar"><div class="bl"><span>${NEED_ICON[1]}</span><span>0</span></div><div class="track"><div class="fill"></div></div></div>
        <div class="bar"><div class="bl"><span>${NEED_ICON[2]}</span><span>0</span></div><div class="track"><div class="fill"></div></div></div>
      </div>`;
    folkHost.appendChild(row);
    const bars = [...row.querySelectorAll('.bar')].map((b) => ({
      num: b.querySelector('.bl span:last-child'),
      fill: b.querySelector('.fill'),
    }));
    row.addEventListener('click', () => handlers.onSelect(def.name));
    ui.folk.push({ node: row, state: row.querySelector('.fstate'), bars, name: def.name });
  }

  const cardHost = el('cards');
  for (const type of BUILD_ORDER) {
    const def = BUILDINGS[type];
    const node = document.createElement('div');
    node.className = 'card';
    node.innerHTML = `
      <canvas width="92" height="92"></canvas>
      <div class="cbody">
        <div class="cn">${def.name}<span class="cc">${costLabel(def.cost)}</span></div>
        <div class="cp">${def.purpose}</div>
      </div>`;
    cardHost.appendChild(node);
    drawBuildingIcon(node.querySelector('canvas'), type, 92);
    node.addEventListener('click', () => handlers.onPick(type));
    node.addEventListener('mouseenter', () => { ui.hoverCard = type; });
    node.addEventListener('mouseleave', () => { ui.hoverCard = null; });
    ui.cards[type] = { node, cost: node.querySelector('.cc') };
  }

  el('build-close').addEventListener('click', () => handlers.onCloseBuild());
  for (const btn of document.querySelectorAll('.speed')) {
    btn.addEventListener('click', () => handlers.onSpeed(Number(btn.dataset.speed)));
  }
  el('card-again').addEventListener('click', () => handlers.onRestart());

  ui.daynum = el('daynum');
  ui.dayarc = el('dayarc');
  ui.dayline = el('dayline');
  ui.seasonline = el('seasonline');
  ui.folkCount = el('folk-count');
  ui.hint = el('hint');
  ui.banner = el('banner');
  ui.bannerTitle = el('banner-title');
  ui.bannerText = el('banner-text');
  ui.bannerTag = el('banner-tag');
  ui.buildpanel = el('buildpanel');
  ui.tooltip = el('tooltip');
  ui.ttTitle = el('tt-title');
  ui.ttSub = el('tt-sub');
  ui.toast = el('toast');
  ui.card = el('card');
  ui.cardKicker = el('card-kicker');
  ui.cardTitle = el('card-title');
  ui.cardSub = el('card-sub');
  ui.cardStats = el('card-stats');
  ui.cardScore = el('card-score');
  ui.speeds = [...document.querySelectorAll('.speed')];
  state.ui = ui;
  return ui;
}

function barColor(value, base) {
  if (value <= 25) return COLORS.bad;
  if (value <= 45) return COLORS.warn;
  return base;
}

export function showToast(state, text, tone = '') {
  const ui = state.ui;
  ui.toast.textContent = text;
  ui.toast.className = `show ${tone}`;
  ui.toastT = 3.2;
}

export function syncUI(state, dt) {
  const ui = state.ui;
  if (!ui) return;
  const { world } = state;
  const season = seasonOf(world.day);

  for (const key of ['wood', 'stone', 'food', 'ember']) {
    const s = ui.stores[key];
    const value = Math.floor(state.stores[key]);
    const cap = 80 + world.buildings.filter((b) => b.type === 'storehouse' && b.built).length * 40;
    s.num.textContent = String(value);
    s.cap.textContent = `/${key === 'ember' ? 60 : cap}`;
    s.node.classList.toggle('low', value <= (key === 'food' ? 8 : 3));
  }

  ui.daynum.textContent = String(world.day);
  const progress = Math.min(1, (world.day - 1 + world.dayT) / 20);
  ui.dayarc.setAttribute('stroke-dashoffset', String(113.1 * (1 - progress)));
  ui.dayline.textContent = `Day ${world.day} · ${season.name}`;
  ui.seasonline.textContent = `${clockLabel(world.dayT)} · ${speedWord(state.speed)}`;
  ui.dayarc.setAttribute('stroke', season.id === 'deepwinter' ? '#9fc4e8' : season.id === 'frost' ? '#b9c6d8' : '#f2a63a');

  let living = 0;
  for (const c of state.colonists) {
    const row = ui.folk.find((f) => f.name === c.name);
    if (!row) continue;
    if (!c.dead) living += 1;
    row.node.classList.toggle('sel', state.selected === c.id);
    row.node.classList.toggle('dead', c.dead);
    row.state.textContent = stateLabel(c);
    const values = [c.need.hunger, c.need.warmth, c.need.rest];
    const bases = ['#d9a05a', '#6fa8d8', '#a58bc4'];
    for (let i = 0; i < 3; i += 1) {
      row.bars[i].num.textContent = String(Math.round(values[i]));
      row.bars[i].fill.style.width = `${Math.max(0, Math.min(100, values[i]))}%`;
      row.bars[i].fill.style.background = values[i] <= 0 && i === 0 ? '#6b3a3a' : barColor(values[i], bases[i]);
    }
  }
  ui.folkCount.textContent = `${living} alive`;

  for (const type of BUILD_ORDER) {
    const card = ui.cards[type];
    const def = BUILDINGS[type];
    const poor = Object.entries(def.cost).some(([k, v]) => state.stores[k] < v);
    card.node.classList.toggle('poor', poor);
    card.node.classList.toggle('armed', state.placing === type);
  }
  ui.buildpanel.classList.toggle('open', state.buildOpen);

  const banner = bannerFor(world);
  const key = banner ? `${banner.title}|${banner.text}|${banner.tone}` : '';
  if (key !== ui.lastBanner) {
    ui.lastBanner = key;
    if (banner) {
      ui.banner.className = `show ${banner.tone}`;
      ui.bannerTitle.textContent = banner.title;
      ui.bannerText.textContent = banner.text;
      ui.bannerTag.textContent = banner.tag;
    } else {
      ui.banner.className = '';
    }
  }

  if (state.placing) {
    ui.hint.textContent = `Placing ${BUILDINGS[state.placing].name}: left-click an open plot, right-click to cancel.`;
  } else if (state.selected) {
    const c = state.colonists.find((x) => x.id === state.selected);
    ui.hint.textContent = c ? `${c.name}: right-click a plot to send them, B to build.` : 'Select a colonist, right-click a plot to send them.';
  } else {
    ui.hint.textContent = 'Select a colonist, right-click a plot to send them.';
  }

  for (const btn of ui.speeds) {
    btn.classList.toggle('on', Number(btn.dataset.speed) === state.speed);
  }

  updateTooltip(state);
  if (ui.toastT > 0) {
    ui.toastT -= dt;
    if (ui.toastT <= 0) ui.toast.className = '';
  }
  syncCard(state);
}

function speedWord(speed) {
  if (speed === 0) return 'paused';
  return `${speed}×`;
}

function updateTooltip(state) {
  const ui = state.ui;
  const p = state.pointer;
  if (!p || !state.hover || state.placing || p.inPanel || !p.moved) {
    ui.tooltip.classList.remove('show');
    return;
  }
  const { x, y } = state.hover;
  const tile = state.world.tiles[y]?.[x];
  if (!tile) { ui.tooltip.classList.remove('show'); return; }
  const label = {
    meadow: 'Meadow', heather: 'Heather', path: 'Packed path', pine: 'Pine stand',
    scree: 'Scree', berry: 'Berry bushes', rock: 'Rock outcrop', stream: 'Stream', hearth: 'Hearth ring',
  }[tile.kind] ?? 'Plot';
  let sub = '';
  if (tile.building) {
    const def = BUILDINGS[tile.building.type];
    sub = `${def.name}${tile.building.built ? '' : ' (building)'} — ${def.purpose}`;
  } else if (tile.kind === 'pine') sub = tile.wood > 0 ? `${Math.round(tile.wood)} wood standing · right-click with a woodcutter selected` : 'Stumps — felled out';
  else if (tile.kind === 'berry') sub = `${Math.round(tile.food)} food on the bush`;
  else if (tile.kind === 'scree') sub = tile.stone > 0 ? `${Math.round(tile.stone)} stone in the scree` : 'Scraped bare';
  else if (tile.kind === 'rock') sub = 'Too heavy to move by hand';
  else if (tile.kind === 'stream') sub = 'No footing — the stream';
  else sub = 'Open ground — buildable';
  ui.ttTitle.textContent = `${label} · ${x},${y}`;
  ui.ttSub.textContent = sub;
  const tx = Math.min(1240, p.x + 16);
  const ty = Math.min(692, p.y + 18);
  ui.tooltip.style.left = `${tx}px`;
  ui.tooltip.style.top = `${ty}px`;
  ui.tooltip.classList.add('show');
}

function syncCard(state) {
  const ui = state.ui;
  if (!state.over) { ui.card.classList.remove('show'); return; }
  const over = state.over;
  ui.card.classList.add('show');
  ui.cardKicker.textContent = over.win ? 'the thaw' : 'the long frost';
  ui.cardTitle.textContent = over.win ? 'The hearth holds' : 'The hearth goes out';
  ui.cardSub.textContent = over.sub;
  ui.cardStats.innerHTML = over.stats.map((s) => `<div class="stat"><div class="v">${s.v}</div><div class="k">${s.k}</div></div>`).join('');
  ui.cardScore.innerHTML = `Score <b>${over.score}</b> · ${over.line}`;
}
