import pinnedReposSnapshot from '../data/pinnedRepos.json';

/**
 * Service to display only GitHub pinned repositories.
 * Renders immediately from the build-time pinned snapshot, then fetches live
 * pinned repository status on load so pinning/unpinning reflects without a rebuild.
 */

const REST_CACHE_KEY_PREFIX = 'gh_rest_repos_v3_';
const REST_CACHE_TTL_MS = 2 * 60 * 1000; // 2 minutes for REST metadata enrichment
const REQUEST_TIMEOUT_MS = 5000;

function buildCuratedMap(fallbackProjects = [], curatedOverrides = []) {
  const map = new Map();
  [...curatedOverrides, ...fallbackProjects].forEach((item) => {
    map.set(item.name.toLowerCase(), item);
  });
  return map;
}

function formatRepoEntry(pinnedRepo, curated, liveRepo) {
  const repoKey = pinnedRepo.name.toLowerCase();
  const descriptionSource = liveRepo?.description || pinnedRepo.description;
  const languageSource = liveRepo?.language || pinnedRepo.language;
  const topicsSource =
    Array.isArray(liveRepo?.topics) && liveRepo.topics.length > 0
      ? liveRepo.topics
      : pinnedRepo.topics || [];

  const updatedAt = liveRepo?.pushed_at || liveRepo?.updated_at || pinnedRepo.pushedAt || null;
  const liveUrl = curated?.liveUrl || liveRepo?.homepage || pinnedRepo.homepage || null;
  const url = liveRepo?.html_url || pinnedRepo.url || curated?.url;
  const stars =
    typeof liveRepo?.stargazers_count === 'number'
      ? liveRepo.stargazers_count
      : pinnedRepo.stars || 0;

  if (curated) {
    return {
      ...curated,
      url,
      liveUrl,
      stars,
      updatedAt,
      pinOrder: pinnedRepo.pinOrder ?? 999,
    };
  }

  const techList = [languageSource, ...topicsSource].filter(Boolean);
  const techString = techList.length > 0 ? techList.slice(0, 3).join(' · ') : 'Software';

  return {
    id: repoKey,
    name: liveRepo?.name || pinnedRepo.name,
    url,
    liveUrl,
    description: descriptionSource || 'Open source repository.',
    tech: techString,
    stars,
    updatedAt,
    pinOrder: pinnedRepo.pinOrder ?? 999,
  };
}

function sortPinnedProjects(list) {
  const nonPortfolio = list
    .filter((p) => p.name.toLowerCase() !== 'portfolio')
    .sort((a, b) => {
      const timeA = a.updatedAt ? Date.parse(a.updatedAt) : 0;
      const timeB = b.updatedAt ? Date.parse(b.updatedAt) : 0;
      if (timeB !== timeA) return timeB - timeA;
      return (a.pinOrder ?? 999) - (b.pinOrder ?? 999);
    });

  const portfolio = list.filter((p) => p.name.toLowerCase() === 'portfolio');
  return [...nonPortfolio, ...portfolio];
}

async function fetchJsonWithTimeout(url, options = {}, includeMeta = false) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal,
    });
    if (!response.ok) return null;
    const data = await response.json();
    if (!includeMeta) return data;
    const lastModifiedHeader = response.headers.get('last-modified');
    const lastModifiedMs = lastModifiedHeader ? Date.parse(lastModifiedHeader) : NaN;
    return { data, lastModifiedMs };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchLivePinnedRepos(username, minTimestampMs = 0) {
  const result = await fetchJsonWithTimeout(
    `https://pinned.berrysauce.dev/get/${encodeURIComponent(username)}`,
    { cache: 'no-store' },
    true
  );

  if (!result || !Array.isArray(result.data) || result.data.length === 0) {
    return null;
  }

  // Do not let a stale edge-cached response overwrite a newer build-time snapshot
  if (
    minTimestampMs > 0 &&
    Number.isFinite(result.lastModifiedMs) &&
    result.lastModifiedMs < minTimestampMs
  ) {
    return null;
  }

  const normalized = result.data
    .filter((item) => item && typeof item.name === 'string' && item.name.trim().length > 0)
    .map((item, index) => ({
      name: item.name.trim(),
      url: `https://github.com/${username}/${item.name.trim()}`,
      description: item.description ? item.description.trim() : null,
      language: item.language ? item.language.trim() : null,
      stars: typeof item.stars === 'number' ? item.stars : 0,
      pinOrder: index,
    }));

  return normalized.length > 0 ? normalized : null;
}

