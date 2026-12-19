import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_PATH = path.resolve(__dirname, '..', 'src', 'github.json');
const FALLBACK = { publicRepos: 30, mergedPrs: 14 };

async function fetchJson(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(url, {
      headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'ajmine-portfolio-build' },
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

async function main() {
  let publicRepos = FALLBACK.publicRepos;
  let mergedPrs = FALLBACK.mergedPrs;

  try {
    const user = await fetchJson('https://api.github.com/users/ajmine03');
    if (typeof user?.public_repos === 'number' && user.public_repos > 0) {
      publicRepos = user.public_repos;
    }
  } catch (err) {
    console.warn(`[fetch_github] user fetch failed (${err.message}), using fallback ${publicRepos}`);
  }

  try {
    const prs = await fetchJson('https://api.github.com/search/issues?q=author:ajmine03+type:pr+is:merged');
    if (typeof prs?.total_count === 'number' && prs.total_count >= 0) {
      mergedPrs = prs.total_count;
    }
  } catch (err) {
    console.warn(`[fetch_github] PR search failed (${err.message}), using fallback ${mergedPrs}`);
  }

  await fs.mkdir(path.dirname(OUT_PATH), { recursive: true });
  await fs.writeFile(OUT_PATH, JSON.stringify({ publicRepos, mergedPrs }, null, 2) + '\n');
  console.log(`[fetch_github] wrote src/github.json:`, { publicRepos, mergedPrs });
}

main();
