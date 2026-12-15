import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { streaks } from './activity.mjs';

const { username } = JSON.parse(await readFile(new URL('config.json', import.meta.url), 'utf8'));
const privateToken = process.env.PROFILE_PRIVATE_TOKEN;
const token = privateToken || process.env.GITHUB_TOKEN;

if (!token) {
  console.log('Set PROFILE_PRIVATE_TOKEN or GITHUB_TOKEN to refresh GitHub data.');
  process.exit(0);
}

async function request(path, options = {}) {
  const url = new URL(path, 'https://api.github.com');
  const response = await fetch(url, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'Content-Type': 'application/json',
      'User-Agent': `${username}-profile-cards`,
    },
    signal: AbortSignal.timeout(30_000),
  });

  if (!response.ok) {
    throw new Error(`GitHub API returned HTTP ${response.status} for ${url.pathname}.`);
  }
  return response.json();
}

async function query(graphql, variables) {
  const { data, errors } = await request('/graphql', {
    method: 'POST',
    body: JSON.stringify({ query: graphql, variables }),
  });
  if (errors?.length || !data?.user) {
    throw new Error(`GitHub GraphQL could not read profile data for ${username}. Check token access.`);
  }
  return data.user;
}

const { createdAt, contributionsCollection: activity, followers } = await query(
  `query ProfileCalendar($login: String!) {
    user(login: $login) {
      createdAt
      followers { totalCount }
      contributionsCollection {
        startedAt
        endedAt
        restrictedContributionsCount
        contributionCalendar {
          totalContributions
          weeks { contributionDays { date contributionCount contributionLevel weekday } }
        }
      }
    }
  }`,
  { login: username },
);

async function allTimeStreak() {
  const since = createdAt.slice(0, 10);
  const today = activity.endedAt.slice(0, 10);
  const firstYear = Number(since.slice(0, 4));
  const lastYear = Number(today.slice(0, 4));
  const years = Array.from({ length: lastYear - firstYear + 1 }, (_, i) => firstYear + i);
  const yearWeeks = await Promise.all(years.map(async (year) => {
    const from = year === firstYear ? `${since}T00:00:00Z` : `${year}-01-01T00:00:00Z`;
    const to = year === lastYear ? activity.endedAt : `${year}-12-31T23:59:59Z`;
    const { contributionsCollection: { contributionCalendar } } = await query(
      `query ProfileCalendarYear($login: String!, $from: DateTime!, $to: DateTime!) {
        user(login: $login) {
          contributionsCollection(from: $from, to: $to) {
            contributionCalendar { weeks { contributionDays { date contributionCount } } }
          }
        }
      }`,
      { login: username, from, to },
    );
    return contributionCalendar.weeks.map(({ contributionDays }) => ({
      contributionDays: contributionDays.filter(({ date }) => date >= from.slice(0, 10) && date <= to.slice(0, 10)),
    }));
  }));
  const weeks = yearWeeks.flat();
  const totalContributions = weeks.flatMap(({ contributionDays }) => contributionDays)
    .reduce((sum, { contributionCount }) => sum + contributionCount, 0);
  return { since, asOf: today, totalContributions, ...streaks(weeks, today) };
}

const dateRange = `${activity.startedAt.slice(0, 10)}..${activity.endedAt.slice(0, 10)}`;
async function searchTotal(endpoint, qualifiers) {
  // Restricted calendar totals do not distinguish commits, PRs, and issues.
  const visibility = privateToken ? '' : ' is:public';
  const params = new URLSearchParams({ q: `author:${username} ${qualifiers}${visibility}`, per_page: '1' });
  const search = await request(`/search/${endpoint}?${params}`);
  if (search.incomplete_results || !Number.isSafeInteger(search.total_count)) {
    throw new Error(`GitHub returned an incomplete count for ${qualifiers}.`);
  }
  return search.total_count;
}

const languages = new Map();
async function aggregateRepositories(privacy) {
  let stars = 0;
  let count = 0;
  let cursor = null;
  do {
    const { repositories } = await query(
      `query ProfileRepositories($login: String!, $after: String, $privacy: RepositoryPrivacy!) {
        user(login: $login) {
          repositories(first: 50, after: $after, ownerAffiliations: [OWNER], privacy: $privacy) {
            pageInfo { hasNextPage endCursor }
            nodes {
              isFork
              stargazerCount
              languages(first: 100, orderBy: { field: SIZE, direction: DESC }) {
                edges { size node { name color } }
              }
            }
          }
        }
      }`,
      { login: username, after: cursor, privacy },
    );
    count += repositories.nodes.length;
    for (const repo of repositories.nodes) {
      stars += repo.stargazerCount;
      if (repo.isFork) continue;
      for (const { node, size } of repo.languages?.edges ?? []) {
        const language = languages.get(node.name) ?? { name: node.name, color: node.color, bytes: 0 };
        language.bytes += size;
        languages.set(node.name, language);
      }
    }
    cursor = repositories.pageInfo.hasNextPage ? repositories.pageInfo.endCursor : null;
  } while (cursor);
  return { stars, count };
}

const publicRepos = await aggregateRepositories('PUBLIC');
const privateRepos = privateToken ? await aggregateRepositories('PRIVATE') : { stars: 0, count: 0 };
if (privateToken && !privateRepos.count) {
  throw new Error('PROFILE_PRIVATE_TOKEN did not return any owned private repositories.');
}

const [commits, pullRequests, issues, streakOverview] = await Promise.all([
  searchTotal('commits', `author-date:${dateRange}`),
  searchTotal('issues', `is:pr created:${dateRange}`),
  searchTotal('issues', `is:issue created:${dateRange}`),
  allTimeStreak(),
]);

const snapshot = {
  username,
  includesPrivateStats: Boolean(privateToken),
  includesPrivateLanguages: Boolean(privateToken),
  includesPrivateContributions: Boolean(privateToken) || activity.restrictedContributionsCount > 0,
  stats: {
    commits,
    pullRequests,
    issues,
    stars: publicRepos.stars + privateRepos.stars,
    repos: publicRepos.count + privateRepos.count,
    followers: followers.totalCount,
  },
  languages: [...languages.values()],
  calendar: activity.contributionCalendar,
  streakOverview,
};

const dataDir = new URL('data/', import.meta.url);
const target = new URL('github.json', dataDir);
const temporary = new URL(`github.${process.pid}.tmp`, dataDir);
await mkdir(dataDir, { recursive: true });
await writeFile(temporary, `${JSON.stringify(snapshot, null, 2)}\n`);
await rename(temporary, target);
console.log(`Fetched GitHub profile data for ${username}.`);
