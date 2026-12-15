import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { activityLevel, languageShares, sampleActivity, streaks } from './activity.mjs';
import { streakCard, terminalCard } from './featured-cards.mjs';
import { pixelGlyphs, portrait } from './portrait.mjs';
import { animate, escape, icon, label, rect, svg, themes, wrap } from './svg.mjs';

const config = JSON.parse(await readFile(new URL('config.json', import.meta.url), 'utf8'));
const snapshot = await readFile(new URL('data/github.json', import.meta.url), 'utf8')
  .then(JSON.parse)
  .catch((error) => {
    if (error.code !== 'ENOENT') throw error;
    return null;
  });
if (snapshot && snapshot.username !== config.username) {
  throw new Error('The GitHub snapshot belongs to another user. Refresh it before rendering.');
}

const activity = snapshot ?? sampleActivity();
const avatar = await portrait(config.portrait);
const muted = 'var(--muted)';
const accent = 'var(--accent)';
const fmt = new Intl.NumberFormat('en-US');
const dateFormat = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const monthFormat = new Intl.DateTimeFormat('en-US', { month: 'short', timeZone: 'UTC' });
const sampleText = snapshot ? '' : ', Sample data';
const { includesPrivateStats, includesPrivateLanguages, includesPrivateContributions } = activity;
const sampleBadge = (right) => snapshot ? '' : label(right, 57, 'Sample data', { size: 19, fill: accent, anchor: 'end' });
const blocks = (items, build) => items.map(build).join('\n  ');

function header(theme) {
  const displayName = config.displayName.toUpperCase();
  const glyphs = [...displayName].map((letter) => pixelGlyphs[letter]);
  if (glyphs.some((glyph) => !glyph) || !glyphs.length || glyphs.length > 8) {
    throw new Error('displayName must contain up to eight letters or spaces.');
  }
  const columns = Math.max(43, glyphs.length * 6 + 2);
  const step = Math.min(17, Math.floor(735 / columns));
  const nameSquare = (x, y, fill) => rect(463 + x * step, 121 + y * step, step - 3, step - 3, fill);
  const pixels = [];
  for (let letter = 0; letter < glyphs.length; letter += 1) {
    glyphs[letter].forEach((row, y) => [...row].forEach((on, x) => {
      if (on === '1') pixels.push({ x: 1 + letter * 6 + x, y: y + 1 });
    }));
  }

  const grid = [];
  for (let y = 0; y < 9; y += 1) {
    for (let x = 0; x < columns; x += 1) {
      const random = (x * 29 + y * 53 + x * y * 7) % 41;
      grid.push(nameSquare(x, y, theme.squares[0]));
      if (random < 13) {
        grid.push(animate('noise', x * 11, nameSquare(x, y, theme.squares[1 + random % 3])));
      }
    }
  }

  const body = [
    rect(43, 40, 337, 337, theme.squares[0], { stroke: theme.border }),
    blocks(avatar, ({ x, y, shade }) => {
      if (shade < 0) return rect(52 + x * 8, 49 + y * 8, 7, 7, theme.squares[1], { opacity: 0.15 });
      return animate('pop', x * 14 + y * 11, rect(52 + x * 8, 49 + y * 8, 7, 7, theme.portrait[shade]));
    }),
    rect(418, 48, 1, 324, theme.border),
    label(462, 91, `@${config.username}`, { size: 26, fill: accent }),
    grid.join(''),
    blocks(pixels, ({ x, y }) => animate('pop', 160 + x * 22 + y * 13, nameSquare(x, y, theme.squares[3 + (x + y) % 2]))),
    `<clipPath id="name-pixels">${blocks(pixels, ({ x, y }) => nameSquare(x, y, '#fff'))}</clipPath>`,
    `<g clip-path="url(#name-pixels)">${animate('sweep', 0, rect(442, 117, 80, 159, '#FFF4E9'))}</g>`,
    label(462, 328, config.role, { size: 27 }),
    label(462, 367, config.location, { size: 23, fill: muted }),
  ].join('\n  ');
  return { id: 'header', width: 1280, height: 420, body, alt: `${config.name} | ${config.role} | ${config.location}`, seconds: 13 };
}

