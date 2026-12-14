import type { PaneKind } from './types';

export interface ParsedUrlResult {
  originalInput: string;
  resolvedUrl: string;
  kind: PaneKind;
  label: string;
}

const YOUTUBE_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;

function extractYouTubeVideoId(raw: string): string | null {
  const trimmed = raw.trim();
  if (YOUTUBE_ID_REGEX.test(trimmed)) return trimmed;

  try {
    const u = new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`);
    const host = u.hostname.replace(/^www\./, '').toLowerCase();
    if (host === 'youtu.be') {
      const seg = u.pathname.split('/').filter(Boolean)[0];
      return seg && YOUTUBE_ID_REGEX.test(seg) ? seg : null;
    }
    if (host === 'youtube.com' || host === 'm.youtube.com') {
      const v = u.searchParams.get('v');
      if (v && YOUTUBE_ID_REGEX.test(v)) return v;
      const parts = u.pathname.split('/').filter(Boolean);
      if (
        parts.length >= 2 &&
        (parts[0] === 'live' || parts[0] === 'embed' || parts[0] === 'shorts') &&
        YOUTUBE_ID_REGEX.test(parts[1])
      ) {
        return parts[1];
      }
    }
  } catch {
    return null;
  }
  return null;
}

function extractTwitchChannel(raw: string): string | null {
  const trimmed = raw.trim();
  if (/^[a-zA-Z0-9_]{3,25}$/.test(trimmed)) return trimmed;
  try {
    const u = new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`);
    const host = u.hostname.replace(/^www\./, '').toLowerCase();
    if (host === 'twitch.tv') {
      const seg = u.pathname.split('/').filter(Boolean)[0];
      if (seg && !['directory', 'videos', 'downloads'].includes(seg)) {
        return seg;
      }
    }
  } catch {
    return null;
  }
  return null;
}

function extractTikTokHandle(raw: string): string | null {
  const trimmed = raw.trim();
  if (trimmed.startsWith('@') && trimmed.length > 1) {
    return trimmed.slice(1).split(/[/?\s]/)[0];
  }
  try {
    const u = new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`);
    const host = u.hostname.replace(/^www\./, '').toLowerCase();
    if (host === 'tiktok.com') {
      const seg = u.pathname.split('/').filter(Boolean)[0];
      if (seg && seg.startsWith('@')) return seg.slice(1);
    }
  } catch {
    return null;
  }
  return null;
}

function isLocalHost(input: string): boolean {
  return /^(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])(:\d+)?(\/|$)/i.test(input);
}

/**
 * Parses user-entered URLs or shorthand prefixes (`yt:`, `tw:`, `tt:`, `@user`)
 * into a clean target URL, kind, and display label.
 */
export function parseMultiviewInput(rawInput: string, preferEmbed = false): ParsedUrlResult {
  const originalInput = rawInput.trim();
  if (!originalInput) {
    return {
      originalInput: '',
      resolvedUrl: 'about:blank',
      kind: 'web',
      label: 'Empty Pane',
    };
  }

  const lower = originalInput.toLowerCase();

  if (lower.startsWith('yt:')) {
    const target = originalInput.slice(3).trim();
    const id = extractYouTubeVideoId(target);
    if (id) {
      return {
        originalInput,
        resolvedUrl: preferEmbed
          ? `https://www.youtube.com/embed/${id}?autoplay=1`
          : `https://www.youtube.com/watch?v=${id}`,
        kind: 'youtube',
        label: `YT: ${id}`,
      };
    }
  }

  if (lower.startsWith('tw:')) {
    const channel = extractTwitchChannel(originalInput.slice(3).trim());
    if (channel) {
      return {
        originalInput,
        resolvedUrl: `https://www.twitch.tv/${channel}`,
        kind: 'twitch',
        label: `Twitch: ${channel}`,
      };
    }
  }

  if (lower.startsWith('tt:') || originalInput.startsWith('@')) {
    const rawHandle = lower.startsWith('tt:') ? originalInput.slice(3).trim() : originalInput;
    const handle = extractTikTokHandle(rawHandle);
    if (handle) {
      return {
        originalInput,
        resolvedUrl: `https://www.tiktok.com/@${handle}/live`,
        kind: 'tiktok',
        label: `@${handle}`,
      };
    }
  }

  const normalizedUrl = /^https?:\/\//i.test(originalInput)
    ? originalInput
    : `${isLocalHost(originalInput) ? 'http' : 'https'}://${originalInput}`;

  const ytId = extractYouTubeVideoId(normalizedUrl);
  if (ytId) {
    return {
      originalInput,
      resolvedUrl: preferEmbed
        ? `https://www.youtube.com/embed/${ytId}?autoplay=1`
        : normalizedUrl,
      kind: 'youtube',
      label: `YouTube (${ytId})`,
    };
  }

  const twChannel = extractTwitchChannel(normalizedUrl);
  if (twChannel && normalizedUrl.toLowerCase().includes('twitch.tv')) {
    return {
      originalInput,
      resolvedUrl: normalizedUrl,
      kind: 'twitch',
      label: `Twitch: ${twChannel}`,
    };
  }

  const ttHandle = extractTikTokHandle(normalizedUrl);
  if (ttHandle && normalizedUrl.toLowerCase().includes('tiktok.com')) {
    return {
      originalInput,
      resolvedUrl: normalizedUrl,
      kind: 'tiktok',
      label: `@${ttHandle}`,
    };
  }

  try {
    const parsed = new URL(normalizedUrl);
    const host = parsed.hostname.replace(/^www\./, '');
    const isMap =
      host.includes('openstreetmap.org') ||
      (host.includes('google.') && parsed.pathname.includes('/maps')) ||
      host.includes('browserleaks.com');
    return {
      originalInput,
      resolvedUrl: parsed.toString(),
      kind: isMap ? 'map' : 'web',
      label: host || parsed.toString(),
    };
  } catch {
    return {
      originalInput,
      resolvedUrl: normalizedUrl,
      kind: 'web',
      label: originalInput,
    };
  }
}
