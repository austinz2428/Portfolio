import fs from 'node:fs';
import path from 'node:path';
import https from 'node:https';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const OUTPUT_FILE = path.join(ROOT_DIR, 'src', 'data', 'pinnedRepos.json');

const GITHUB_USERNAME = 'austinz2428';
const REQUEST_TIMEOUT_MS = 8000;

/**
 * Performs an HTTPS GET request using Node's built-in https module so it works
 * across Node 16+ without requiring global fetch.
 */
function fetchText(url, extraHeaders = {}) {
  return new Promise((resolve, reject) => {
    const req = https.get(
      url,
      {
        headers: {
          'User-Agent': 'Portfolio-Pinned-Sync',
          ...extraHeaders,
        },
        timeout: REQUEST_TIMEOUT_MS,
      },
      (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          res.resume();
          fetchText(res.headers.location, extraHeaders).then(resolve, reject);
          return;
        }

        if (res.statusCode < 200 || res.statusCode >= 300) {
          res.resume();
          reject(new Error(`HTTP ${res.statusCode} fetching ${url}`));
          return;
        }

        let body = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => {
          body += chunk;
        });
        res.on('end', () => resolve(body));
      }
    );

    req.on('timeout', () => {
      req.destroy(new Error(`Request timed out for ${url}`));
    });
    req.on('error', reject);
  });
}

function decodeHtmlEntities(str) {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Extracts pinned repository metadata directly from the user's GitHub profile page HTML.
 */
function parsePinnedFromProfileHtml(html) {
  const itemMatches = html.matchAll(/<li[^>]*pinned-item-list-item[\s\S]*?<\/li>/g);
  const pinned = [];

  for (const match of itemMatches) {
    const block = match[0];
    const nameMatch = block.match(/<span class="repo"[^>]*>([\s\S]*?)<\/span>/);
    if (!nameMatch) continue;

    const name = decodeHtmlEntities(nameMatch[1]);
    const descMatch = block.match(/<p class="pinned-item-desc[^"]*">([\s\S]*?)<\/p>/);
    const langMatch = block.match(/<span itemprop="programmingLanguage">([\s\S]*?)<\/span>/);
    const hrefMatch = block.match(/<a[^>]*href="([^"]+)"/);

    pinned.push({
      name,
      url: hrefMatch ? `https://github.com${hrefMatch[1]}` : `https://github.com/${GITHUB_USERNAME}/${name}`,
      description: descMatch ? decodeHtmlEntities(descMatch[1]) : null,
      language: langMatch ? decodeHtmlEntities(langMatch[1]) : null,
    });
  }

  return pinned;
}

async function main() {
  try {
    const profileHtml = await fetchText(`https://github.com/${GITHUB_USERNAME}`);
    const pinnedItems = parsePinnedFromProfileHtml(profileHtml);

    if (pinnedItems.length === 0) {
      console.warn('[syncPinnedRepos] No pinned items parsed from GitHub profile HTML; keeping existing pinnedRepos.json.');
      return;
    }

    const apiHeaders = {
      Accept: 'application/vnd.github.v3+json',
    };
    if (process.env.GITHUB_TOKEN) {
      apiHeaders.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
    }

    let apiRepoMap = new Map();
    try {
      const apiRaw = await fetchText(
        `https://api.github.com/users/${GITHUB_USERNAME}/repos?sort=updated&per_page=100`,
        apiHeaders
      );
      const apiRepos = JSON.parse(apiRaw);
      if (Array.isArray(apiRepos)) {
        apiRepoMap = new Map(apiRepos.map((repo) => [repo.name.toLowerCase(), repo]));
      }
    } catch (apiErr) {
      console.warn(`[syncPinnedRepos] GitHub REST enrichment skipped (${apiErr.message}); using profile metadata.`);
    }

    const enriched = pinnedItems.map((item, index) => {
      const apiRepo = apiRepoMap.get(item.name.toLowerCase());
      return {
        name: apiRepo?.name || item.name,
        url: apiRepo?.html_url || item.url,
        description: apiRepo?.description || item.description || null,
        language: apiRepo?.language || item.language || null,
        topics: Array.isArray(apiRepo?.topics) ? apiRepo.topics : [],
        homepage: apiRepo?.homepage || null,
        stars: typeof apiRepo?.stargazers_count === 'number' ? apiRepo.stargazers_count : 0,
        pushedAt: apiRepo?.pushed_at || apiRepo?.updated_at || null,
        pinOrder: index,
      };
    });

    const payload = {
      username: GITHUB_USERNAME,
      syncedAt: new Date().toISOString(),
      repos: enriched,
    };

    fs.mkdirSync(path.dirname(OUTPUT_FILE), { recursive: true });
    fs.writeFileSync(OUTPUT_FILE, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
    console.log(
      `[syncPinnedRepos] Synced ${enriched.length} pinned repos for ${GITHUB_USERNAME}: ${enriched
        .map((r) => r.name)
        .join(', ')}`
    );
  } catch (err) {
    console.warn(`[syncPinnedRepos] Could not refresh pinned repos (${err.message}); keeping existing pinnedRepos.json.`);
  }
}

main();