function about(theme) {
  const rows = blocks(config.about, ({ date, message }, index) => {
    const y = 120 + index * 53;
    const hash = createHash('sha1').update(message).digest('hex').slice(0, 7);
    return animate('rise', 220 + index * 240, [
      rect(71, y - 18, 17, 17, theme.squares[index === 0 ? 4 : 2]),
      label(111, y, hash, { fill: accent }),
      label(247, y, message, { size: 23 }),
      index === 0 ? label(1100, y, '(HEAD -> main)', { size: 20, fill: accent, anchor: 'end' }) : '',
      label(1221, y, date, { size: 20, fill: muted, anchor: 'end' }),
    ].join(''));
  });
  return {
    id: 'about', width: 1280, height: 118 + config.about.length * 53,
    alt: `About ${config.name}. ${config.about.map(({ message }) => message).join('. ')}.`,
    body: label(47, 57, 'git log --graph --oneline', { size: 30 }) + animate(
      'trace', 180, rect(78, 111, 3, (config.about.length - 1) * 53, theme.squares[2]),
    ) + rows,
  };
}

function stack(theme) {
  const tiles = blocks(config.stack, ({ name, icon: logo }, i) => {
    const x = 45 + (i % 8) * 150;
    const y = 89 + Math.floor(i / 8) * 129;
    return rect(x, y, 140, 116, theme.squares[0], { stroke: theme.border })
      + animate('flip', i * 91, icon(logo, x + 50, y + 18, 40)
        + label(x + 70, y + 91, name, { size: name.length > 12 ? 15 : 18, anchor: 'middle' }));
  });
  return {
    id: 'stack', width: 1280, height: 98 + Math.ceil(config.stack.length / 8) * 129,
    alt: `Tech stack. ${config.stack.map(({ name }) => name).join(', ')}.`,
    body: label(45, 57, 'Tech stack', { size: 32 }) + tiles,
  };
}

function stats(theme) {
  const { commits, pullRequests, issues, stars, repos } = activity.stats;
  const metrics = [['Commits', commits], ['PRs', pullRequests], ['Issues', issues], ['Stars', stars], ['Repos', repos]];
  const max = Math.max(1, ...metrics.map(([, value]) => value));
  const columns = blocks(metrics, ([name, value], i) => {
    const x = 54 + i * 108;
    const height = Math.round(9 * Math.log1p(value) / Math.log1p(max));
    const squares = Array.from({ length: 9 }, (_, level) => {
      const y = 291 - level * 19;
      return rect(x, y, 76, 15, theme.squares[0])
        + (level < height ? animate('rise', i * 105 + level * 73, rect(x, y, 76, 15, theme.squares[1 + Math.floor(level / 3)])) : '');
    }).join('');
    return squares + animate('rise', 900 + i * 85, label(x + 38, 306 - Math.max(1, height) * 19, fmt.format(value), { size: 22, anchor: 'middle' }))
      + label(x + 38, 345, name, { size: 19, fill: muted, anchor: 'middle' });
  });
  const scope = includesPrivateStats ? 'Public + private' : 'Public';
  const badge = snapshot ? label(590, 57, scope, { size: 19, fill: accent, anchor: 'end' }) : sampleBadge(590);
  return {
    id: 'stats', width: 630, height: 386,
    alt: `GitHub stats${sampleText}.${snapshot ? ` ${scope} activity.` : ''} ${metrics.map(([name, value]) => `${name}: ${fmt.format(value)}`).join(', ')}.`,
    body: label(42, 57, 'GitHub stats', { size: 32 }) + badge
      + label(42, 92, 'Past year / stars and repos all-time', { size: 19, fill: muted }) + columns,
  };
}

