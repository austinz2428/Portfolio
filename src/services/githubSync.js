import pinnedReposSnapshot from '../data/pinnedRepos.json';

/**
 * Service to display only GitHub pinned repositories, merging build-time pinned
 * snapshots with curated descriptions and live GitHub REST API metadata.
 */

const CACHE_KEY_PREFIX = 'gh_pinned_repos_v2_';
const CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes cache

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
  const topicsSource = Array.isArray(liveRepo?.topics) && liveRepo.topics.length > 0
    ? liveRepo.topics
    : (pinnedRepo.topics || []);

  const updatedAt = liveRepo?.pushed_at || liveRepo?.updated_at || pinnedRepo.pushedAt || null;
  const liveUrl = curated?.liveUrl || liveRepo?.homepage || pinnedRepo.homepage || null;
  const url = liveRepo?.html_url || pinnedRepo.url || curated?.url;
  const stars = typeof liveRepo?.stargazers_count === 'number'
    ? liveRepo.stargazers_count
    : (pinnedRepo.stars || 0);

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
 * Refreshes metadata (live timestamps, descriptions, homepage URLs) for pinned repositories.
 */
export async function fetchSyncedProjects(
  username,
  fallbackProjects = [],
  curatedOverrides = []
) {
  const initial = getInitialProjects(fallbackProjects, curatedOverrides);
  if (!username) return initial;

  const pinnedRepos = Array.isArray(pinnedReposSnapshot?.repos) ? pinnedReposSnapshot.repos : [];
  if (pinnedRepos.length === 0) {
    return initial;
  }

  const cacheKey = `${CACHE_KEY_PREFIX}${username.toLowerCase()}`;

  try {
    const cached = sessionStorage.getItem(cacheKey);
    if (cached) {
      const { timestamp, data } = JSON.parse(cached);
      if (Date.now() - timestamp < CACHE_TTL_MS && Array.isArray(data) && data.length > 0) {
        return data;
      }
    }
  } catch (err) {
    // Ignore storage parse issues and proceed to fetch
  }

  try {
    const response = await fetch(
      `https://api.github.com/users/${username}/repos?sort=updated&per_page=100`,
      {
        headers: {
          Accept: 'application/vnd.github.v3+json',
        },
      }
    );

    if (!response.ok) {
      return initial;
    }

    const repos = await response.json();
    if (!Array.isArray(repos)) {
      return initial;
    }

    const liveRepoMap = new Map(repos.map((repo) => [repo.name.toLowerCase(), repo]));
    const curatedMap = buildCuratedMap(fallbackProjects, curatedOverrides);

    // Filter strictly to the pinned repositories list
    const mergedPinned = pinnedRepos
      .filter((pinned) => {
        const live = liveRepoMap.get(pinned.name.toLowerCase());
        return !live || !live.fork;
      })
      .map((pinned) => {
        const key = pinned.name.toLowerCase();
        return formatRepoEntry(pinned, curatedMap.get(key), liveRepoMap.get(key));
      });

    const finalProjects = sortPinnedProjects(mergedPinned);

    try {
      sessionStorage.setItem(
        cacheKey,
        JSON.stringify({
          timestamp: Date.now(),
          data: finalProjects,
        })
      );
    } catch (err) {
      // Ignore quota exceeded errors
    }

    return finalProjects;
  } catch (error) {
    console.warn('Failed to refresh pinned repo metadata from GitHub API:', error);
    return initial;
  }
}