async function fetchRestRepoMap(username, { expectedRepoKeys = [], forceFresh = false } = {}) {
  const cacheKey = `${REST_CACHE_KEY_PREFIX}${username.toLowerCase()}`;

  if (!forceFresh) {
    try {
      const cached = sessionStorage.getItem(cacheKey);
      if (cached) {
        const { timestamp, repos } = JSON.parse(cached);
        if (Date.now() - timestamp < REST_CACHE_TTL_MS && Array.isArray(repos)) {
          const cachedMap = new Map(repos.map((repo) => [repo.name.toLowerCase(), repo]));
          const hasAllExpected = expectedRepoKeys.every((key) => cachedMap.has(key));
          if (hasAllExpected) {
            return { map: cachedMap, fromCache: true };
          }
        }
      }
    } catch {
      // Ignore storage parse issues and fetch fresh
    }
  }

  const repos = await fetchJsonWithTimeout(
    `https://api.github.com/users/${encodeURIComponent(username)}/repos?sort=updated&per_page=100`,
    {
      headers: {
        Accept: 'application/vnd.github.v3+json',
      },
    }
  );

  if (!Array.isArray(repos)) {
    return { map: new Map(), fromCache: false };
  }

  try {
    sessionStorage.setItem(
      cacheKey,
      JSON.stringify({
        timestamp: Date.now(),
        repos,
      })
    );
  } catch {
    // Ignore storage quota issues
  }

  return {
    map: new Map(repos.map((repo) => [repo.name.toLowerCase(), repo])),
    fromCache: false,
  };
}

/**
 * Returns the initial list of pinned projects immediately from the build-time snapshot.
 */
export function getInitialProjects(fallbackProjects = [], curatedOverrides = []) {
  const pinnedRepos = Array.isArray(pinnedReposSnapshot?.repos) ? pinnedReposSnapshot.repos : [];
  if (pinnedRepos.length === 0) {
    return fallbackProjects;
  }

  const curatedMap = buildCuratedMap(fallbackProjects, curatedOverrides);
  const formatted = pinnedRepos.map((repo) =>
    formatRepoEntry(repo, curatedMap.get(repo.name.toLowerCase()), null)
  );
  return sortPinnedProjects(formatted);
}

/**
 * Fetches current live pinned repositories and enriches them with GitHub REST API metadata.
 */
export async function fetchSyncedProjects(
  username,
  fallbackProjects = [],
  curatedOverrides = []
) {
  const initial = getInitialProjects(fallbackProjects, curatedOverrides);
  if (!username) return initial;

  const snapshotRepos = Array.isArray(pinnedReposSnapshot?.repos)
    ? pinnedReposSnapshot.repos
    : [];
  const snapshotMap = new Map(snapshotRepos.map((repo) => [repo.name.toLowerCase(), repo]));

  const snapshotSyncedMs = Date.parse(pinnedReposSnapshot?.syncedAt || '') || 0;

  const [livePinnedRepos, initialRest] = await Promise.all([
    fetchLivePinnedRepos(username, snapshotSyncedMs),
    fetchRestRepoMap(username, {
      expectedRepoKeys: snapshotRepos.map((repo) => repo.name.toLowerCase()),
    }),
  ]);

  const activePinnedList = livePinnedRepos || snapshotRepos;
  if (activePinnedList.length === 0) {
    return initial;
  }

  let restRepoMap = initialRest.map;
  if (initialRest.fromCache && livePinnedRepos) {
    const missingFromCache = livePinnedRepos.some(
      (repo) => !restRepoMap.has(repo.name.toLowerCase())
    );
    if (missingFromCache) {
      const refreshedRest = await fetchRestRepoMap(username, { forceFresh: true });
      if (refreshedRest.map.size > 0) {
        restRepoMap = refreshedRest.map;
      }
    }
  }

  const curatedMap = buildCuratedMap(fallbackProjects, curatedOverrides);

  const mergedPinned = activePinnedList
    .filter((pinned) => {
      const liveRest = restRepoMap.get(pinned.name.toLowerCase());
      return !liveRest || !liveRest.fork;
    })
    .map((pinned) => {
      const key = pinned.name.toLowerCase();
      const snap = snapshotMap.get(key);
      const basePinned = snap
        ? {
            ...snap,
            ...pinned,
            description: pinned.description || snap.description || null,
            language: pinned.language || snap.language || null,
          }
        : pinned;

      return formatRepoEntry(basePinned, curatedMap.get(key), restRepoMap.get(key));
    });

  return sortPinnedProjects(mergedPinned);
}