function languages(theme) {
  const chartColors = { Python: '#0F9D80', TypeScript: '#3B63E6' };
  const shares = languageShares(activity.languages).map((share) => ({
    ...share,
    color: chartColors[share.name] ?? share.color ?? theme.squares[2],
  }));
  const colors = shares.flatMap(({ color, squares }) => Array(squares).fill(color));
  const grid = Array.from({ length: 100 }, (_, index) => {
    const x = 43 + (index % 10) * 24;
    const y = 114 + Math.floor(index / 10) * 24;
    return rect(x, y, 20, 20, theme.squares[0]) + (colors[index] ? animate('pop', index * 14, rect(x, y, 20, 20, colors[index])) : '');
  }).join('');
  const legend = shares.length ? blocks(shares, ({ name, color, squares }, i) => {
    const y = 135 + i * 37;
    return animate('pop', 350 + i * 130, rect(315, y - 16, 15, 15, color)
      + label(344, y, name, { size: 20 }) + label(585, y, `${squares}%`, { size: 20, anchor: 'end', fill: muted }));
  }) : label(315, 140, 'No language data', { size: 20, fill: muted });
  return {
    id: 'languages', width: 630, height: 386,
    alt: `Repository languages${sampleText}.${includesPrivateLanguages ? ' Includes private repositories.' : ''} ${shares.map(({ name, squares }) => `${name} ${squares}%`).join(', ')}.`,
    body: label(42, 57, 'Languages', { size: 32 }) + sampleBadge(590)
      + label(42, 92, includesPrivateLanguages ? '1 square = 1% of public + private code' : 'Each square is 1% of detected code', { size: 19, fill: muted }) + grid + legend,
  };
}

function contributions(theme) {
  const { weeks, totalContributions } = activity.calendar;
  const { current, longest } = streaks(weeks);
  let lastMonth = -1;
  let lastLabel = -4;
  const grid = blocks(weeks, ({ contributionDays }, week) => {
    const x = 48 + week * 14;
    const date = new Date(contributionDays.at(-1).date);
    const month = date.getUTCMonth();
    const showMonth = month !== lastMonth && week - lastLabel >= 4;
    if (showMonth) {
      lastLabel = week;
      lastMonth = month;
    }
    return (showMonth ? label(x, 113, monthFormat.format(date), { size: 16, fill: muted }) : '')
      + blocks(contributionDays, (day) => {
        const y = 128 + day.weekday * 19;
        const active = longest.start && day.date >= longest.start && day.date <= longest.end;
        const offset = Math.round((Date.parse(day.date) - Date.parse(longest.start)) / 86_400_000);
        const square = rect(x, y, 11, 15, theme.squares[activityLevel(day.contributionLevel)]);
        if (!active) return square;
        return square + animate('flash', 630 + offset * Math.min(95, 1600 / longest.length), rect(x, y, 11, 15, accent, { stroke: theme.text }));
      });
  });
  const dates = ({ start, end }) => start ? `${dateFormat.format(new Date(start))} - ${dateFormat.format(new Date(end))}` : 'No active streak';
  return {
    id: 'streak', width: 1280, height: 330, seconds: 14,
    alt: `Contribution calendar${sampleText}.${includesPrivateContributions ? ' Includes private activity.' : ''} ${fmt.format(totalContributions)} contributions in the past year. Current streak: ${current.length} days. Longest streak: ${longest.length} days.`,
    body: label(46, 57, 'Contribution streak', { size: 32 }) + sampleBadge(1224)
      + label(47, 88, includesPrivateContributions ? 'Past year / includes private activity' : 'Past year', { size: 19, fill: muted }) + grid
      + rect(840, 81, 1, 205, theme.border)
      + label(872, 121, fmt.format(totalContributions), { size: 34, fill: accent })
      + label(872, 151, 'Total contributions', { size: 20, fill: muted })
      + label(872, 191, `${current.length}d current streak`, { size: 23 })
      + label(872, 218, dates(current), { size: 18, fill: muted })
      + label(872, 256, `${longest.length}d longest streak`, { size: 23 })
      + label(872, 283, dates(longest), { size: 18, fill: muted })
      + label(48, 296, 'Less', { size: 16, fill: muted })
      + blocks(theme.squares, (fill, i) => rect(99 + i * 16, 282, 12, 13, fill))
      + label(187, 296, 'More', { size: 16, fill: muted }),
  };
}

function project(theme, item, index) {
  const { name, description, language, tags, url } = item;
  const languageColors = { Python: '#3572A5', 'Jupyter Notebook': '#DA5B0B', TypeScript: '#3178C6' };
  let x = 41;
  const badges = blocks(tags, (tag) => {
    const width = tag.length * 11 + 23;
    const badge = rect(x, 211, width, 34, theme.squares[0], { stroke: theme.border })
      + label(x + 11, 234, tag, { size: 17, fill: muted });
    x += width + 9;
    return badge;
  });
  return {
    id: `project-${index + 1}`, width: 630, height: 272, url,
    alt: `${name}. ${description} ${language}. ${tags.join(', ')}.`,
    body: rect(41, 42, 13, 13, accent) + label(67, 58, name, { size: 29 })
      + label(588, 57, '↗', { size: 30, fill: accent, anchor: 'end' })
      + blocks(wrap(description, 43), (line, i) => label(41, 106 + i * 29, line, { size: 21, fill: muted }))
      + rect(42, 175, 12, 12, languageColors[language] ?? accent)
      + label(64, 186, language, { size: 20 }) + animate('pop', index * 120, badges),
  };
}

