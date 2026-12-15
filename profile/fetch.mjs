import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';

const { username } = JSON.parse(await readFile(new URL('config.json', import.meta.url), 'utf8'));
const token = process.env.GITHUB_TOKEN;

if (!token) {
  console.log('GITHUB_TOKEN is missing. Skipping the GitHub data refresh.');
  process.exit(0);
}

async function query(graphql, variables) {
  const response = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'User-Agent': `${username}-profile-cards`,
    },
    body: JSON.stringify({ query: graphql, variables }),
    signal: AbortSignal.timeout(30_000),
  });

  if (!response.ok) {
    throw new Error(`GitHub GraphQL returned HTTP ${response.status}`);
  }

  const { data, errors } = await response.json();
  if (errors?.length) {
    throw new Error(errors.map(({ message }) => message).join('\n'));
  }

  return data.user;
}

const { contributionsCollection: activity, followers } = await query(
  `query ProfileActivity($login: String!) {
    user(login: $login) {
      followers { totalCount }
      contributionsCollection {
        totalCommitContributions
        totalPullRequestContributions
        totalIssueContributions
        contributionCalendar {
          totalContributions
          weeks { contributionDays { date contributionCount contributionLevel weekday } }
        }
      }
    }
  }`,
  { login: username },
);

const languages = {};
let stars = 0;
let repos = 0;
let cursor = null;
do {
  const { repositories } = await query(
    `query ProfileRepositories($login: String!, $after: String) {
      user(login: $login) {
        repositories(first: 50, after: $after, ownerAffiliations: [OWNER], privacy: PUBLIC, isFork: false) {
          totalCount
          pageInfo { hasNextPage endCursor }
          nodes {
            stargazerCount
            languages(first: 100, orderBy: { field: SIZE, direction: DESC }) {
              edges { size node { name color } }
            }
          }
        }
      }
    }`,
    { login: username, after: cursor },
  );
  repos = repositories.totalCount;
  for (const repo of repositories.nodes) {
    stars += repo.stargazerCount;
    for (const { node, size } of repo.languages.edges) {
      languages[node.name] ??= { name: node.name, color: node.color, bytes: 0 };
      languages[node.name].bytes += size;
    }
  }
  cursor = repositories.pageInfo.hasNextPage ? repositories.pageInfo.endCursor : null;
} while (cursor);

const snapshot = {
  username,
  stats: {
    commits: activity.totalCommitContributions,
    pullRequests: activity.totalPullRequestContributions,
    issues: activity.totalIssueContributions,
    stars,
    repos,
    followers: followers.totalCount,
  },
  languages: Object.values(languages),
  calendar: activity.contributionCalendar,
};

const dataDir = new URL('data/', import.meta.url);
const target = new URL('github.json', dataDir);
const temporary = new URL(`github.${process.pid}.tmp`, dataDir);
await mkdir(dataDir, { recursive: true });
await writeFile(temporary, `${JSON.stringify(snapshot, null, 2)}\n`);
await rename(temporary, target);
console.log(`Fetched GitHub profile data for ${username}.`);
