import type { UrlSelectionMode } from './types';
import { parseMultiviewInput, type ParsedUrlResult } from './urlParser';

export function parseCampaignUrls(rawText: string): ParsedUrlResult[] {
  const lines = rawText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith('#'));

  const seen = new Set<string>();
  const results: ParsedUrlResult[] = [];

  for (const line of lines) {
    const parsed = parseMultiviewInput(line);
    if (parsed.resolvedUrl && parsed.resolvedUrl !== 'about:blank' && !seen.has(parsed.resolvedUrl)) {
      seen.add(parsed.resolvedUrl);
      results.push(parsed);
    }
  }

  return results;
}

function shuffleArray<T>(items: T[], rng: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export interface BatchSelectionInput {
  pool: ParsedUrlResult[];
  tabCount: number;
  mode: UrlSelectionMode;
  visitedInCycle: string[];
  previousBatchUrls: string[];
  cycleCount: number;
  rng?: () => number;
}

export interface BatchSelectionOutput {
  selected: ParsedUrlResult[];
  nextVisitedInCycle: string[];
  nextCycleCount: number;
}

/**
 * Selects the next batch of `tabCount` URLs from `pool` according to `mode`.
 * - `shuffle-cycle`: randomly picks from unvisited URLs until all are visited, then starts a new shuffled cycle.
 * - `pure-random`: picks randomly every batch, preferring URLs not in the immediately previous batch.
 * - `sequential`: steps through the pool in order and wraps around cleanly.
 */
export function selectNextBatchUrls(input: BatchSelectionInput): BatchSelectionOutput {
  const {
    pool,
    tabCount,
    mode,
    visitedInCycle,
    previousBatchUrls,
    cycleCount,
    rng = Math.random,
  } = input;

  const count = Math.max(1, Math.min(12, Math.floor(tabCount)));
  if (pool.length === 0) {
    return {
      selected: [],
      nextVisitedInCycle: visitedInCycle,
      nextCycleCount: cycleCount,
    };
  }

  const allUrls = pool.map((p) => p.resolvedUrl);

  if (mode === 'pure-random') {
    const prevSet = new Set(previousBatchUrls);
    const freshPool = pool.filter((p) => !prevSet.has(p.resolvedUrl));
    const orderedCandidates = [
      ...shuffleArray(freshPool, rng),
      ...shuffleArray(
        pool.filter((p) => prevSet.has(p.resolvedUrl)),
        rng
      ),
    ];

    const selected: ParsedUrlResult[] = [];
    for (let i = 0; i < count; i += 1) {
      selected.push(orderedCandidates[i % orderedCandidates.length]);
    }

    const updatedVisited = Array.from(
      new Set([...visitedInCycle, ...selected.map((s) => s.resolvedUrl)])
    );
    const completedCycle = updatedVisited.length >= allUrls.length;

    return {
      selected,
      nextVisitedInCycle: completedCycle ? [] : updatedVisited,
      nextCycleCount: completedCycle ? cycleCount + 1 : cycleCount,
    };
  }

  // `sequential` or `shuffle-cycle`
  const visitedSet = new Set(visitedInCycle);
  const unvisited = pool.filter((p) => !visitedSet.has(p.resolvedUrl));
  const orderedUnvisited =
    mode === 'shuffle-cycle' ? shuffleArray(unvisited, rng) : unvisited;

  const selected: ParsedUrlResult[] = [];
  for (const item of orderedUnvisited) {
    if (selected.length >= count) break;
    selected.push(item);
  }

  let nextVisited = [...visitedInCycle, ...selected.map((s) => s.resolvedUrl)];
  let nextCycle = cycleCount;

  // If the current cycle finished and we still need more items to fill `tabCount`,
  // start a new cycle and pick from the remaining URLs without duplicating in this batch.
  if (selected.length < count) {
    nextCycle += 1;
    const pickedSet = new Set(selected.map((s) => s.resolvedUrl));
    const restPool = pool.filter((p) => !pickedSet.has(p.resolvedUrl));
    const orderedNextCycle =
      mode === 'shuffle-cycle'
        ? [...shuffleArray(restPool, rng), ...shuffleArray(selected, rng)]
        : [...restPool, ...selected];

    const newCycleVisited: string[] = [];
    while (selected.length < count) {
      const nextItem = orderedNextCycle[(selected.length - orderedUnvisited.length) % orderedNextCycle.length];
      selected.push(nextItem);
      if (!newCycleVisited.includes(nextItem.resolvedUrl)) {
        newCycleVisited.push(nextItem.resolvedUrl);
      }
    }
    nextVisited = newCycleVisited;
  } else if (nextVisited.length >= allUrls.length) {
    nextCycle += 1;
    nextVisited = [];
  }

  return {
    selected,
    nextVisitedInCycle: nextVisited,
    nextCycleCount: nextCycle,
  };
}

/**
 * Picks up to `count` random items from `items` without duplicates when `items.length >= count`.
 */
export function pickRandomItemsForTabs<T>(
  items: T[],
  count: number,
  rng: () => number = Math.random
): T[] {
  if (items.length === 0 || count <= 0) return [];
  const shuffled = shuffleArray(items, rng);
  const result: T[] = [];
  for (let i = 0; i < count; i += 1) {
    result.push(shuffled[i % shuffled.length]);
  }
  return result;
}
