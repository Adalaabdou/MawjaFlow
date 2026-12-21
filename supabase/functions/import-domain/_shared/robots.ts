/**
 * robots.txt: the rules of a site are read before anything is fetched, and the
 * pages that are forbidden are never requested.
 */

export interface RobotsRules {
  allow: string[];
  disallow: string[];
  crawlDelayMs: number | null;
}

const EMPTY_RULES: RobotsRules = { allow: [], disallow: [], crawlDelayMs: null };

interface RobotsGroup {
  agents: string[];
  allow: string[];
  disallow: string[];
  crawlDelay: number | null;
}

/**
 * Parses a robots.txt file and returns the rules that apply to the user agent.
 *
 * The most specific group wins: a group named after the bot is used before the
 * group with the wildcard.
 */
export function parseRobots(text: string, userAgent: string): RobotsRules {
  const groups: RobotsGroup[] = [];

  let current: RobotsGroup | null = null;
  let expectingAgents = false;

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.replace(/#.*$/, '').trim();

    if (line === '') {
      continue;
    }

    const separator = line.indexOf(':');

    if (separator === -1) {
      continue;
    }

    const field = line.slice(0, separator).trim().toLowerCase();
    const value = line.slice(separator + 1).trim();

    if (field === 'user-agent') {
      // Consecutive user-agent lines belong to the same group.
      if (!current || !expectingAgents) {
        current = { agents: [], allow: [], disallow: [], crawlDelay: null };
        groups.push(current);
        expectingAgents = true;
      }

      current.agents.push(value.toLowerCase());
      continue;
    }

    if (!current) {
      continue;
    }

    expectingAgents = false;

    if (field === 'allow') {
      current.allow.push(value);
    } else if (field === 'disallow') {
      current.disallow.push(value);
    } else if (field === 'crawl-delay') {
      const seconds = Number(value);

      if (Number.isFinite(seconds) && seconds >= 0) {
        current.crawlDelay = seconds;
      }
    }
  }

  const token = userAgent.toLowerCase();

  const specific = groups.find((group) =>
    group.agents.some((agent) => agent !== '*' && agent !== '' && token.includes(agent)),
  );
  const wildcard = groups.find((group) => group.agents.includes('*'));
  const chosen = specific ?? wildcard;

  if (!chosen) {
    return EMPTY_RULES;
  }

  return {
    allow: chosen.allow,
    disallow: chosen.disallow,
    crawlDelayMs: chosen.crawlDelay === null ? null : chosen.crawlDelay * 1000,
  };
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Returns the length of the rule when it matches the path, null otherwise.
 *
 * A rule matches the beginning of the path. `*` matches any sequence and a
 * trailing `$` anchors the end.
 */
function matchRule(rule: string, path: string): number | null {
  // An empty rule means "no restriction".
  if (rule === '') {
    return null;
  }

  const anchored = rule.endsWith('$');
  const body = anchored ? rule.slice(0, -1) : rule;
  const pattern = `^${body.split('*').map(escapeRegExp).join('.*')}${anchored ? '$' : ''}`;

  return new RegExp(pattern).test(path) ? body.length : null;
}

/**
 * True when the path may be fetched.
 *
 * The longest matching rule wins, and `Allow` wins a tie against `Disallow`.
 */
export function isPathAllowed(rules: RobotsRules, path: string): boolean {
  let allowLength = -1;
  let disallowLength = -1;

  for (const rule of rules.allow) {
    const length = matchRule(rule, path);
    if (length !== null && length > allowLength) {
      allowLength = length;
    }
  }

  for (const rule of rules.disallow) {
    const length = matchRule(rule, path);
    if (length !== null && length > disallowLength) {
      disallowLength = length;
    }
  }

  if (disallowLength === -1) {
    return true;
  }

  return allowLength >= disallowLength;
}
