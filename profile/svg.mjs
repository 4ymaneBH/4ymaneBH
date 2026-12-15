import { readFile } from 'node:fs/promises';
import * as icons from 'simple-icons';
import subsetFont from 'subset-font';

const font = await readFile(new URL(
  '../node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-400-normal.woff2',
  import.meta.url,
));

export const themes = {
  light: {
    paper: '#FBF3EC', border: '#EAD3CC', text: '#1E0B0C', muted: '#7A5E5A', accent: '#9A0B10',
    squares: ['#F1E2DD', '#F7C6BF', '#F08A80', '#E1141A', '#9A0B10'],
    portrait: ['#441015', '#66191D', '#982B2D', '#C24B45', '#E27668', '#F19D8B', '#F8BEA9'],
  },
  dark: {
    paper: '#140A0B', border: '#2E1A1C', text: '#FBF3EC', muted: '#A98F8B', accent: '#FF5A5E',
    squares: ['#24100F', '#5A0D12', '#9A1218', '#E1141A', '#FF5A5E'],
    portrait: ['#63202A', '#8F2630', '#B9373B', '#DB5148', '#F17462', '#FFA28A', '#FFD0B5'],
  },
};

const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' };
export const escape = (value) => String(value).replace(/[&<>"']/g, (char) => entities[char]);

export function label(x, y, value, { size = 24, fill = 'var(--text)', anchor = 'start' } = {}) {
  return `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" text-anchor="${anchor}">${escape(value)}</text>`;
}

export function rect(x, y, width, height, fill, { radius = 3, stroke, opacity } = {}) {
  return `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${radius}" fill="${fill}"${stroke ? ` stroke="${stroke}"` : ''}${opacity === undefined ? '' : ` opacity="${opacity}"`}/>`;
}

export function animate(kind, delay, contents) {
  return `<g class="${kind}" style="--delay:${delay}ms">${contents}</g>`;
}

export function icon(name, x, y, size) {
  const path = icons[name]?.path
    ?? (name === 'siLinkedin'
      ? 'M5 9h3v11H5z M6.5 4a1.7 1.7 0 1 0 0 3.4 1.7 1.7 0 0 0 0-3.4z M10.5 9h3v1.4A3.8 3.8 0 0 1 20 13v7h-3v-6c0-1.4-.5-2-1.5-2s-2 .9-2 2.2V20h-3z'
      : 'M3 3h18v18H3z M5 5v14h14V5z M7 9l3 3-3 3 1.4 1.4 4.4-4.4-4.4-4.4z M13 15h4v2h-4z');
  return `<path d="${path}" fill="var(--accent)" fill-rule="evenodd" transform="translate(${x} ${y}) scale(${size / 24})"/>`;
}

export function wrap(value, columns) {
  const lines = [''];
  for (const word of value.split(/\s+/)) {
    const current = lines.at(-1);
    const next = current ? `${current} ${word}` : word;
    if (next.length > columns && current) {
      lines.push(word);
    } else {
      lines[lines.length - 1] = next;
    }
  }
  return lines;
}

const fontCache = new Map();
async function embeddedFont(body) {
  const plain = body.replace(/<[^>]+>/g, '').replace(/&(amp|lt|gt|quot|apos);/g, (match) =>
    Object.keys(entities).find((sign) => entities[sign] === match),
  );
  const chars = [...new Set(plain)].sort().join('');
  if (!fontCache.has(chars)) {
    fontCache.set(chars, await subsetFont(font, chars, { targetFormat: 'woff2' }));
  }
  return fontCache.get(chars).toString('base64');
}

export async function svg(card, theme) {
  const { width, height, alt, body, seconds = 12 } = card;
  const fontData = await embeddedFont(body);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-labelledby="title">
  <title id="title">${escape(alt)}</title>
  <style>
    @font-face{font-family:ProfileMono;src:url(data:font/woff2;base64,${fontData}) format("woff2")}
    svg{--text:${theme.text};--muted:${theme.muted};--accent:${theme.accent};--cycle:${seconds}s;font-family:ProfileMono,'Courier New',monospace}
    .pop,.rise,.flip,.trace,.flash,.noise,.sweep{transform-box:fill-box;transform-origin:center;animation-duration:var(--cycle);animation-delay:var(--delay);animation-iteration-count:infinite}
    .pop{animation-name:pop}.rise{animation-name:rise}.flip{animation-name:flip}.trace{animation-name:trace;transform-origin:top}.flash{animation-name:flash}
    .noise{opacity:0;animation-name:noise}.sweep{opacity:0;animation-name:sweep}
    @keyframes pop{0%,100%{opacity:0;transform:scale(.4)}12%,86%{opacity:1;transform:scale(1)}94%{opacity:0;transform:scale(.4)}}
    @keyframes rise{0%,100%{opacity:0;transform:translateY(-18px)}15%,86%{opacity:1;transform:translateY(0)}94%{opacity:0;transform:translateY(10px)}}
    @keyframes flip{0%,100%{opacity:0;transform:scaleX(0)}14%,86%{opacity:1;transform:scaleX(1)}94%{opacity:0;transform:scaleX(0)}}
    @keyframes trace{0%,100%{opacity:0;transform:scaleY(0)}19%,86%{opacity:1;transform:scaleY(1)}94%{opacity:0;transform:scaleY(0)}}
    @keyframes flash{0%,100%{opacity:0}15%,86%{opacity:1}94%{opacity:0}}
    @keyframes noise{0%,95%,100%{opacity:.85}14%,87%{opacity:0}}
    @keyframes sweep{0%,22%,41%,100%{opacity:0}25%,34%{opacity:.24}22%{transform:translateX(-30px)}41%{transform:translateX(610px)}}
    @media(prefers-reduced-motion:reduce){.pop,.rise,.flip,.trace,.flash,.noise,.sweep{animation:none}}
  </style>
  ${rect(1, 1, width - 2, height - 2, theme.paper, { radius: 22, stroke: theme.border })}
  ${body}
</svg>
`;
}
