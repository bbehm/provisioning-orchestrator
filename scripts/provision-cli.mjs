#!/usr/bin/env node

/**
 * CLI tool to interact with the Provisioning Orchestrator API.
 *
 * Usage:
 *   node scripts/provision-cli.mjs submit --team ml --gpu H100 --count 2 --env staging
 *   node scripts/provision-cli.mjs list
 *   node scripts/provision-cli.mjs watch
 *   node scripts/provision-cli.mjs demo
 */

const API = process.env.API_URL || 'http://localhost:3000';

// ── ANSI helpers ──────────────────────────────────────────────────────────────

const c = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  dim: '\x1b[2m',
  underline: '\x1b[4m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  magenta: '\x1b[35m',
  cyan: '\x1b[36m',
  gray: '\x1b[90m',
  bgRed: '\x1b[41m',
  bgGreen: '\x1b[42m',
  bgYellow: '\x1b[43m',
  bgBlue: '\x1b[44m',
  bgGray: '\x1b[100m',
  white: '\x1b[37m',
};

const STATUS_STYLE = {
  pending: { bg: c.bgGray, fg: c.white, icon: '○', label: 'PENDING' },
  queued: { bg: c.bgYellow, fg: '\x1b[30m', icon: '◌', label: 'QUEUED' },
  provisioning: { bg: c.bgBlue, fg: c.white, icon: '◉', label: 'PROVISIONING' },
  completed: { bg: c.bgGreen, fg: '\x1b[30m', icon: '●', label: 'COMPLETED' },
  failed: { bg: c.bgRed, fg: c.white, icon: '✖', label: 'FAILED' },
};

function badge(status) {
  const s = STATUS_STYLE[status] || STATUS_STYLE.pending;
  return `${s.bg}${s.fg} ${s.label} ${c.reset}`;
}

function statusIcon(status) {
  return (STATUS_STYLE[status] || STATUS_STYLE.pending).icon;
}

function shortId(id) {
  return id.slice(0, 8);
}

function timeAgo(dateStr) {
  const seconds = Math.floor((Date.now() - new Date(dateStr).getTime()) / 1000);
  if (seconds < 5) return 'just now';
  if (seconds < 60) return `${seconds}s ago`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  return `${Math.floor(seconds / 3600)}h ago`;
}

function pad(str, len) {
  return String(str).padEnd(len);
}

// ── API calls ─────────────────────────────────────────────────────────────────

async function apiGet(path) {
  const res = await fetch(`${API}${path}`);
  if (!res.ok) throw new Error(`GET ${path} → ${res.status} ${res.statusText}`);
  return res.json();
}

