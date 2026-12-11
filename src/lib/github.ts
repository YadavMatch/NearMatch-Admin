export type GitHubCommitItem = {
  sha: string;
  shortSha: string;
  message: string;
  author: string;
  date: string;
  url: string;
};

export type GitHubBranchItem = {
  name: string;
  sha: string;
};

export type ReleaseTimelinePayload = {
  repo: string;
  connected: boolean;
  commits: GitHubCommitItem[];
  branches: GitHubBranchItem[];
  error?: string;
};

export async function fetchGitHubHistory(): Promise<ReleaseTimelinePayload> {
  const repo = process.env.GITHUB_REPO?.trim() || 'YadavMatch/NearMatch.Rebuild';
  const token = process.env.GITHUB_TOKEN?.trim();

  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'NearMatch-Admin',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  try {
    const [commitsRes, branchesRes] = await Promise.all([
      fetch(`https://api.github.com/repos/${repo}/commits?per_page=20`, {
        headers,
        next: { revalidate: 30 },
      }),
      fetch(`https://api.github.com/repos/${repo}/branches?per_page=20`, {
        headers,
        next: { revalidate: 60 },
      }),
    ]);

    if (!commitsRes.ok) {
      return {
        repo,
        connected: false,
        commits: [],
        branches: [],
        error:
          commitsRes.status === 404 || commitsRes.status === 401
            ? 'Private repository — add GITHUB_TOKEN in .env.local to stream live commits.'
            : `GitHub API returned HTTP ${commitsRes.status}`,
      };
    }

    const rawCommits = (await commitsRes.json()) as Array<{
      sha: string;
      html_url: string;
      commit: {
        message: string;
        author: { name: string; date: string };
      };
    }>;

    const rawBranches = branchesRes.ok
      ? ((await branchesRes.json()) as Array<{ name: string; commit: { sha: string } }>)
      : [];

    return {
      repo,
      connected: true,
      commits: rawCommits.map((c) => ({
        sha: c.sha,
        shortSha: c.sha.slice(0, 7),
        message: c.commit.message.split('\n')[0] || '(no message)',
        author: c.commit.author?.name || 'Unknown',
        date: c.commit.author?.date || '',
        url: c.html_url,
      })),
      branches: rawBranches.map((b) => ({
        name: b.name,
        sha: b.commit.sha.slice(0, 7),
      })),
    };
  } catch (err) {
    return {
      repo,
      connected: false,
      commits: [],
      branches: [],
      error: err instanceof Error ? err.message : 'Unable to reach GitHub API',
    };
  }
}
