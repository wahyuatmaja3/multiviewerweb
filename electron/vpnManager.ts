import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import type { ExternalIpInfo, VpnBackend, VpnOperationResult, VpnProfile } from '../src/core/types';

const execFileAsync = promisify(execFile);
const SAFE_TARGET_REGEX = /^[a-zA-Z0-9._:/ -]{1,96}$/;

function validateTarget(target: string): string {
  const clean = target.trim();
  if (!clean || !SAFE_TARGET_REGEX.test(clean)) {
    throw new Error(`Invalid VPN target format: "${target}"`);
  }
  return clean;
}

function buildConnectCommand(
  backend: VpnBackend,
  profile: VpnProfile
): { bin: string; args: string[]; shellCmd?: string; display: string } {
  if (backend === 'custom' || profile.backend === 'custom') {
    const cmd = profile.customUpCmd?.trim();
    if (!cmd) {
      throw new Error('Custom VPN backend requires a connect command');
    }
    return { bin: '/bin/sh', args: ['-c', cmd], shellCmd: cmd, display: cmd };
  }

  const target = validateTarget(profile.target);
  const activeBackend = profile.backend || backend;

  switch (activeBackend) {
    case 'nmcli':
      return {
        bin: 'nmcli',
        args: ['connection', 'up', target],
        display: `nmcli connection up ${target}`,
      };
    case 'wireguard':
      return {
        bin: 'sudo',
        args: ['-n', 'wg-quick', 'up', target],
        display: `sudo -n wg-quick up ${target}`,
      };
    case 'openvpn':
      return {
        bin: 'sudo',
        args: ['-n', 'systemctl', 'start', `openvpn-client@${target}`],
        display: `sudo -n systemctl start openvpn-client@${target}`,
      };
    case 'mullvad': {
      const parts = target.split(/\s+/).filter(Boolean);
      return {
        bin: 'mullvad',
        args: ['relay', 'set', 'location', ...parts],
        display: `mullvad relay set location ${parts.join(' ')} && mullvad connect`,
      };
    }
    case 'nordvpn':
      return {
        bin: 'nordvpn',
        args: ['connect', target],
        display: `nordvpn connect ${target}`,
      };
    default:
      throw new Error(`Unsupported VPN backend: ${activeBackend}`);
  }
}

function buildDisconnectCommand(
  backend: VpnBackend,
  profile: VpnProfile | null
): { bin: string; args: string[]; shellCmd?: string; display: string } {
  const activeBackend = profile?.backend || backend;

  if (activeBackend === 'custom' && profile?.customDownCmd?.trim()) {
    const cmd = profile.customDownCmd.trim();
    return { bin: '/bin/sh', args: ['-c', cmd], shellCmd: cmd, display: cmd };
  }

  const target = profile?.target ? validateTarget(profile.target) : '';

  switch (activeBackend) {
    case 'nmcli':
      return {
        bin: 'nmcli',
        args: ['connection', 'down', target],
        display: `nmcli connection down ${target}`,
      };
    case 'wireguard':
      return {
        bin: 'sudo',
        args: ['-n', 'wg-quick', 'down', target],
        display: `sudo -n wg-quick down ${target}`,
      };
    case 'openvpn':
      return {
        bin: 'sudo',
        args: ['-n', 'systemctl', 'stop', `openvpn-client@${target}`],
        display: `sudo -n systemctl stop openvpn-client@${target}`,
      };
    case 'mullvad':
      return {
        bin: 'mullvad',
        args: ['disconnect'],
        display: 'mullvad disconnect',
      };
    case 'nordvpn':
      return {
        bin: 'nordvpn',
        args: ['disconnect'],
        display: 'nordvpn disconnect',
      };
    default:
      return {
        bin: 'true',
        args: [],
        display: 'noop',
      };
  }
}

