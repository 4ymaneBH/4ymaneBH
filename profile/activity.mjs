const dayMs = 86_400_000;
const levels = ['NONE', 'FIRST_QUARTILE', 'SECOND_QUARTILE', 'THIRD_QUARTILE', 'FOURTH_QUARTILE'];

export const activityLevel = (value) => Math.max(0, levels.indexOf(value));

export function sampleActivity() {
  const first = Date.UTC(2025, 11, 14);
  const weeks = Array.from({ length: 52 }, (_, week) => ({
    contributionDays: Array.from({ length: 7 }, (_, weekday) => {
      const day = week * 7 + weekday;
      const score = (day * 37 + week * 13) % 100;
      const active = (day >= 202 && day <= 218) || score < (weekday % 6 ? 38 : 14);
      const contributionCount = active ? 1 + (day * 7 + week) % 11 : 0;
      return {
        date: new Date(first + day * dayMs).toISOString().slice(0, 10),
        weekday,
        contributionCount,
        contributionLevel: levels[Math.ceil(contributionCount / 3)],
      };
    }),
  }));
  const totalContributions = weeks.flatMap((week) => week.contributionDays)
    .reduce((sum, day) => sum + day.contributionCount, 0);

  return {
    stats: { commits: 384, pullRequests: 47, issues: 19, stars: 26, repos: 14 },
    languages: [
      { name: 'Python', color: '#3572A5', bytes: 52 },
      { name: 'TypeScript', color: '#3178C6', bytes: 24 },
      { name: 'JavaScript', color: '#F1E05A', bytes: 12 },
      { name: 'HTML', color: '#E34C26', bytes: 7 },
      { name: 'Shell', color: '#89E051', bytes: 5 },
    ],
    calendar: { weeks, totalContributions },
  };
}

export function languageShares(languages) {
  const sorted = languages.filter(({ bytes }) => bytes > 0)
    .sort((a, b) => b.bytes - a.bytes || a.name.localeCompare(b.name));
  const visible = sorted.slice(0, 5);
  if (sorted.length > 5) {
    const bytes = sorted.slice(5).reduce((sum, lang) => sum + lang.bytes, 0);
    visible.push({ name: 'Other', color: '#9B8A86', bytes });
  }

  const total = visible.reduce((sum, lang) => sum + lang.bytes, 0);
  const shares = visible.map((lang) => {
    const exact = lang.bytes * 100 / total;
    return { ...lang, squares: Math.floor(exact), remainder: exact % 1 };
  });
  const allocated = shares.reduce((sum, lang) => sum + lang.squares, 0);
  const remainders = shares.toSorted((a, b) => b.remainder - a.remainder);
  for (const lang of remainders.slice(0, 100 - allocated)) {
    lang.squares += 1;
  }
  return shares;
}

export function streaks(weeks, asOf) {
  const days = weeks.flatMap((week) => week.contributionDays);
  const empty = { length: 0, start: '', end: '' };
  let run = empty;
  let longest = empty;
  for (const day of days) {
    if (!day.contributionCount) continue;

    const consecutive = Date.parse(day.date) - Date.parse(run.end) === dayMs;
    run = { length: consecutive ? run.length + 1 : 1, start: consecutive ? run.start : day.date, end: day.date };
    if (run.length >= longest.length) longest = run;
  }

  const daysSinceRun = (Date.parse(asOf ?? days.at(-1)?.date) - Date.parse(run.end)) / dayMs;
  return { longest, current: daysSinceRun >= 0 && daysSinceRun <= 1 ? run : empty };
}
