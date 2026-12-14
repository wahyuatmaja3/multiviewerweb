import { describe, expect, it } from 'vitest';
import { parseMultiviewInput } from '../src/core/urlParser';
import { decodeLayoutShareCode, encodeLayoutShareCode } from '../src/core/layoutEncoding';
import {
  computeNextReloadMs,
  formatElectronProxy,
  parseBulkProxies,
  pickNextItemId,
} from '../src/core/rotator';
import { createInitialAppState } from '../src/core/presets';
import {
  parseCampaignUrls,
  pickRandomItemsForTabs,
  selectNextBatchUrls,
} from '../src/core/campaign';

describe('urlParser', () => {
  it('parses shorthand prefixes yt:, tw:, and @tiktok', () => {
    const yt = parseMultiviewInput('yt:dQw4w9WgXcQ', true);
    expect(yt.kind).toBe('youtube');
    expect(yt.resolvedUrl).toBe('https://www.youtube.com/embed/dQw4w9WgXcQ?autoplay=1');

    const tw = parseMultiviewInput('tw:shroud');
    expect(tw.kind).toBe('twitch');
    expect(tw.resolvedUrl).toBe('https://www.twitch.tv/shroud');

    const tt = parseMultiviewInput('@jakarta_live');
    expect(tt.kind).toBe('tiktok');
    expect(tt.resolvedUrl).toBe('https://www.tiktok.com/@jakarta_live/live');
  });

  it('normalizes bare domains and localhost', () => {
    const web = parseMultiviewInput('browserleaks.com/geo');
    expect(web.resolvedUrl).toBe('https://browserleaks.com/geo');
    expect(web.kind).toBe('map');

    const local = parseMultiviewInput('localhost:3000/dashboard');
    expect(local.resolvedUrl).toBe('http://localhost:3000/dashboard');
  });
});

describe('rotator', () => {
  it('rotates sequentially and wraps around', () => {
    const pool = ['a', 'b', 'c'];
    expect(pickNextItemId('a', pool, 'sequential')).toBe('b');
    expect(pickNextItemId('c', pool, 'sequential')).toBe('a');
    expect(pickNextItemId(null, pool, 'sequential')).toBe('a');
  });

  it('rotates randomly without repeating current item when pool > 1', () => {
    const pool = ['a', 'b'];
    expect(pickNextItemId('a', pool, 'random', () => 0)).toBe('b');
    expect(pickNextItemId('b', pool, 'random', () => 0.99)).toBe('a');
  });

  it('clamps reload interval with jitter to >= 2000ms', () => {
    expect(computeNextReloadMs(3, 5, () => 0)).toBe(2000);
    expect(computeNextReloadMs(30, 0, () => 0.5)).toBe(30000);
  });

  it('formats Electron proxy rules and parses bulk proxy lists', () => {
    const nodes = parseBulkProxies(
      [
        '# comment',
        'socks5://alice:secret@127.0.0.1:1080 # SG Tunnel',
        'http://user1:pass1@p.webshare.io:80/',
        '10.0.0.2:8080:bob:pw',
        '192.168.1.5:3128',
      ].join('\n'),
      'http'
    );

    expect(nodes).toHaveLength(4);
    expect(nodes[0]).toMatchObject({
      protocol: 'socks5',
      host: '127.0.0.1',
      port: 1080,
      username: 'alice',
      password: 'secret',
      label: 'SG Tunnel',
    });
    expect(nodes[1]).toMatchObject({
      protocol: 'http',
      host: 'p.webshare.io',
      port: 80,
      username: 'user1',
      password: 'pass1',
    });
    expect(nodes[2]).toMatchObject({
      protocol: 'http',
      host: '10.0.0.2',
      port: 8080,
      username: 'bob',
      password: 'pw',
    });

    expect(formatElectronProxy(nodes[0])).toEqual({
      proxyRules: 'socks5://127.0.0.1:1080',
      username: 'alice',
      password: 'secret',
    });
    expect(formatElectronProxy(null)).toEqual({ proxyRules: 'direct://' });
  });
});

