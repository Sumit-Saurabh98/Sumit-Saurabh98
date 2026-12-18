// Reads public GitHub data for the profile cards and saves it to profile/data/github.json.
// Needs GITHUB_TOKEN. Without one it prints a message and exits cleanly (render.mjs then uses sample data).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const config = JSON.parse(readFileSync(join(HERE, 'config.json'), 'utf8'));
const login = config.username;
const token = process.env.GITHUB_TOKEN;

if (!token) {
  console.log('fetch: GITHUB_TOKEN is not set, so no GitHub data was fetched. render.mjs will use labelled sample data.');
  process.exit(0);
}

async function gql(query, variables = {}) {
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { Authorization: `bearer ${token}`, 'Content-Type': 'application/json', 'User-Agent': 'profile-cards' },
    body: JSON.stringify({ query, variables }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body.errors) {
    throw new Error(`GitHub GraphQL failed (${res.status}): ${JSON.stringify(body.errors ?? body).slice(0, 500)}`);
  }
  return body.data;
}

const LEVEL = { NONE: 0, FIRST_QUARTILE: 1, SECOND_QUARTILE: 2, THIRD_QUARTILE: 3, FOURTH_QUARTILE: 4 };

// 1. Profile, calendar for the past year, PR / issue totals.
const base = await gql(
  `query($login:String!){ user(login:$login){
    login name createdAt
    followers{ totalCount }
    pullRequests{ totalCount }
    issues{ totalCount }
    contributionsCollection{ contributionCalendar{ totalContributions weeks{ contributionDays{ date contributionCount contributionLevel } } } }
  } }`,
  { login }
);
const user = base.user;
if (!user) throw new Error(`No GitHub user called ${login}`);

const calendar = user.contributionsCollection.contributionCalendar.weeks
  .flatMap((w) => w.contributionDays)
  .map((d) => ({ date: d.date, count: d.contributionCount, level: LEVEL[d.contributionLevel] ?? 0 }));

// 2. Commits for every year since the account was created (one collection per calendar year).
const firstYear = new Date(user.createdAt).getUTCFullYear();
const now = new Date();
const years = [];
for (let y = firstYear; y <= now.getUTCFullYear(); y++) years.push(y);
const yearQuery = years
  .map((y) => {
    const to = y === now.getUTCFullYear() ? now.toISOString() : `${y}-12-31T23:59:59Z`;
    return `y${y}: contributionsCollection(from:"${y}-01-01T00:00:00Z", to:"${to}"){ totalCommitContributions }`;
  })
  .join('\n');
const yearData = (await gql(`query($login:String!){ user(login:$login){ ${yearQuery} } }`, { login })).user;
const commits = years.reduce((s, y) => s + yearData[`y${y}`].totalCommitContributions, 0);

// 3. Public repositories the user owns (not forks): stars and language sizes.
let after = null;
let repoCount = 0, stars = 0;
const langs = new Map();
const repos = {};
do {
  const page = (
    await gql(
      `query($login:String!,$after:String){ user(login:$login){
        repositories(ownerAffiliations:OWNER, privacy:PUBLIC, isFork:false, first:100, after:$after){
          totalCount pageInfo{ hasNextPage endCursor }
          nodes{ name url stargazerCount primaryLanguage{ name color }
            languages(first:30, orderBy:{field:SIZE, direction:DESC}){ edges{ size node{ name color } } } }
        } } }`,
      { login, after }
    )
  ).user.repositories;
  repoCount = page.totalCount;
  for (const r of page.nodes) {
    stars += r.stargazerCount;
    repos[r.name] = { url: r.url, stars: r.stargazerCount, language: r.primaryLanguage?.name ?? null, color: r.primaryLanguage?.color ?? null };
    for (const e of r.languages.edges) {
      const cur = langs.get(e.node.name) ?? { name: e.node.name, size: 0, color: e.node.color };
      cur.size += e.size;
      langs.set(e.node.name, cur);
    }
  }
  after = page.pageInfo.hasNextPage ? page.pageInfo.endCursor : null;
} while (after);

const out = {
  login: user.login,
  name: user.name,
  followers: user.followers.totalCount,
  totals: { commits, prs: user.pullRequests.totalCount, issues: user.issues.totalCount, stars, repos: repoCount },
  calendar,
  languages: [...langs.values()].sort((a, b) => b.size - a.size),
  repos,
};

const file = join(HERE, 'data', 'github.json');
mkdirSync(dirname(file), { recursive: true });
writeFileSync(file, JSON.stringify(out, null, 2) + '\n');
console.log(
  `fetch: saved ${file}\n  commits ${commits}, PRs ${out.totals.prs}, issues ${out.totals.issues}, stars ${stars}, repos ${repoCount}, followers ${out.followers}, ${calendar.length} calendar days, ${out.languages.length} languages`
);
