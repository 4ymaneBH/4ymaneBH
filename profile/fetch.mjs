import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';

const { username } = JSON.parse(await readFile(new URL('config.json', import.meta.url), 'utf8'));
const token = process.env.GITHUB_TOKEN;
const privateToken = process.env.PROFILE_PRIVATE_TOKEN;

if (!token) {
  console.log('GITHUB_TOKEN is missing. Skipping the GitHub data refresh.');
  process.exit(0);
}

async function query(authToken, graphql, variables) {
  const response = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${authToken}`,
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
    if (authToken === privateToken) {
      throw new Error('GitHub GraphQL could not read the private profile data. Check PROFILE_PRIVATE_TOKEN access.');
    }
    throw new Error(errors.map(({ message }) => message).join('\n'));
  }
  if (!data?.user) {
    throw new Error(`GitHub GraphQL did not return the profile for ${username}.`);
  }

  return data.user;
}

const { contributionsCollection: publicActivity, followers } = await query(
  token,
  `query ProfilePublicActivity($login: String!) {
    user(login: $login) {
      followers { totalCount }
      contributionsCollection {
        commits: commitContributionsByRepository(maxRepositories: 100) {
          repository { visibility }
          contributions(first: 1) { totalCount }
        }
        pullRequests: pullRequestContributionsByRepository(maxRepositories: 100) {
          repository { visibility }
          contributions(first: 1) { totalCount }
        }
        issues: issueContributionsByRepository(maxRepositories: 100) {
          repository { visibility }
          contributions(first: 1) { totalCount }
        }
      }
    }
  }`,
  { login: username },
);

const { contributionsCollection: { contributionCalendar, restrictedContributionsCount } } = await query(
  privateToken || token,
  `query ProfileCalendar($login: String!) {
    user(login: $login) {
      contributionsCollection {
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

const languages = new Map();
async function aggregateRepositories(authToken, privacy) {
  const publicRepos = privacy === 'PUBLIC';
  let stars = 0;
  let count = 0;
  let cursor = null;
  do {
    const { repositories } = await query(
      authToken,
      `query ProfileRepositories($login: String!, $after: String, $privacy: RepositoryPrivacy!, $publicRepos: Boolean!) {
        user(login: $login) {
          repositories(first: 50, after: $after, ownerAffiliations: [OWNER], privacy: $privacy, isFork: false) {
            pageInfo { hasNextPage endCursor }
            nodes {
              stargazerCount @include(if: $publicRepos)
              languages(first: 100, orderBy: { field: SIZE, direction: DESC }) {
                edges { size node { name color } }
              }
            }
          }
        }
      }`,
      { login: username, after: cursor, privacy, publicRepos },
    );
    count += repositories.nodes.length;
    for (const repo of repositories.nodes) {
      if (publicRepos) stars += repo.stargazerCount;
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

const { stars, count: repos } = await aggregateRepositories(token, 'PUBLIC');
if (privateToken) {
  const { count } = await aggregateRepositories(privateToken, 'PRIVATE');
  if (!count) throw new Error('PROFILE_PRIVATE_TOKEN did not return any owned private non-fork repositories.');
}

const publicTotal = (groups) => groups.reduce(
  (sum, group) => sum + (group.repository.visibility === 'PUBLIC' ? group.contributions.totalCount : 0),
  0,
);

const snapshot = {
  username,
  includesPrivateLanguages: Boolean(privateToken),
  includesPrivateContributions: Boolean(privateToken) || restrictedContributionsCount > 0,
  stats: {
    commits: publicTotal(publicActivity.commits),
    pullRequests: publicTotal(publicActivity.pullRequests),
    issues: publicTotal(publicActivity.issues),
    stars,
    repos,
    followers: followers.totalCount,
  },
  languages: [...languages.values()],
  calendar: contributionCalendar,
};

const dataDir = new URL('data/', import.meta.url);
const target = new URL('github.json', dataDir);
const temporary = new URL(`github.${process.pid}.tmp`, dataDir);
await mkdir(dataDir, { recursive: true });
await writeFile(temporary, `${JSON.stringify(snapshot, null, 2)}\n`);
await rename(temporary, target);
console.log(`Fetched GitHub profile data for ${username}.`);
