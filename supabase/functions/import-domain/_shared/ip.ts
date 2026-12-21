/**
 * IP address parsing and the block list used by the SSRF guard.
 *
 * The guard never trusts the host name: every address the resolver returns is
 * checked here, and a single blocked address rejects the whole request.
 */

/** IPv4 ranges that must never be reached from the import function. */
const BLOCKED_IPV4: readonly (readonly [string, number])[] = [
  ['0.0.0.0', 8], // "this network"
  ['10.0.0.0', 8], // private
  ['100.64.0.0', 10], // carrier grade NAT
  ['127.0.0.0', 8], // loopback
  ['169.254.0.0', 16], // link-local, includes 169.254.169.254 (cloud metadata)
  ['172.16.0.0', 12], // private
  ['192.0.0.0', 24], // IETF protocol assignments
  ['192.0.2.0', 24], // documentation
  ['192.168.0.0', 16], // private
  ['198.18.0.0', 15], // benchmarking
  ['198.51.100.0', 24], // documentation
  ['203.0.113.0', 24], // documentation
  ['224.0.0.0', 4], // multicast
  ['240.0.0.0', 4], // reserved, includes the broadcast address
];

/** IPv6 ranges that must never be reached from the import function. */
const BLOCKED_IPV6: readonly (readonly [string, number])[] = [
  ['::', 128], // unspecified
  ['::1', 128], // loopback
  ['64:ff9b::', 96], // NAT64, embeds an IPv4 address
  ['100::', 64], // discard only
  ['2001:db8::', 32], // documentation
  ['fc00::', 7], // unique local
  ['fe80::', 10], // link-local
  ['ff00::', 8], // multicast
];

/** Parses a dotted quad into four octets, or null when it is not an IPv4 address. */
export function parseIpv4(address: string): number[] | null {
  const parts = address.trim().split('.');

  if (parts.length !== 4) {
    return null;
  }

  const octets: number[] = [];

  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) {
      return null;
    }

    const value = Number(part);

    if (value > 255) {
      return null;
    }

    octets.push(value);
  }

  return octets;
}

/**
 * Parses an IPv6 address into its sixteen bytes.
 *
 * Handles the compressed form (`::`), a trailing IPv4 part (`::ffff:127.0.0.1`)
 * and the zone index (`fe80::1%eth0`).
 */
export function parseIpv6(address: string): Uint8Array | null {
  let value = address.trim();

  const zoneIndex = value.indexOf('%');
  if (zoneIndex !== -1) {
    value = value.slice(0, zoneIndex);
  }

  if (!value.includes(':')) {
    return null;
  }

  // A trailing IPv4 part becomes two hexadecimal groups.
  const lastColon = value.lastIndexOf(':');
  const tail = value.slice(lastColon + 1);

  if (tail.includes('.')) {
    const octets = parseIpv4(tail);
    if (!octets) {
      return null;
    }

    const high = ((octets[0] << 8) | octets[1]).toString(16);
    const low = ((octets[2] << 8) | octets[3]).toString(16);
    value = `${value.slice(0, lastColon + 1)}${high}:${low}`;
  }

  const halves = value.split('::');

  if (halves.length > 2) {
    return null;
  }

  const toGroups = (part: string): number[] | null => {
    if (part === '') {
      return [];
    }

    const groups: number[] = [];

    for (const chunk of part.split(':')) {
      if (chunk === '' || chunk.length > 4 || !/^[0-9a-f]+$/i.test(chunk)) {
        return null;
      }

      groups.push(Number.parseInt(chunk, 16));
    }

    return groups;
  };

  const head = toGroups(halves[0]);
  const tailGroups = halves.length === 2 ? toGroups(halves[1]) : [];

  if (!head || !tailGroups) {
    return null;
  }

  const groups =
    halves.length === 1
      ? head
      : [...head, ...new Array<number>(8 - head.length - tailGroups.length).fill(0), ...tailGroups];

  if (groups.length !== 8) {
    return null;
  }

  const bytes = new Uint8Array(16);

  for (let index = 0; index < 8; index += 1) {
    bytes[index * 2] = (groups[index] >> 8) & 0xff;
    bytes[index * 2 + 1] = groups[index] & 0xff;
  }

  return bytes;
}

/** Parses an address of any family. */
export function parseIp(address: string): { version: 4 | 6; bytes: number[] } | null {
  const trimmed = address.trim();

  const ipv4 = parseIpv4(trimmed);
  if (ipv4) {
    return { version: 4, bytes: ipv4 };
  }

  const ipv6 = parseIpv6(trimmed);
  if (ipv6) {
    return { version: 6, bytes: Array.from(ipv6) };
  }

  return null;
}

/** True when the address is inside a blocked IPv4 range. */
export function isBlockedIpv4(octets: number[]): boolean {
  const value = ((octets[0] << 24) >>> 0) + (octets[1] << 16) + (octets[2] << 8) + octets[3];

  return BLOCKED_IPV4.some(([network, prefix]) => {
    const networkOctets = parseIpv4(network);
    if (!networkOctets) {
      return false;
    }

    const mask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
    const base =
      ((networkOctets[0] << 24) >>> 0) +
      (networkOctets[1] << 16) +
      (networkOctets[2] << 8) +
      networkOctets[3];

    return (value & mask) >>> 0 === (base & mask) >>> 0;
  });
}

/** True when the address is inside a blocked IPv6 range. */
export function isBlockedIpv6(bytes: Uint8Array): boolean {
  const matches = (network: string, prefix: number): boolean => {
    const base = parseIpv6(network);
    if (!base) {
      return false;
    }

    const fullBytes = Math.floor(prefix / 8);
    const remainingBits = prefix % 8;

    for (let index = 0; index < fullBytes; index += 1) {
      if (bytes[index] !== base[index]) {
        return false;
      }
    }

    if (remainingBits === 0) {
      return true;
    }

    const mask = (0xff << (8 - remainingBits)) & 0xff;
    return (bytes[fullBytes] & mask) === (base[fullBytes] & mask);
  };

  if (BLOCKED_IPV6.some(([network, prefix]) => matches(network, prefix))) {
    return true;
  }

  // ::ffff:a.b.c.d (IPv4 mapped) and 64:ff9b::a.b.c.d (NAT64) carry an IPv4
  // address: the embedded address is checked with the IPv4 rules.
  const embedded = extractEmbeddedIpv4(bytes);
  if (embedded && isBlockedIpv4(embedded)) {
    return true;
  }

  return false;
}

/** Returns the IPv4 address embedded in a mapped or NAT64 IPv6 address. */
function extractEmbeddedIpv4(bytes: Uint8Array): number[] | null {
  const isMapped =
    bytes.slice(0, 10).every((byte) => byte === 0) && bytes[10] === 0xff && bytes[11] === 0xff;
  const isNat64 =
    bytes[0] === 0x00 &&
    bytes[1] === 0x64 &&
    bytes[2] === 0xff &&
    bytes[3] === 0x9b &&
    bytes.slice(4, 12).every((byte) => byte === 0);

  if (!isMapped && !isNat64) {
    return null;
  }

  return [bytes[12], bytes[13], bytes[14], bytes[15]];
}

/** True when the address must not be reached: private, loopback, link-local or metadata. */
export function isBlockedIp(address: string): boolean {
  const parsed = parseIp(address);

  if (!parsed) {
    // Not an IP address: the caller has to resolve it first.
    return false;
  }

  return parsed.version === 4
    ? isBlockedIpv4(parsed.bytes)
    : isBlockedIpv6(new Uint8Array(parsed.bytes));
}
