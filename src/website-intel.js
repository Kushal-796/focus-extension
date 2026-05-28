// Website Intelligence (Level 1)
// - Categorize domains into deepWork / learning / neutral / distracting
// - Provide base weights that feed into focus scoring

export const WEBSITE_CATEGORIES = /** @type {const} */ ({
  deepWork: 'deepWork',
  learning: 'learning',
  neutral: 'neutral',
  distracting: 'distracting'
});

export const CATEGORY_WEIGHTS = {
  [WEBSITE_CATEGORIES.deepWork]: 2,
  [WEBSITE_CATEGORIES.learning]: 1,
  [WEBSITE_CATEGORIES.neutral]: 0,
  [WEBSITE_CATEGORIES.distracting]: -2
};

/**
 * Rules are evaluated in order. First match wins.
 * - domain can be exact (e.g. "github.com") or suffix (".github.com" not needed)
 * - pathPattern is optional and matches URL.pathname+URL.search
 */
const RULES = [
  // Deep work / building
  { domains: ['github.com', 'gitlab.com', 'bitbucket.org'], category: WEBSITE_CATEGORIES.deepWork },
  { domains: ['leetcode.com', 'geeksforgeeks.org', 'gfg.org', 'codeforces.com', 'codechef.com', 'hackerrank.com'], category: WEBSITE_CATEGORIES.deepWork },
  { domains: ['notion.so', 'linear.app', 'jira.com'], category: WEBSITE_CATEGORIES.deepWork },

  // Learning / docs
  { domains: ['docs.google.com', 'developer.mozilla.org', 'stackoverflow.com', 'stackexchange.com'], category: WEBSITE_CATEGORIES.learning },
  { domains: ['chat.openai.com', 'chatgpt.com', 'claude.ai', 'gemini.google.com'], category: WEBSITE_CATEGORIES.learning },

  // Distracting
  { domains: ['instagram.com', 'facebook.com', 'x.com', 'twitter.com', 'tiktok.com'], category: WEBSITE_CATEGORIES.distracting },
  // YouTube shorts gets extra-negative vs normal YouTube (still distracting by default)
  { domains: ['youtube.com', 'www.youtube.com', 'm.youtube.com'], pathPattern: /^\/shorts(\/|$)/i, category: WEBSITE_CATEGORIES.distracting, weightOverride: -3 },
  { domains: ['youtube.com', 'www.youtube.com', 'm.youtube.com'], category: WEBSITE_CATEGORIES.distracting, weightOverride: -1 },

  // Neutral / comms
  { domains: ['mail.google.com', 'gmail.com', 'outlook.office.com'], category: WEBSITE_CATEGORIES.neutral },
  { domains: ['web.whatsapp.com', 'slack.com', 'discord.com'], category: WEBSITE_CATEGORIES.neutral, weightOverride: 0 },
  { domains: ['reddit.com'], category: WEBSITE_CATEGORIES.neutral, weightOverride: 0 }
];

function normalizeHostname(hostname) {
  return (hostname || '').toLowerCase().replace(/^www\./, '');
}

function domainMatches(ruleDomain, hostname) {
  const h = normalizeHostname(hostname);
  const d = normalizeHostname(ruleDomain);
  return h === d || h.endsWith(`.${d}`);
}

/**
 * @param {{ url?: string, domain?: string }} input
 * @returns {{ category: string, weight: number, matchedBy: string }}
 */
export function classifyWebsite(input) {
  const domain = normalizeHostname(input.domain || '');
  let path = '';
  if (input.url) {
    try {
      const u = new URL(input.url);
      path = `${u.pathname || ''}${u.search || ''}`;
    } catch {
      // ignore
    }
  }

  for (const rule of RULES) {
    if (!rule.domains?.some((d) => domainMatches(d, domain))) continue;
    if (rule.pathPattern && !rule.pathPattern.test(path)) continue;
    const category = rule.category;
    const weight = typeof rule.weightOverride === 'number' ? rule.weightOverride : CATEGORY_WEIGHTS[category] ?? 0;
    const matchedBy = rule.pathPattern ? `${rule.domains[0]} + path` : `${rule.domains[0]}`;
    return { category, weight, matchedBy };
  }

  return { category: WEBSITE_CATEGORIES.neutral, weight: 0, matchedBy: 'default' };
}

