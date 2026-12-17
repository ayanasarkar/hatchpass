// Every attendee gets a creature generated from their user id: same id, same creature.
const COLORS = ["#ffb454", "#ff7d8c", "#4fd3ad", "#62bbff", "#c29cff", "#ffd449", "#8fdc68", "#ff9ccf"];
const MOODS = ["Caffeinated", "Sleepy", "Recursive", "Fearless", "Overclocked", "Cached", "Async", "Curious", "Sneaky", "Turbo"];
const KINDS = ["Semicolon", "Debugger", "Daemon", "Pointer", "Packet", "Compiler", "Kernel", "Bit", "Lambda", "Cookie"];
const INK = "#1f1a3d";

export function hash(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

function traits(seed) {
  let state = hash(seed);
  const pick = (n) => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), state | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) % n;
  };
  return {
    color: COLORS[pick(COLORS.length)], body: pick(4), top: pick(5), eyes: pick(3),
    mouth: pick(3), extra: pick(5), mood: MOODS[pick(MOODS.length)], kind: KINDS[pick(KINDS.length)],
  };
}

export function creatureName(seed) {
  const t = traits(seed);
  return `${t.mood} ${t.kind}`;
}

const BODIES = [
  "M50 30C74 30 86 48 86 68S72 100 50 100 14 88 14 68 26 30 50 30Z",
  "M50 22C68 22 76 40 76 66S70 101 50 101 24 92 24 66 32 22 50 22Z",
  "M50 40C78 40 92 56 92 74S76 100 50 100 8 92 8 74 22 40 50 40Z",
  "M50 24C60 40 85 52 85 72S70 101 50 101 15 92 15 72 40 40 50 24Z",
];

export function creatureSVG(seed) {
  const t = traits(seed);
  const tip = [30, 22, 40, 24][t.body];
  const line = `stroke="${INK}" stroke-width="3" stroke-linecap="round" fill="none"`;
  const tops = [
    "",
    `<path d="M50 ${tip + 4}V${tip - 12}" ${line}/><circle cx="50" cy="${tip - 14}" r="5" fill="${t.color}" stroke="${INK}" stroke-width="3"/>`,
    `<circle cx="30" cy="${tip + 10}" r="11" fill="${t.color}"/><circle cx="70" cy="${tip + 10}" r="11" fill="${t.color}"/>`,
    `<path d="M24 ${tip + 26}L26 ${tip - 4}L46 ${tip + 8}ZM76 ${tip + 26}L74 ${tip - 4}L54 ${tip + 8}Z" fill="${t.color}"/>`,
    `<path d="M50 ${tip + 4}Q50 ${tip - 6} 50 ${tip - 8}" ${line}/><path d="M50 ${tip - 7}Q36 ${tip - 20} 30 ${tip - 8}Q40 ${tip} 50 ${tip - 7}Q60 ${tip - 22} 70 ${tip - 12}Q62 ${tip - 1} 50 ${tip - 7}Z" fill="#6fcf5a"/>`,
  ];
  const eye = (x, y, r) =>
    `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff"/><circle cx="${x + 1}" cy="${y + 1}" r="${r * 0.55}" fill="${INK}"/><circle cx="${x + 2.4}" cy="${y - 0.6}" r="${r * 0.18}" fill="#fff"/>`;
  const eyes = [
    eye(50, 62, 13),
    eye(38, 62, 9) + eye(62, 62, 9),
    eye(32, 64, 7) + eye(50, 58, 7) + eye(68, 64, 7),
  ][t.eyes];
  const mouths = [
    `<path d="M41 79Q50 87 59 79" ${line}/>`,
    `<path d="M42 79Q50 92 58 79Z" fill="${INK}"/>`,
    `<path d="M41 80Q50 86 59 80" ${line}/><path d="M53 83l3 6 3-7Z" fill="#fff"/>`,
  ];
  const extras = [
    "",
    t.eyes === 1
      ? `<circle cx="38" cy="62" r="11.5" ${line}/><circle cx="62" cy="62" r="11.5" ${line}/><path d="M49.5 61h1" ${line}/>`
      : "",
    `<path d="M17 66C14 28 86 28 83 66" stroke="${INK}" stroke-width="5" fill="none"/><rect x="9" y="58" width="13" height="22" rx="6" fill="${INK}"/><rect x="78" y="58" width="13" height="22" rx="6" fill="${INK}"/>`,
    `<path d="M50 94L38 88V100ZM50 94L62 88V100Z" fill="#e5484d"/><circle cx="50" cy="94" r="3.5" fill="#b4232a"/>`,
    `<ellipse cx="27" cy="77" rx="6" ry="4" fill="#ff5c7a" opacity=".45"/><ellipse cx="73" cy="77" rx="6" ry="4" fill="#ff5c7a" opacity=".45"/>`,
  ];
  return `<svg class="creature-art" viewBox="0 0 100 110" aria-hidden="true">
    <ellipse cx="37" cy="102" rx="9" ry="6" fill="${INK}"/><ellipse cx="63" cy="102" rx="9" ry="6" fill="${INK}"/>
    ${tops[t.top]}<path d="${BODIES[t.body]}" fill="${t.color}"/>
    <ellipse cx="34" cy="${tip + 22}" rx="8" ry="5" fill="#fff" opacity=".35" transform="rotate(-35 34 ${tip + 22})"/>
    ${eyes}${mouths[t.mouth]}${extras[t.extra]}
  </svg>`;
}

export function eggSVG(seed) {
  const { color } = traits(seed);
  const zig = "L78 66L66 56L56 68L44 56L34 68L22 57L13 66";
  const spots = `<circle cx="34" cy="38" r="6"/><circle cx="66" cy="46" r="4"/><circle cx="54" cy="24" r="3"/>`;
  const low = `<circle cx="30" cy="84" r="5"/><circle cx="62" cy="92" r="7"/><circle cx="76" cy="76" r="3.5"/>`;
  return `<svg class="egg-art" viewBox="0 0 100 110" aria-hidden="true">
    <g class="egg-bottom"><path d="M87 66C87 90 71 105 50 105S13 90 13 66L22 57L34 68L44 56L56 68L66 56L78 66L87 66Z" fill="#fdf6e9"/><g fill="${color}">${low}</g></g>
    <g class="egg-top"><path d="M13 66C13 36 30 6 50 6S87 36 87 66${zig}Z" fill="#fdf6e9"/><g fill="${color}">${spots}</g></g>
  </svg>`;
}
