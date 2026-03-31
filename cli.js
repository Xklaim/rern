#!/usr/bin/env node

/**
 * rern — Instant Live Dev Server
 * ────────────────────────────────
 * Usage:
 *   rern <entry-file> [options]
 *   rern index.html
 *   rern index.html --port 8080
 *   rern index.html --no-open
 *   rern index.html --no-reload
 */

import { program } from 'commander';
import path from 'path';
import fs from 'fs';
import chalk from 'chalk';
import open from 'open';

import { createServer, listenWithFallback } from './server.js';
import { createWebSocketServer }            from './websocket.js';
import { createWatcher }                    from './watcher.js';
import { getLocalIP }                       from './utils/ip.js';

// ─── Banner ────────────────────────────────────────────────────────────────

function printBanner() {
  console.log(
    chalk.magenta.bold('\n  ╔════════════════════════════╗') + '\n' +
    chalk.magenta.bold('  ║') + chalk.white.bold('   ⚡ rern  live server    ') + chalk.magenta.bold('║') + '\n' +
    chalk.magenta.bold('  ╚════════════════════════════╝\n')
  );
}

// ─── CLI ───────────────────────────────────────────────────────────────────

program
  .name('rern')
  .description('Instant live-reload dev server for static projects')
  .version('1.0.0')
  .argument('<entry-file>', 'HTML file to serve (e.g. index.html)')
  .option('-p, --port <port>', 'port to listen on', '3000')
  .option('--no-open',   'do not open browser automatically')
  .option('--no-reload', 'disable live reload')
  .action(async (entryFile, opts) => {
    const cwd        = process.cwd();
    const port       = parseInt(opts.port, 10);
    const doOpen     = opts.open;
    const liveReload = opts.reload;
    const networkIP  = getLocalIP();

    // ── Validate entry file ─────────────────────────────────────────────
    const entryPath = path.resolve(cwd, entryFile);

    if (!fs.existsSync(entryPath)) {
      console.error(
        chalk.red(`\n  ✖  Entry file not found: `) + chalk.white(entryPath) + '\n'
      );
      process.exit(1);
    }

    printBanner();

    // ── Create HTTP server ───────────────────────────────────────────────
    const server = createServer({
      root: cwd,
      entryFile,
      networkIP,
      liveReload,
    });

    // ── Start listening (auto port fallback) ─────────────────────────────
    let boundPort;
    try {
      boundPort = await listenWithFallback(server, port);
    } catch (err) {
      console.error(chalk.red('\n  ✖  Failed to start server:'), err.message);
      process.exit(1);
    }

    const localURL   = `http://localhost:${boundPort}/${entryFile}`;
    const networkURL = `http://${networkIP}:${boundPort}/${entryFile}`;

    // ── Print URLs ───────────────────────────────────────────────────────
    console.log(`  ${chalk.green('●')} ${chalk.bold('Local:  ')}  ${chalk.cyan.underline(localURL)}`);
    console.log(`  ${chalk.green('●')} ${chalk.bold('Network:')}  ${chalk.cyan.underline(networkURL)}`);

    if (liveReload) {
      console.log(`\n  ${chalk.magenta('⚡')}  Live reload ${chalk.green('enabled')}`);
    } else {
      console.log(`\n  ${chalk.gray('⚡')}  Live reload ${chalk.gray('disabled')}`);
    }

    console.log(`\n  ${chalk.gray('Watching:')} ${chalk.white(cwd)}`);
    console.log(chalk.gray('  Press Ctrl+C to stop.\n'));

    // ── WebSocket server ─────────────────────────────────────────────────
    let wsControl = null;
    if (liveReload) {
      wsControl = createWebSocketServer(server);
    }

    // ── File watcher ─────────────────────────────────────────────────────
    let watcher = null;
    if (liveReload) {
      watcher = createWatcher(cwd, () => {
        if (wsControl) wsControl.broadcast();
      });
    }

    // ── Open browser ─────────────────────────────────────────────────────
    if (doOpen) {
      try {
        await open(localURL);
      } catch {
        console.log(chalk.yellow('  ⚠  Could not open browser automatically.'));
      }
    }

    // ── Graceful shutdown ─────────────────────────────────────────────────
    async function shutdown(signal) {
      console.log(chalk.yellow(`\n  ✦  Received ${signal}. Shutting down rern…`));
      try {
        if (watcher)   await watcher.close();
        if (wsControl) await wsControl.close();
        server.close(() => {
          console.log(chalk.green('  ✔  rern stopped. Goodbye!\n'));
          process.exit(0);
        });
        setTimeout(() => process.exit(0), 3000);
      } catch (err) {
        console.error(chalk.red('  ✖  Error during shutdown:'), err.message);
        process.exit(1);
      }
    }

    process.on('SIGINT',  () => shutdown('SIGINT'));
    process.on('SIGTERM', () => shutdown('SIGTERM'));
  });

program.parse(process.argv);
