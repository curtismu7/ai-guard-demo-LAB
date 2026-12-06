// Runtime outbound guard for the Real presenter model. Loopback needs no permit. A single
// counted permit for api.anthropic.com is held only around a Real chat turn and released in finally.
// Mock chat never takes one. Installing the guard performs no lookup or connection.
import dns from 'node:dns';
import net from 'node:net';
import { isLoopbackHost } from './safety.js';

const permits = new Map();
let active = null;
const key = (host) => String(host).toLowerCase().replace(/^\[|\]$/g, '');
const allowed = (host) => isLoopbackHost(host) || (permits.get(key(host)) || 0) > 0;

export function permit(host) {
  const k = key(host);
  permits.set(k, (permits.get(k) || 0) + 1);
  let released = false;
  return () => {
    if (released) return;
    released = true;
    const n = (permits.get(k) || 1) - 1;
    if (n > 0) permits.set(k, n); else permits.delete(k);
  };
}

export const isAllowed = (host) => allowed(host);
export const isActive = () => active !== null;

export function installModelNetguard() {
  if (active) return active;
  const attempts = [];
  const real = { connect: net.Socket.prototype.connect, lookup: dns.lookup, plookup: dns.promises.lookup, fetch: globalThis.fetch };
  const blocked = (host) => { attempts.push(String(host).slice(0, 120)); return new Error(`network blocked: ${String(host).slice(0, 120)}`); };
  const hostOf = (raw) => {
    const args = Array.isArray(raw[0]) ? raw[0] : raw;
    const a = args[0];
    if (a && typeof a === 'object' && !Array.isArray(a)) return a.path ? 'unix-socket' : (a.host || 'localhost');
    if (typeof a === 'string' && Number.isNaN(Number(a))) return 'unix-socket';
    return typeof args[1] === 'string' ? args[1] : 'localhost';
  };
  net.Socket.prototype.connect = function guardedConnect(...args) {
    const host = hostOf(args);
    // Wildcard names can be bind addresses, never outbound peers. The socket guard still refuses connecting to them.
    if (!allowed(host)) { throw blocked(host); }
    return real.connect.apply(this, args);
  };
  dns.lookup = function guardedLookup(host, ...rest) {
    if (!allowed(host) && host !== '0.0.0.0' && host !== '::') {
      const err = blocked(host);
      const cb = rest.find((x) => typeof x === 'function');
      return cb?.(err);
    }
    return real.lookup.call(dns, host, ...rest);
  };
  dns.promises.lookup = async function guardedPromiseLookup(host, ...rest) {
    if (!allowed(host) && host !== '0.0.0.0' && host !== '::') throw blocked(host);
    return real.plookup.call(dns.promises, host, ...rest);
  };
  globalThis.fetch = async function guardedFetch(input, init) {
    const url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url);
    if (!allowed(url.hostname)) throw blocked(url.hostname);
    return real.fetch(input, init);
  };
  active = {
    attempts,
    restore() {
      net.Socket.prototype.connect = real.connect;
      dns.lookup = real.lookup;
      dns.promises.lookup = real.plookup;
      globalThis.fetch = real.fetch;
      active = null;
    },
  };
  return active;
}

export async function withModelPermit(host, fn) {
  const release = permit(host);
  try { return await fn(); } finally { release(); }
}
