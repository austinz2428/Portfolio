import { getReadmeExcerpt, getReadmeImage } from './readme.js';

/**
 * Loads a user's public repositories with a README excerpt and
 * picture for each.
 * Shared by the build script and the browser, so it must not import JSON or
 * use anything specific to either.
 *
 * `request(path, accept)` calls the GitHub API and resolves to { status, body }.
 * `previous` is the last known list; a README is only fetched again when its
 * repository is new or has been pushed to since, which saves API quota.
 */
export async function loadRepos(username, request, previous = []) {
  const { status, body } = await request(
    `/users/${username}/repos?sort=pushed&per_page=100`,
    'application/vnd.github+json'
  );
  if (status !== 200) throw new Error(`GitHub returned ${status} for the repository list`);

  const previousByName = new Map(previous.map((repo) => [repo.name, repo]));
  const visible = JSON.parse(body).filter(
    (repo) =>
      !repo.fork &&
      !repo.private &&
      repo.name.toLowerCase() !== username.toLowerCase() // profile README repo
  );

  return Promise.all(
    visible.map(async (repo) => {
      const known = previousByName.get(repo.name);
      const unchanged = known && known.pushedAt === repo.pushed_at;
      return {
        name: repo.name,
        url: repo.html_url,
        description: repo.description?.trim() || null,
        ...(unchanged
          ? { excerpt: known.excerpt, image: known.image }
          : await loadReadme(username, repo.name, request, known)),
        language: repo.language || null,
        topics: repo.topics || [],
        homepage: repo.homepage || null,
        pushedAt: repo.pushed_at,
      };
    })
  );
}

async function loadReadme(username, name, request, known) {
  try {
    const { status, body } = await request(
      `/repos/${username}/${name}/readme`,
      'application/vnd.github.raw+json'
    );
    if (status === 200) {
      const baseUrl = `https://raw.githubusercontent.com/${username}/${name}/HEAD/`;
      return { excerpt: getReadmeExcerpt(body), image: getReadmeImage(body, baseUrl) };
    }
    if (status === 404) return { excerpt: null, image: null };
  } catch {
    // Network trouble or rate limit: keep what we had.
  }
  return { excerpt: known?.excerpt ?? null, image: known?.image ?? null };
}