function openTo() {
  const lines = config.openTo.flatMap((paragraph) => wrap(paragraph, 83));
  return {
    id: 'open-to', width: 1280, height: 107 + lines.length * 33,
    alt: `Open to. ${config.openTo.join(' ')}`,
    body: label(45, 57, 'Open to', { size: 32 })
      + blocks(lines, (line, i) => label(45, 106 + i * 33, line, { size: 23 })),
  };
}

function link(theme, item, index) {
  const { name, icon: logo, url } = item;
  return {
    id: `link-${index + 1}`, width: 295, height: 99, url, alt: name,
    body: rect(21, 25, 49, 49, theme.squares[0])
      + animate('flip', index * 160, icon(logo, 33, 37, 25))
      + label(86, 58, name, { size: 23 }) + label(272, 58, '↗', { size: 23, fill: accent, anchor: 'end' }),
  };
}

function footer(theme) {
  const bar = Array.from({ length: 54 }, (_, i) => {
    const x = 46 + i * 22;
    return rect(x, 89, 17, 17, theme.squares[0]) + animate('pop', i * 34, rect(x, 89, 17, 17, theme.squares[1 + Math.floor(i / 14)]));
  }).join('');
  return {
    id: 'footer', width: 1280, height: 178, seconds: 11,
    alt: `git push origin main. Everything up-to-date. ${config.signOff}`,
    body: label(45, 58, '$ git push origin main', { size: 27 }) + bar
      + animate('flash', 1750, label(45, 145, 'Everything up-to-date', { size: 23, fill: accent }))
      + label(1234, 145, config.signOff, { size: 23, fill: muted, anchor: 'end' }),
  };
}

function rows(theme) {
  const links = config.links.map((item, index) => link(theme, item, index));
  const linkRows = [];
  for (let i = 0; i < links.length; i += 4) {
    linkRows.push(links.slice(i, i + 4));
  }
  return [
    [header(theme)], [terminalCard(config, theme)], [about(theme)], [stack(theme)], [stats(theme), languages(theme)],
    [streakCard(activity, theme, !snapshot)], [contributions(theme)],
    [{ id: 'projects', width: 1280, height: 93, alt: 'Selected projects', body: label(45, 57, 'Selected projects', { size: 32 }) }],
    config.projects.slice(0, 2).map((item, i) => project(theme, item, i)),
    config.projects.slice(2).map((item, i) => project(theme, item, i + 2)),
    [openTo()],
    ...linkRows,
    [footer(theme)],
  ];
}

function picture({ id, alt, url, width }) {
  const base = `./profile/cards/${id}`;
  const displayWidth = { 1280: 100, 630: 49, 295: 23 }[width];
  const img = `<picture><source media="(prefers-color-scheme: dark)" srcset="${base}-dark.svg"><img src="${base}-light.svg" width="${displayWidth}%" alt="${escape(alt)}"></picture>`;
  return url ? `<a href="${escape(url)}">${img}</a>` : img;
}

const cardsDir = new URL('cards/', import.meta.url);
await mkdir(cardsDir, { recursive: true });
const lightRows = rows(themes.light);
const darkRows = rows(themes.dark);
for (const [mode, cards] of [['light', lightRows], ['dark', darkRows]]) {
  for (const card of cards.flat()) {
    await writeFile(new URL(`${card.id}-${mode}.svg`, cardsDir), await svg(card, themes[mode]));
  }
}

const groups = lightRows.map((row) => `<p align="center">\n  ${row.map(picture).join('\n  ')}\n</p>`);
const readme = '<!-- Generated by npm run render. Edit profile/config.json to update this profile. -->\n\n'
  + groups.join('\n\n') + '\n';
await writeFile(new URL('../README.md', import.meta.url), readme);
console.log(`Rendered ${lightRows.flat().length} cards in two themes (${snapshot ? 'GitHub data' : 'sample data'}).`);
