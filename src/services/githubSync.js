import snapshot from '../data/repos.json';
import { portfolioData } from '../data/portfolioData';
import { loadRepos } from './repos';

/**
 * Projects render immediately from the build-time snapshot, then refresh from
 * GitHub so added and removed repositories show up without a rebuild.
 */

const CACHE_KEY = 'gh_repos_v5';
const CACHE_TTL_MS = 5 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 8000;

async function request(path, accept) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(`https://api.github.com${path}`, {
      headers: { Accept: accept },
      signal: controller.signal,
    });
    return { status: response.status, body: await response.text() };
  } finally {
    clearTimeout(timer);
  }
}

function readCache() {
  try {
    const { timestamp, repos } = JSON.parse(sessionStorage.getItem(CACHE_KEY));
    return Date.now() - timestamp < CACHE_TTL_MS ? repos : null;
  } catch {
    return null;
  }
}

function writeCache(repos) {
  try {
    sessionStorage.setItem(CACHE_KEY, JSON.stringify({ timestamp: Date.now(), repos }));
  } catch {
    // Storage unavailable: the next load simply fetches again.
  }
}

function toProjects(repos) {
  const { projectNotes, hiddenRepos } = portfolioData;
  const isPortfolio = (repo) => repo.name === 'Portfolio';

  return repos
    .filter((repo) => !hiddenRepos.includes(repo.name))
    .sort(
      (a, b) =>
        isPortfolio(a) - isPortfolio(b) || Date.parse(b.pushedAt) - Date.parse(a.pushedAt)
    )
    .map((repo) => {
      const notes = projectNotes[repo.name] || {};
      return {
        id: repo.name,
        name: repo.name,
        url: repo.url,
        liveUrl: notes.liveUrl || repo.homepage,
        description: repo.excerpt || notes.description || repo.description,
        image: repo.image,
        tech: notes.tech || [repo.language, ...repo.topics].filter(Boolean).slice(0, 3).join(' · '),
      };
    });
}

export function getInitialProjects() {
  return toProjects(readCache() || snapshot.repos);
}

export async function fetchProjects() {
  let repos = readCache();
  if (!repos) {
    repos = await loadRepos(portfolioData.personal.githubUsername, request, snapshot.repos);
    writeCache(repos);
  }
  return toProjects(repos);
}
