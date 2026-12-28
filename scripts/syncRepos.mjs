import fs from 'node:fs';
import https from 'node:https';
import { loadRepos } from '../src/services/repos.js';

/**
 * Refreshes src/data/repos.json before each dev server start and build.
 * On failure the existing file is kept so the build still succeeds.
 */

const GITHUB_USERNAME = 'austinz2428';
const OUTPUT_FILE = new URL('../src/data/repos.json', import.meta.url);

// node:https rather than fetch, so this also runs on Node 16.
function request(path, accept) {
  const headers = { 'User-Agent': 'portfolio-repo-sync', Accept: accept };
  if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;

  return new Promise((resolve, reject) => {
    const req = https.get(`https://api.github.com${path}`, { headers, timeout: 8000 }, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => {
        body += chunk;
      });
      res.on('end', () => resolve({ status: res.statusCode, body }));
      res.on('error', reject);
    });
    req.on('timeout', () => req.destroy(new Error('request timed out')));
    req.on('error', reject);
  });
}

try {
  // No previous list is passed on purpose: every build re-reads all READMEs,
  // so changes to the excerpt rules also take effect.
  const repos = await loadRepos(GITHUB_USERNAME, request);
  fs.writeFileSync(OUTPUT_FILE, `${JSON.stringify({ repos }, null, 2)}\n`);
  console.log(`[syncRepos] ${repos.length} repositories: ${repos.map((r) => r.name).join(', ')}`);
} catch (err) {
  console.warn(`[syncRepos] Keeping existing repos.json (${err.message})`);
}
