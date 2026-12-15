import { streaks } from './activity.mjs';
import { pixelGlyphs } from './portrait.mjs';
import { animate, escape, label, rect } from './svg.mjs';

function terminalName(name, theme) {
  const [first, ...rest] = name.trim().toUpperCase().split(/\s+/);
  const lines = rest.length ? [first, rest.join(' ')] : [first];
  const maximum = Math.max(...lines.map((line) => line.length));
  const step = Math.min(14, Math.floor(500 / (maximum * 6 - 1)));
  const artwork = lines.map((line, index) => {
    const top = 165 + index * 118;
    const glyphs = [...line].map((letter) => pixelGlyphs[letter]);
    if (glyphs.some((glyph) => !glyph)) {
      return label(59, top + step * 6, line, { size: step * 7, fill: theme.accent });
    }
    return glyphs.map((glyph, column) => glyph.map((row, y) => [...row].map((bit, x) => (
      bit === '1' ? rect(59 + (column * 6 + x) * step, top + y * step, step - 1, step - 1, theme.accent) : ''
    )).join('')).join('')).join('');
  }).join('\n  ');
  return `<g id="terminal-name" aria-label="${escape(name)}">${artwork}</g>`;
}

function terminalPanel(theme, x, title) {
  return rect(x, 75, 588, 384, theme.paper, { stroke: theme.border })
    + rect(x + 1, 76, 586, 35, theme.squares[0])
    + rect(x + 14, 89, 9, 9, theme.squares[4])
    + rect(x + 29, 89, 9, 9, theme.squares[3])
    + rect(x + 44, 89, 9, 9, theme.squares[2])
    + label(x + 294, 100, title, { size: 16, fill: theme.muted, anchor: 'middle' });
}

export function terminalCard(config, theme) {
  const { focus, domain, stack, building, mindset } = config.terminalProfile;
  const role = config.role.split(' / ')[0];
  const stackNames = stack.map((name) => JSON.stringify(name));
  const property = (key, value) => [['  ', theme.text], [key, theme.accent], [`: ${value},`, theme.text]];
  const code = [
    [['const ', theme.accent], ['profile = {', theme.text]],
    property('name', JSON.stringify(config.name)),
    property('role', JSON.stringify(role)),
    property('focus', `[${focus.map((item) => JSON.stringify(item)).join(', ')}]`),
    property('domain', JSON.stringify(domain)),
    [['  ', theme.text], ['stack', theme.accent], [`: [${stackNames.slice(0, 2).join(', ')},`, theme.text]],
    [[`          ${stackNames.slice(2).join(', ')}],`, theme.text]],
    property('building', JSON.stringify(building)),
    property('mindset', JSON.stringify(mindset)),
    [['};', theme.text]],
    [['// Turning ideas into products.', theme.muted]],
  ];

  const codeLines = code.map((tokens, i) => {
    const y = 145 + i * 26;
    const spans = tokens.map(([value, color]) => `<tspan fill="${color}">${escape(value)}</tspan>`).join('');
    return label(684, y, i + 1, { size: 15, fill: theme.muted, anchor: 'end' })
      + animate('flash', i * 85, `<text x="706" y="${y}" font-size="17" xml:space="preserve">${spans}</text>`);
  }).join('\n  ');
  const body = [
    rect(21, 20, 1238, 460, 'none', { stroke: theme.squares[4] }),
    rect(450, 29, 380, 34, theme.squares[0]),
    label(640, 52, `${config.displayName.toLowerCase()}@github:~ $ whoami`, { size: 18, anchor: 'middle' }),
    terminalPanel(theme, 42, '~/profile/name.sh'),
    terminalPanel(theme, 650, 'about-me.ts'),
    label(59, 136, `$ figlet ${config.name.toUpperCase()}`, { size: 16, fill: theme.muted }),
    terminalName(config.name, theme),
    animate('flash', 1250, rect(569, 362, 10, 20, theme.accent)),
    label(59, 417, 'echo "Building AI agents, digital health products, and useful software."', { size: 13, fill: theme.muted }),
    label(59, 440, '$ status: learning, building, improving...', { size: 15 }),
    codeLines,
    animate('flash', 1150, rect(1038, 394, 9, 15, theme.accent)),
  ].join('\n  ');
  return {
    id: 'terminal-profile', width: 1280, height: 500, seconds: 13, body,
    alt: `Terminal profile of ${config.name}, ${role}. Focus: ${focus.join(', ')}. Domain: ${domain}. Stack: ${stack.join(', ')}. Building: ${building}. ${mindset}`,
  };
}

const shortDate = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const fullDate = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 });
const readable = new Intl.NumberFormat('en-US');

function streakDates({ start, end }, asOf) {
  if (!start) return 'No active streak';
  const sameYear = start.slice(0, 4) === end.slice(0, 4);
  const startLabel = (sameYear ? shortDate : fullDate).format(new Date(start));
  const endLabel = (end.slice(0, 4) === asOf?.slice(0, 4) ? shortDate : fullDate).format(new Date(end));
  return start === end ? endLabel : `${startLabel} - ${endLabel}`;
}

export function streakCard(activity, theme, isSample) {
  const overview = activity.streakOverview;
  const { current, longest, totalContributions, since, asOf } = overview ?? {
    ...streaks(activity.calendar.weeks),
    totalContributions: activity.calendar.totalContributions,
    asOf: activity.calendar.weeks.at(-1)?.contributionDays.at(-1)?.date,
  };
  const period = since ? `${fullDate.format(new Date(since))} - Present` : 'Past year';
  const currentDates = streakDates(current, asOf);
  const longestDates = streakDates(longest, asOf);
  const stat = (x, count, title, dates, delay) => animate('rise', delay, label(x, 157, count, {
    size: 58, fill: theme.accent, anchor: 'middle',
  })) + label(x, 223, title, { size: 25, anchor: 'middle' })
    + label(x, 277, dates, { size: 21, fill: theme.muted, anchor: 'middle' });
  const body = [
    rect(426, 68, 1, 205, theme.border),
    rect(853, 68, 1, 205, theme.border),
    stat(215, compact.format(totalContributions), 'Total Contributions', period, 110),
    stat(1064, longest.length, 'Longest Streak', longestDates, 430),
    `<circle cx="640" cy="132" r="80" fill="none" stroke="${theme.accent}" stroke-width="9"/>`,
    rect(621, 36, 38, 31, theme.paper),
    `<path d="M17 1c2 10-7 9-6 16-3-1-4-4-3-7C3 15 1 20 3 25c2 5 6 7 11 7s10-4 10-10c0-8-4-13-7-21ZM13 19c0 5 5 4 5 9-3 2-7 1-8-2-1-2 1-5 3-7Z" fill="${theme.accent}" fill-rule="evenodd" transform="translate(627 26)"/>`,
    animate('rise', 270, label(640, 150, current.length, { size: 63, fill: theme.accent, anchor: 'middle' })),
    label(640, 258, 'Current Streak', { size: 27, fill: theme.accent, anchor: 'middle' }),
    label(640, 302, currentDates, { size: 21, fill: theme.muted, anchor: 'middle' }),
    ...(isSample ? [label(1240, 33, 'Sample data', { size: 18, fill: theme.muted, anchor: 'end' })] : []),
  ].join('\n  ');
  const alt = `GitHub streak summary${isSample ? ', Sample data' : ''}. ${readable.format(totalContributions)} total contributions (${period}). Current streak: ${current.length} days. Longest streak: ${longest.length} days.`;
  return { id: 'streak-summary', width: 1280, height: 344, body, alt };
}