describe('layoutEncoding', () => {
  it('encodes and decodes layout state while stripping proxy secrets', () => {
    const state = createInitialAppState();
    state.proxies = [
      {
        id: 'p1',
        label: 'Secret Proxy',
        protocol: 'socks5',
        host: '127.0.0.1',
        port: 1080,
        username: 'user1',
        password: 'pw1',
      },
    ];

    const code = encodeLayoutShareCode(state);
    const decoded = decodeLayoutShareCode(code);

    expect(decoded.panes).toHaveLength(state.panes.length);
    expect(decoded.waypoints).toHaveLength(state.waypoints.length);
    expect(decoded.proxies?.[0]?.password).toBeUndefined();
    expect(decoded.proxies?.[0]?.username).toBeUndefined();
  });
});

describe('campaign queue runner', () => {
  it('cycles through all 10 URLs in batches of 2 without repeats per cycle and loops forever', () => {
    const raw = Array.from({ length: 10 }, (_, i) => `https://example.com/video-${i + 1}`).join(
      '\n'
    );
    const pool = parseCampaignUrls(raw);
    expect(pool).toHaveLength(10);

    let visitedInCycle: string[] = [];
    let prevBatch: string[] = [];
    let cycleCount = 1;
    const seenCycle1 = new Set<string>();

    // 5 batches of 2 = 10 unique URLs in cycle 1
    for (let b = 0; b < 5; b += 1) {
      const res = selectNextBatchUrls({
        pool,
        tabCount: 2,
        mode: 'shuffle-cycle',
        visitedInCycle,
        previousBatchUrls: prevBatch,
        cycleCount,
        rng: () => 0.37,
      });
      expect(res.selected).toHaveLength(2);
      expect(res.selected[0].resolvedUrl).not.toBe(res.selected[1].resolvedUrl);
      for (const item of res.selected) {
        seenCycle1.add(item.resolvedUrl);
      }
      visitedInCycle = res.nextVisitedInCycle;
      prevBatch = res.selected.map((s) => s.resolvedUrl);
      cycleCount = res.nextCycleCount;
    }

    expect(seenCycle1.size).toBe(10);
    expect(cycleCount).toBe(2);
    expect(visitedInCycle).toEqual([]);

    // Next batch continues smoothly into cycle 2
    const batch6 = selectNextBatchUrls({
      pool,
      tabCount: 2,
      mode: 'shuffle-cycle',
      visitedInCycle,
      previousBatchUrls: prevBatch,
      cycleCount,
    });
    expect(batch6.selected).toHaveLength(2);
    expect(batch6.nextCycleCount).toBe(2);
  });

  it('supports sequential and pure-random modes and random per-tab item picking', () => {
    const pool = parseCampaignUrls('https://a.com\nhttps://b.com\nhttps://c.com');
    const seq1 = selectNextBatchUrls({
      pool,
      tabCount: 2,
      mode: 'sequential',
      visitedInCycle: [],
      previousBatchUrls: [],
      cycleCount: 1,
    });
    expect(seq1.selected.map((s) => s.resolvedUrl)).toEqual(['https://a.com/', 'https://b.com/']);

    const seq2 = selectNextBatchUrls({
      pool,
      tabCount: 2,
      mode: 'sequential',
      visitedInCycle: seq1.nextVisitedInCycle,
      previousBatchUrls: seq1.selected.map((s) => s.resolvedUrl),
      cycleCount: seq1.nextCycleCount,
    });
    // Picks remaining c.com, starts cycle 2, and fills 2nd tab with a.com
    expect(seq2.selected.map((s) => s.resolvedUrl)).toEqual(['https://c.com/', 'https://a.com/']);
    expect(seq2.nextCycleCount).toBe(2);

    const randPick = pickRandomItemsForTabs(['vpn1', 'vpn2', 'vpn3'], 2, () => 0.5);
    expect(randPick).toHaveLength(2);
    expect(randPick[0]).not.toBe(randPick[1]);
  });
});
