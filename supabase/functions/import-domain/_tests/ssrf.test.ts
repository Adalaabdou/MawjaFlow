import assert from 'node:assert/strict';
import { test } from 'node:test';

import { isBlockedIp, parseIpv4, parseIpv6 } from '../_shared/ip.ts';
import {
  defaultResolver,
  normalizeDomain,
  resolveAndCheckUrl,
  type HostResolver,
} from '../_shared/ssrf.ts';

const PUBLIC_IP = '93.184.216.34';

/** A resolver that never touches the network. */
const resolver: HostResolver = async (hostname) => {
  if (parseIpv4(hostname) || parseIpv6(hostname)) {
    return [hostname];
  }

  if (hostname === 'internal.example') {
    return ['10.0.0.5'];
  }

  if (hostname === 'mixed.example') {
    return [PUBLIC_IP, '192.168.1.10'];
  }

  // A real resolver sends localhost to the loopback address.
  if (hostname === 'localhost' || hostname === 'localhost.localdomain') {
    return ['127.0.0.1'];
  }

  return [PUBLIC_IP];
};

test('the loopback, the private ranges and the metadata address are blocked', () => {
  const blocked = [
    '127.0.0.1',
    '127.255.255.254',
    '10.0.0.1',
    '10.255.255.255',
    '172.16.0.1',
    '172.31.255.255',
    '192.168.0.1',
    '169.254.1.1',
    '169.254.169.254',
    '0.0.0.0',
    '100.64.0.1',
    '255.255.255.255',
    '::1',
    'fc00::1',
    'fd12:3456::1',
    'fe80::1',
    '::ffff:127.0.0.1',
    '::ffff:10.0.0.1',
  ];

  for (const address of blocked) {
    assert.equal(isBlockedIp(address), true, `${address} must be blocked`);
  }
});

test('the public addresses are not blocked', () => {
  const allowed = [
    '93.184.216.34',
    '8.8.8.8',
    '172.32.0.1',
    '172.15.255.255',
    '192.169.0.1',
    '2001:4860:4860::8888',
  ];

  for (const address of allowed) {
    assert.equal(isBlockedIp(address), false, `${address} must be allowed`);
  }
});

test('the IPv6 addresses are parsed', () => {
  assert.deepEqual(
    Array.from(parseIpv6('::1') ?? []),
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1],
  );
  assert.deepEqual(
    Array.from(parseIpv6('fe80::1') ?? []),
    [0xfe, 0x80, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1],
  );
  assert.deepEqual(Array.from(parseIpv6('::ffff:192.168.0.1') ?? []).slice(12), [192, 168, 0, 1]);
  assert.equal(parseIpv6('not-an-address'), null);
});

test('a public host name is accepted', async () => {
  const result = await resolveAndCheckUrl('https://shop.example.com/products.json', resolver);

  assert.equal(result.ok, true);
  assert.equal(result.value?.url.hostname, 'shop.example.com');
  assert.deepEqual(result.value?.addresses, [PUBLIC_IP]);
});

test('only http and https are accepted', async () => {
  const result = await resolveAndCheckUrl('ftp://shop.example.com/', resolver);

  assert.equal(result.ok, false);
  assert.equal(result.reason, 'unsupported_scheme');
});

test('only the ports 80 and 443 are accepted', async () => {
  const refused = await resolveAndCheckUrl('http://shop.example.com:8080/', resolver);
  const allowed = await resolveAndCheckUrl('http://shop.example.com:80/', resolver);

  assert.equal(refused.ok, false);
  assert.equal(refused.reason, 'unsupported_port');
  assert.equal(allowed.ok, true);
});

test('the credentials of a URL are refused', async () => {
  const result = await resolveAndCheckUrl('https://user:secret@shop.example.com/', resolver);

  assert.equal(result.ok, false);
  assert.equal(result.reason, 'credentials_in_url');
});

test('a host that resolves to a private address is refused', async () => {
  const result = await resolveAndCheckUrl('https://internal.example/', resolver);

  assert.equal(result.ok, false);
  assert.equal(result.reason, 'blocked_host');
});

test('a host that resolves to a public and to a private address is refused', async () => {
  const result = await resolveAndCheckUrl('https://mixed.example/', resolver);

  assert.equal(result.ok, false);
  assert.equal(result.reason, 'blocked_host');
});

test('the internal addresses are refused without a resolver', async () => {
  const refused = [
    'http://127.0.0.1/',
    'http://localhost/',
    'http://10.1.2.3/',
    'http://192.168.1.1/',
    'http://169.254.169.254/latest/meta-data/',
    'http://[::1]/',
    'http://[fd00::1]/',
  ];

  for (const url of refused) {
    const result = await resolveAndCheckUrl(url, resolver);

    assert.equal(result.ok, false, `${url} must be refused`);
    assert.equal(result.reason, 'blocked_host', `${url} must be refused as a blocked host`);
  }
});

test('a port that is not allowed is refused before the host is resolved', async () => {
  const result = await resolveAndCheckUrl('http://localhost:3000/', resolver);

  assert.equal(result.ok, false);
  assert.equal(result.reason, 'unsupported_port');
});

test('a host name that does not resolve is refused', async () => {
  const failing: HostResolver = async () => {
    throw new Error('dns failure');
  };

  const result = await resolveAndCheckUrl('https://nowhere.example/', failing);

  assert.equal(result.ok, false);
  assert.equal(result.reason, 'dns_failure');
});

test('the default resolver returns an address literal without a DNS query', async () => {
  assert.deepEqual(await defaultResolver('127.0.0.1'), ['127.0.0.1']);
  assert.deepEqual(await defaultResolver('::1'), ['::1']);
});

test('the domain of the user is normalized', () => {
  assert.equal(normalizeDomain('Shop.Example.com'), 'shop.example.com');
  assert.equal(normalizeDomain('https://shop.example.com/products?a=1'), 'shop.example.com');
  assert.equal(normalizeDomain('http://shop.example.com/'), 'shop.example.com');
  assert.equal(normalizeDomain('shop.example.com.'), 'shop.example.com');
  assert.equal(normalizeDomain('not a domain'), null);
  assert.equal(normalizeDomain('ftp://shop.example.com'), null);
  assert.equal(normalizeDomain(''), null);
});
