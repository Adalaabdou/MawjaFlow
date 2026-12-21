/**
 * SSRF guard.
 *
 * Every URL that the import function fetches goes through `resolveAndCheckUrl`:
 *
 *   * only http and https, only the ports 80 and 443
 *   * no credentials in the URL
 *   * the host name is resolved and every returned address is checked
 *   * a single private, loopback, link-local or metadata address rejects the
 *     whole request
 *
 * The redirect chain is checked again on every hop (see `_shared/http.ts`), so a
 * public site cannot bounce the function to an internal address.
 */
import { isBlockedIp, parseIp } from './ip.ts';

/** Why a URL was refused. The app translates these codes. */
export type UrlRejection =
  | 'invalid_url'
  | 'unsupported_scheme'
  | 'unsupported_port'
  | 'credentials_in_url'
  | 'blocked_host'
  | 'dns_failure'
  | 'no_address';

export interface AllowedUrl {
  url: URL;
  /** The addresses the host name resolved to. */
  addresses: string[];
}

/** Resolves a host name to its addresses. Injected in the tests. */
export type HostResolver = (hostname: string) => Promise<string[]>;

interface DenoGlobal {
  env?: { get(key: string): string | undefined };
  resolveDns?: (hostname: string, record: 'A' | 'AAAA') => Promise<string[]>;
}

function denoGlobal(): DenoGlobal | undefined {
  return (globalThis as unknown as { Deno?: DenoGlobal }).Deno;
}

/**
 * Resolves a host name with the runtime DNS.
 *
 * An address literal is returned as is: no DNS query is needed for it, and the
 * decimal or hexadecimal forms of an IPv4 address are handled by the parser of
 * the runtime.
 */
export const defaultResolver: HostResolver = async (hostname) => {
  if (parseIp(hostname)) {
    return [hostname];
  }

  const deno = denoGlobal();

  if (deno?.resolveDns) {
    const addresses: string[] = [];

    for (const record of ['A', 'AAAA'] as const) {
      try {
        addresses.push(...(await deno.resolveDns(hostname, record)));
      } catch {
        // This family does not exist for this host, the other one may.
      }
    }

    return addresses;
  }

  const dns = await import('node:dns/promises');
  const results = await dns.lookup(hostname, { all: true });

  return results.map((entry) => entry.address);
};

export interface UrlCheck {
  ok: boolean;
  value?: AllowedUrl;
  reason?: UrlRejection;
  message?: string;
}

/**
 * Checks a URL and resolves its host name.
 *
 * The resolver is a parameter so the tests never touch the network.
 */
export async function resolveAndCheckUrl(
  rawUrl: string,
  resolver: HostResolver = defaultResolver,
): Promise<UrlCheck> {
  let url: URL;

  try {
    url = new URL(rawUrl);
  } catch {
    return { ok: false, reason: 'invalid_url', message: `"${rawUrl}" is not a valid URL` };
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return {
      ok: false,
      reason: 'unsupported_scheme',
      message: `Only http and https are allowed, got "${url.protocol}"`,
    };
  }

  if (url.username || url.password) {
    return {
      ok: false,
      reason: 'credentials_in_url',
      message: 'The URL must not contain credentials',
    };
  }

  // An empty port means the default port of the scheme.
  if (url.port !== '' && url.port !== '80' && url.port !== '443') {
    return {
      ok: false,
      reason: 'unsupported_port',
      message: `Only the ports 80 and 443 are allowed, got "${url.port}"`,
    };
  }

  const hostname = url.hostname.replace(/^\[|\]$/g, '');

  if (hostname === '') {
    return { ok: false, reason: 'invalid_url', message: 'The URL has no host name' };
  }

  let addresses: string[];

  try {
    addresses = await resolver(hostname);
  } catch {
    return {
      ok: false,
      reason: 'dns_failure',
      message: `The host name "${hostname}" could not be resolved`,
    };
  }

  if (addresses.length === 0) {
    return {
      ok: false,
      reason: 'no_address',
      message: `The host name "${hostname}" has no address`,
    };
  }

  const blocked = addresses.find((address) => isBlockedIp(address));

  if (blocked) {
    return {
      ok: false,
      reason: 'blocked_host',
      message: `The host "${hostname}" resolves to the blocked address ${blocked}`,
    };
  }

  return { ok: true, value: { url, addresses } };
}

/**
 * Normalizes a domain typed by the user: "https://Shop.Example.com/path" becomes
 * "shop.example.com". The path of a typed URL is ignored on purpose, only the
 * site is imported.
 */
export function normalizeDomain(input: string): string | null {
  const trimmed = input.trim().toLowerCase();

  if (trimmed === '') {
    return null;
  }

  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//.test(trimmed) ? trimmed : `https://${trimmed}`;

  let url: URL;

  try {
    url = new URL(withScheme);
  } catch {
    return null;
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return null;
  }

  const hostname = url.hostname.replace(/^\[|\]$/g, '').replace(/\.$/, '');

  if (hostname === '' || !/^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$/.test(hostname)) {
    return null;
  }

  return hostname;
}

/** The origin of a domain, used as the base of every fetched URL. */
export function originOf(domain: string, protocol: 'http' | 'https' = 'https'): string {
  return `${protocol}://${domain}`;
}
