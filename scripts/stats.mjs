// Draws assets/stats.svg from public GitHub data: stars, repositories and languages.
// Runs once a day through .github/workflows/stats.yml. No external services involved.

import { mkdirSync, writeFileSync } from 'node:fs';

const USER = 'lupzn';
const OUT = 'assets/stats.svg';

const headers = { 'User-Agent': `${USER}-profile-stats`, Accept: 'application/vnd.github+json' };
if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;

async function get(url) {
  const res = await fetch(url, { headers });
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}: ${url}`);
  return res.json();
}

// Own public repositories only: no forks, nothing archived, not this profile repo.
const repos = (await get(`https://api.github.com/users/${USER}/repos?per_page=100&type=owner`)).filter(
  (r) => !r.fork && !r.archived && r.name.toLowerCase() !== USER,
);

const stars = repos.reduce((sum, r) => sum + r.stargazers_count, 0);

const bytes = {};
for (const repo of repos) {
  const langs = await get(repo.languages_url);
  for (const [lang, n] of Object.entries(langs)) bytes[lang] = (bytes[lang] ?? 0) + n;
}
const sorted = Object.entries(bytes).sort((a, b) => b[1] - a[1]);
const total = sorted.reduce((sum, [, n]) => sum + n, 0) || 1;
const shown = sorted.slice(0, 4);
const rest = sorted.slice(4).reduce((sum, [, n]) => sum + n, 0);
if (rest > 0) shown.push(['Other', rest]);

// LUPZN brand: void background, hairline border, gold, light text, muted grey.
// The language bar borrows the holo colours of the emblem ring.
const C = { bg: '#060610', line: '#262A3A', gold: '#D4A544', text: '#ECEDF4', muted: '#9DA2B8' };
const BAR = ['#D4A544', '#9B7BFF', '#4DD2FF', '#FF6B6B', '#5EF2A3'];

const W = 495;
const H = 195;
const X = 25;
const BAR_W = W - 2 * X;
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const num = (n) => n.toLocaleString('en-US');
const pct = (n) => `${((n / total) * 100).toFixed(1)}%`;

const figures = [
  [num(stars), stars === 1 ? 'star earned' : 'stars earned'],
  [num(repos.length), repos.length === 1 ? 'public repository' : 'public repositories'],
  [num(sorted.length), sorted.length === 1 ? 'language' : 'languages'],
]
  .map(
    ([value, label], i) =>
      `<text x="${X + i * 150}" y="82" class="n">${esc(value)}</text>` +
      `<text x="${X + i * 150}" y="101" class="l">${esc(label)}</text>`,
  )
  .join('');

let x = X;
const segments = shown
  .map(([, n], i) => {
    const w = (n / total) * BAR_W;
    const rect = `<rect x="${x.toFixed(2)}" y="134" width="${w.toFixed(2)}" height="8" fill="${BAR[i]}"/>`;
    x += w;
    return rect;
  })
  .join('');

const legend = shown
  .map(([lang, n], i) => {
    const lx = X + (i % 3) * 150;
    const ly = 166 + Math.floor(i / 3) * 18;
    return (
      `<circle cx="${lx + 4}" cy="${ly - 4}" r="4" fill="${BAR[i]}"/>` +
      `<text x="${lx + 14}" y="${ly}" class="t">${esc(lang)} <tspan class="l">${pct(n)}</tspan></text>`
    );
  })
  .join('');

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="title">
<title id="title">GitHub stats for ${USER}: ${num(stars)} stars, ${num(repos.length)} public repositories, ${sorted.length} languages</title>
<style>
text{font-family:'Segoe UI',Ubuntu,'Helvetica Neue',Arial,sans-serif}
.h{font-size:16px;font-weight:600;fill:${C.gold}}
.n{font-size:26px;font-weight:600;fill:${C.text}}
.l{font-size:12px;fill:${C.muted}}
.t{font-size:12px;fill:${C.text}}
</style>
<rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="6" fill="${C.bg}" stroke="${C.line}"/>
<text x="${X}" y="38" class="h">${USER} on GitHub</text>
${figures}
<text x="${X}" y="124" class="l">Top languages</text>
<clipPath id="bar"><rect x="${X}" y="134" width="${BAR_W}" height="8" rx="4"/></clipPath>
<g clip-path="url(#bar)">${segments}</g>
${legend}
</svg>
`;

mkdirSync('assets', { recursive: true });
writeFileSync(OUT, svg);
console.log(`${OUT}: ${stars} stars, ${repos.length} repos, ${sorted.length} languages`);
