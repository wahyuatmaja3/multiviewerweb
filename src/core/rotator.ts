import type { ProxyNode, ProxyProtocol, RotationStrategy } from './types';

/**
 * Selects the next ID from a pool according to the rotation strategy.
 * Avoids repeating `currentId` when the pool contains more than one item.
 */
export function pickNextItemId(
  currentId: string | null,
  poolIds: string[],
  strategy: RotationStrategy,
  rng: () => number = Math.random
): string | null {
  if (poolIds.length === 0) return currentId;
  if (strategy === 'manual') return currentId ?? poolIds[0];
  if (poolIds.length === 1) return poolIds[0];

  if (strategy === 'random') {
    const candidates = currentId ? poolIds.filter((id) => id !== currentId) : poolIds;
    const idx = Math.floor(rng() * candidates.length);
    return candidates[Math.min(idx, candidates.length - 1)];
  }

  // Sequential round-robin
  const currentIdx = currentId ? poolIds.indexOf(currentId) : -1;
  const nextIdx = (currentIdx + 1) % poolIds.length;
  return poolIds[nextIdx];
}

/**
 * Computes the next reload delay in milliseconds with optional random jitter.
 * Enforces a minimum floor of 2000ms to avoid runaway tight reload loops.
 */
export function computeNextReloadMs(
  intervalSec: number,
  jitterSec: number,
  rng: () => number = Math.random
): number {
  const baseMs = Math.max(2, intervalSec) * 1000;
  const clampedJitter = Math.max(0, jitterSec) * 1000;
  if (clampedJitter === 0) return baseMs;
  const offset = (rng() * 2 - 1) * clampedJitter;
  return Math.max(2000, Math.round(baseMs + offset));
}

export interface FormattedProxyConfig {
  proxyRules: string;
  username?: string;
  password?: string;
}

/**
 * Converts a ProxyNode into an Electron `session.setProxy({ proxyRules })` string.
 */
export function formatElectronProxy(proxy: ProxyNode | null | undefined): FormattedProxyConfig {
  if (!proxy || proxy.protocol === 'direct' || !proxy.host) {
    return { proxyRules: 'direct://' };
  }
  const hostPort = `${proxy.host}:${proxy.port}`;
  let proxyRules: string;
  switch (proxy.protocol) {
    case 'socks5':
      proxyRules = `socks5://${hostPort}`;
      break;
    case 'socks4':
      proxyRules = `socks4://${hostPort}`;
      break;
    case 'https':
      proxyRules = `https=${hostPort};http=${hostPort}`;
      break;
    case 'http':
    default:
      proxyRules = `http=${hostPort};https=${hostPort}`;
      break;
  }

  return {
    proxyRules,
    username: proxy.username || undefined,
    password: proxy.password || undefined,
  };
}

/**
 * Parses multiline proxy lists into ProxyNode items.
 * Supports:
 * - `socks5://user:pass@1.2.3.4:1080`
 * - `http://1.2.3.4:8080 # Label`
 * - `1.2.3.4:8080`
 * - `1.2.3.4:1080:user:pass`
 */
export function parseBulkProxies(rawText: string, defaultProtocol: ProxyProtocol = 'socks5'): ProxyNode[] {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'));

  const results: ProxyNode[] = [];

  for (let i = 0; i < lines.length; i += 1) {
    const rawLine = lines[i];
    const [linePart, commentPart] = rawLine.split('#').map((s) => s.trim());
    if (!linePart) continue;

    // Format: scheme://[user:pass@]host:port
    if (linePart.includes('://')) {
      try {
        const u = new URL(linePart);
        const scheme = u.protocol.replace(':', '').toLowerCase();
        const protocol: ProxyProtocol =
          scheme === 'socks5' || scheme === 'socks4' || scheme === 'http' || scheme === 'https'
            ? scheme
            : defaultProtocol;
        const defaultPortForScheme =
          protocol === 'https' ? 443 : protocol === 'http' ? 80 : 1080;
        const port = u.port ? Number(u.port) : defaultPortForScheme;
        if (!u.hostname || !Number.isFinite(port) || port <= 0) continue;
        results.push({
          id: `proxy-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 7)}`,
          label: commentPart || `${protocol.toUpperCase()} ${u.hostname}:${port}`,
          protocol,
          host: u.hostname,
          port,
          username: u.username ? decodeURIComponent(u.username) : undefined,
          password: u.password ? decodeURIComponent(u.password) : undefined,
        });
      } catch {
        continue;
      }
      continue;
    }

    // Format: host:port or host:port:user:pass
    const parts = linePart.split(':');
    if (parts.length === 2 || parts.length === 4) {
      const host = parts[0].trim();
      const port = Number(parts[1].trim());
      if (!host || !Number.isFinite(port) || port <= 0) continue;
      results.push({
        id: `proxy-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 7)}`,
        label: commentPart || `${defaultProtocol.toUpperCase()} ${host}:${port}`,
        protocol: defaultProtocol,
        host,
        port,
        username: parts[2]?.trim() || undefined,
        password: parts[3]?.trim() || undefined,
      });
    }
  }

  return results;
}