async function apiPost(path, body) {
  const res = await fetch(`${API}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || `POST ${path} → ${res.status}`);
  }
  return res.json();
}

// ── Commands ──────────────────────────────────────────────────────────────────

function printHeader() {
  console.log(
    `\n${c.cyan}${c.bold}⚡ Provisioning Orchestrator CLI${c.reset}\n`,
  );
}

function printTable(requests) {
  if (requests.length === 0) {
    console.log(`  ${c.dim}No provisioning requests found.${c.reset}\n`);
    return;
  }

  const header = `  ${c.dim}${pad('ID', 10)} ${pad('TEAM', 16)} ${pad('ENV', 12)} ${pad('GPU', 6)} ${pad('CNT', 5)} ${pad('STATUS', 18)} ${pad('AGE', 10)}${c.reset}`;
  console.log(header);
  console.log(`  ${c.dim}${'─'.repeat(80)}${c.reset}`);

  for (const r of requests) {
    const icon = statusIcon(r.status);
    const statusColor =
      r.status === 'completed'
        ? c.green
        : r.status === 'failed'
          ? c.red
          : r.status === 'provisioning'
            ? c.blue
            : r.status === 'queued'
              ? c.yellow
              : c.gray;

    console.log(
      `  ${c.dim}${pad(shortId(r.id), 10)}${c.reset}` +
        `${pad(r.team, 16)} ` +
        `${pad(r.environment, 12)} ` +
        `${c.magenta}${pad(r.gpuType, 6)}${c.reset}` +
        `${pad(r.count, 5)} ` +
        `${statusColor}${icon} ${pad(r.status, 16)}${c.reset}` +
        `${c.dim}${timeAgo(r.createdAt)}${c.reset}`,
    );
  }
  console.log();
}

function printStatusSummary(requests) {
  const counts = {
    pending: 0,
    queued: 0,
    provisioning: 0,
    completed: 0,
    failed: 0,
  };
  requests.forEach((r) => {
    if (r.status in counts) counts[r.status]++;
  });

  const parts = Object.entries(counts)
    .filter(([, v]) => v > 0)
    .map(([k, v]) => `${badge(k)} ${c.bold}${v}${c.reset}`);

  if (parts.length) {
    console.log(`  ${parts.join('  ')}\n`);
  }
}

async function cmdList() {
  printHeader();
  const requests = await apiGet('/provisioning');
  printStatusSummary(requests);
  printTable(requests);
}

async function cmdSubmit(opts) {
  printHeader();
  console.log(`  ${c.dim}Submitting request...${c.reset}`);
  const created = await apiPost('/provisioning', {
    team: opts.team,
    environment: opts.env,
    gpuType: opts.gpu,
    count: opts.count,
  });

  console.log(
    `  ${c.green}✓${c.reset} Request created: ${c.bold}${shortId(created.id)}${c.reset}`,
  );
  console.log(`    Team: ${created.team}`);
  console.log(
    `    GPU:  ${c.magenta}${created.gpuType}${c.reset} × ${created.count}`,
  );
  console.log(`    Env:  ${created.environment}`);
  console.log(`    Status: ${badge(created.status)}\n`);
}

async function cmdWatch() {
  printHeader();
  console.log(
    `  ${c.dim}Watching provisioning events (Ctrl+C to stop)...${c.reset}\n`,
  );

  // Initial snapshot
  const requests = await apiGet('/provisioning');
  printStatusSummary(requests);
  printTable(requests);

  // SSE stream
  console.log(`  ${c.dim}${'─'.repeat(80)}${c.reset}`);
  console.log(`  ${c.cyan}Live events:${c.reset}\n`);

  const res = await fetch(`${API}/provisioning/events`);
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop();

    let eventType = '';
    for (const line of lines) {
      if (line.startsWith('event:')) {
        eventType = line.slice(6).trim();
      } else if (line.startsWith('data:') && eventType === 'update') {
        try {
          const data = JSON.parse(line.slice(5).trim());
          const ts = new Date().toLocaleTimeString();
          const statusColor =
            data.status === 'completed'
              ? c.green
              : data.status === 'failed'
                ? c.red
                : data.status === 'provisioning'
                  ? c.blue
                  : data.status === 'queued'
                    ? c.yellow
                    : c.gray;

          console.log(
            `  ${c.dim}${ts}${c.reset}  ` +
              `${c.dim}${shortId(data.id)}${c.reset}  ` +
              `${pad(data.team, 14)} ` +
              `${c.magenta}${data.gpuType}${c.reset}×${data.count}  ` +
              `${statusColor}${statusIcon(data.status)} ${data.status}${c.reset}` +
              (data.failureReason
                ? `  ${c.red}(${data.failureReason})${c.reset}`
                : ''),
          );
        } catch {
          /* skip malformed */
        }
        eventType = '';
      } else if (line === '') {
        eventType = '';
      }
    }
  }
}

async function cmdDemo() {
  printHeader();
  console.log(`  ${c.bold}Running demo workflow${c.reset}`);
  console.log(
    `  ${c.dim}This will submit 3 requests and watch them process.${c.reset}\n`,
  );

  const teams = [
    { team: 'ml-training', environment: 'staging', gpuType: 'A100', count: 2 },
    { team: 'inference', environment: 'production', gpuType: 'H100', count: 4 },
    { team: 'research', environment: 'staging', gpuType: 'V100', count: 1 },
  ];

  const created = [];
  for (const t of teams) {
    const r = await apiPost('/provisioning', t);
    console.log(
      `  ${c.green}✓${c.reset} Submitted ${c.bold}${shortId(r.id)}${c.reset} → ${r.team} (${c.magenta}${r.gpuType}${c.reset}×${r.count}, ${r.environment})`,
    );
    created.push(r);
  }

  console.log(`\n  ${c.dim}Watching status changes...${c.reset}\n`);

  const tracked = new Map(created.map((r) => [r.id, r.status]));
  let allDone = false;

  while (!allDone) {
    await sleep(1000);
    const all = await apiGet('/provisioning');
    allDone = true;

    for (const r of all) {
      if (!tracked.has(r.id)) continue;

      const prev = tracked.get(r.id);
      if (r.status !== prev) {
        tracked.set(r.id, r.status);

        const arrow = `${statusIcon(prev)} → ${statusIcon(r.status)}`;
        const statusColor =
          r.status === 'completed'
            ? c.green
            : r.status === 'failed'
              ? c.red
              : r.status === 'provisioning'
                ? c.blue
                : c.yellow;

        console.log(
          `  ${c.dim}${new Date().toLocaleTimeString()}${c.reset}  ` +
            `${c.dim}${shortId(r.id)}${c.reset}  ${arrow}  ` +
            `${statusColor}${r.status}${c.reset}` +
            (r.failureReason ? `  ${c.red}(${r.failureReason})${c.reset}` : ''),
        );
      }

      if (r.status !== 'completed' && r.status !== 'failed') {
        allDone = false;
      }
    }
  }

  console.log();
  console.log(`  ${c.dim}${'─'.repeat(80)}${c.reset}`);
  console.log(`\n  ${c.bold}Final state:${c.reset}\n`);

  const finalAll = await apiGet('/provisioning');
  const relevant = finalAll.filter((r) => tracked.has(r.id));
  printStatusSummary(relevant);
  printTable(relevant);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// ── Arg parsing ───────────────────────────────────────────────────────────────

function parseArgs(args) {
  const opts = {};
  const positional = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i].startsWith('--')) {
      const key = args[i].slice(2);
      const val = args[i + 1];
      opts[key] = val;
      i++;
    } else {
      positional.push(args[i]);
    }
  }
  return { command: positional[0], opts };
}

function printUsage() {
  printHeader();
  console.log(`  ${c.bold}Usage:${c.reset}`);
  console.log(
    `    node scripts/provision-cli.mjs ${c.cyan}<command>${c.reset} [options]\n`,
  );
  console.log(`  ${c.bold}Commands:${c.reset}`);
  console.log(
    `    ${c.cyan}list${c.reset}      List all provisioning requests`,
  );
  console.log(
    `    ${c.cyan}submit${c.reset}    Submit a new provisioning request`,
  );
  console.log(
    `    ${c.cyan}watch${c.reset}     Watch live status updates via SSE`,
  );
  console.log(
    `    ${c.cyan}demo${c.reset}      Submit 3 sample requests and watch them\n`,
  );
  console.log(`  ${c.bold}Submit options:${c.reset}`);
  console.log(`    --team  ${c.dim}Team name (required)${c.reset}`);
  console.log(
    `    --gpu   ${c.dim}GPU type: A100, H100, V100 (required)${c.reset}`,
  );
  console.log(`    --count ${c.dim}Number of GPUs, 1-8 (default: 1)${c.reset}`);
  console.log(
    `    --env   ${c.dim}Environment: staging, production (default: staging)${c.reset}\n`,
  );
  console.log(`  ${c.bold}Examples:${c.reset}`);
  console.log(
    `    ${c.dim}node scripts/provision-cli.mjs submit --team ml --gpu H100 --count 2 --env staging${c.reset}`,
  );
  console.log(`    ${c.dim}node scripts/provision-cli.mjs demo${c.reset}\n`);
}

// ── Main ──────────────────────────────────────────────────────────────────────

async function main() {
  const { command, opts } = parseArgs(process.argv.slice(2));

  try {
    switch (command) {
      case 'list':
        await cmdList();
        break;

      case 'submit':
        if (!opts.team || !opts.gpu) {
          console.error(
            `\n  ${c.red}✖ --team and --gpu are required${c.reset}\n`,
          );
          process.exit(1);
        }
        await cmdSubmit({
          team: opts.team,
          gpu: opts.gpu,
          count: parseInt(opts.count || '1', 10),
          env: opts.env || 'staging',
        });
        break;

      case 'watch':
        await cmdWatch();
        break;

      case 'demo':
        await cmdDemo();
        break;

      default:
        printUsage();
        break;
    }
  } catch (err) {
    console.error(`\n  ${c.red}✖ ${err.message}${c.reset}\n`);
    process.exit(1);
  }
}

main();