async function runCustomShell(
  cmd: string,
  profile: VpnProfile | null
): Promise<{ stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn('/bin/sh', ['-c', cmd], {
      env: {
        ...process.env,
        MV_VPN_TARGET: profile?.target ?? '',
        MV_VPN_COUNTRY: profile?.country ?? '',
        MV_VPN_LABEL: profile?.label ?? '',
      },
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => {
      stdout += String(d);
    });
    child.stderr.on('data', (d) => {
      stderr += String(d);
    });
    const timer = setTimeout(() => {
      child.kill('SIGTERM');
      reject(new Error('VPN command timed out after 25s'));
    }, 25000);
    child.on('exit', (code) => {
      clearTimeout(timer);
      if (code === 0) resolve({ stdout, stderr });
      else reject(new Error(stderr || `Exited with code ${code}`));
    });
    child.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

export async function connectVpnProfile(options: {
  backend: VpnBackend;
  profile: VpnProfile;
  previousProfile: VpnProfile | null;
  dryRun: boolean;
}): Promise<VpnOperationResult> {
  const { backend, profile, previousProfile, dryRun } = options;
  const timestamp = Date.now();
  const cmdSpec = buildConnectCommand(backend, profile);

  if (dryRun || process.platform !== 'linux') {
    const note =
      process.platform !== 'linux'
        ? `[Simulated on ${process.platform}] Would run on Linux: ${cmdSpec.display}`
        : `[Dry-Run] Would run: ${cmdSpec.display}`;
    return {
      ok: true,
      dryRun: true,
      command: cmdSpec.display,
      stdout: note,
      stderr: '',
      profileId: profile.id,
      timestamp,
    };
  }

  try {
    // Tear down previous interface when switching WireGuard/OpenVPN/nmcli profiles
    if (
      previousProfile &&
      previousProfile.id !== profile.id &&
      ['wireguard', 'openvpn', 'nmcli'].includes(previousProfile.backend || backend)
    ) {
      const downSpec = buildDisconnectCommand(backend, previousProfile);
      try {
        await execFileAsync(downSpec.bin, downSpec.args, { timeout: 15000 });
      } catch {
        // Previous interface may already be down
      }
    }

    if (cmdSpec.shellCmd) {
      const res = await runCustomShell(cmdSpec.shellCmd, profile);
      return {
        ok: true,
        dryRun: false,
        command: cmdSpec.display,
        stdout: res.stdout.trim(),
        stderr: res.stderr.trim(),
        profileId: profile.id,
        timestamp,
      };
    }

    const res = await execFileAsync(cmdSpec.bin, cmdSpec.args, { timeout: 25000 });
    let stdout = res.stdout.trim();
    let stderr = res.stderr.trim();

    if ((profile.backend || backend) === 'mullvad') {
      const conn = await execFileAsync('mullvad', ['connect'], { timeout: 15000 });
      stdout = [stdout, conn.stdout.trim()].filter(Boolean).join('\n');
      stderr = [stderr, conn.stderr.trim()].filter(Boolean).join('\n');
    }

    return {
      ok: true,
      dryRun: false,
      command: cmdSpec.display,
      stdout,
      stderr,
      profileId: profile.id,
      timestamp,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      dryRun: false,
      command: cmdSpec.display,
      stdout: '',
      stderr: message,
      profileId: profile.id,
      timestamp,
    };
  }
}

export async function disconnectVpnProfile(options: {
  backend: VpnBackend;
  profile: VpnProfile | null;
  dryRun: boolean;
}): Promise<VpnOperationResult> {
  const { backend, profile, dryRun } = options;
  const timestamp = Date.now();
  const downSpec = buildDisconnectCommand(backend, profile);

  if (dryRun || process.platform !== 'linux') {
    return {
      ok: true,
      dryRun: true,
      command: downSpec.display,
      stdout: `[Simulated] Would run: ${downSpec.display}`,
      stderr: '',
      profileId: null,
      timestamp,
    };
  }

  try {
    if (downSpec.shellCmd) {
      const res = await runCustomShell(downSpec.shellCmd, profile);
      return {
        ok: true,
        dryRun: false,
        command: downSpec.display,
        stdout: res.stdout.trim(),
        stderr: res.stderr.trim(),
        profileId: null,
        timestamp,
      };
    }

    const res = await execFileAsync(downSpec.bin, downSpec.args, { timeout: 15000 });
    return {
      ok: true,
      dryRun: false,
      command: downSpec.display,
      stdout: res.stdout.trim(),
      stderr: res.stderr.trim(),
      profileId: null,
      timestamp,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      dryRun: false,
      command: downSpec.display,
      stdout: '',
      stderr: message,
      profileId: profile?.id ?? null,
      timestamp,
    };
  }
}

export async function fetchExternalIpInfo(): Promise<ExternalIpInfo> {
  const checkedAt = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);

  try {
    const resp = await fetch('https://ipwho.is/', {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    const data = (await resp.json()) as {
      success?: boolean;
      ip?: string;
      country?: string;
      country_code?: string;
      city?: string;
      region?: string;
      latitude?: number;
      longitude?: number;
      connection?: { isp?: string; org?: string };
      timezone?: { id?: string };
      message?: string;
    };
    if (data && data.ip && data.success !== false) {
      return {
        ip: data.ip,
        country: data.country,
        countryCode: data.country_code,
        city: data.city,
        region: data.region,
        isp: data.connection?.isp || data.connection?.org,
        lat: data.latitude,
        lng: data.longitude,
        timezone: data.timezone?.id,
        checkedAt,
      };
    }
  } catch {
    // Fallback below
  } finally {
    clearTimeout(timer);
  }

  try {
    const resp2 = await fetch('https://api.ipify.org?format=json', {
      signal: AbortSignal.timeout(5000),
    });
    const d2 = (await resp2.json()) as { ip?: string };
    if (d2.ip) {
      return { ip: d2.ip, checkedAt };
    }
  } catch (err) {
    return {
      ip: 'Unknown',
      checkedAt,
      error: err instanceof Error ? err.message : 'Network lookup failed',
    };
  }

  return {
    ip: 'Unknown',
    checkedAt,
    error: 'Unable to determine public IP',
  };
}
