import http from 'http';
import fs from 'fs';
import path from 'path';
import mime from 'mime-types';
import chalk from 'chalk';

// ---------------------------------------------------------------------------
// Live-reload script injected into every HTML response.
// The HOST and PORT placeholders are replaced at runtime.
// ---------------------------------------------------------------------------
const INJECT_SCRIPT = (host, port) => `
<script>
  /* rern live-reload client */
  (function () {
    var ws = new WebSocket('ws://${host || '__HOST__'}:${port || '__PORT__'}');
    ws.onmessage = function (e) {
      if (e.data === 'reload') { location.reload(); }
    };
    ws.onclose = function () {
      // Retry connection every 1 s so reload works after server restart
      setTimeout(function () { location.reload(); }, 1000);
    };
  })();
</script>`;

// ---------------------------------------------------------------------------

/**
 * Injects the live-reload <script> just before </body> (or at the end of the
 * document if </body> is not found).
 *
 * @param {string} html     - Original HTML string
 * @param {string} host     - WebSocket host (IP or hostname)
 * @param {number} port     - WebSocket port (same as HTTP port)
 * @returns {string}        - Patched HTML
 */
function injectReloadScript(html, host, port) {
  const snippet = INJECT_SCRIPT(host, port);
  const bodyClose = html.lastIndexOf('</body>');

  if (bodyClose !== -1) {
    return html.slice(0, bodyClose) + snippet + html.slice(bodyClose);
  }
  // Fallback: append at the very end
  return html + snippet;
}

// ---------------------------------------------------------------------------

/**
 * Creates the HTTP static file server.
 *
 * @param {object} opts
 * @param {string}  opts.root        - Directory to serve files from (cwd)
 * @param {string}  opts.entryFile   - Entry HTML file (relative to root)
 * @param {string}  opts.networkIP   - Local network IP (for WS injection)
 * @param {boolean} opts.liveReload  - Whether to inject the live-reload script
 * @returns {import('http').Server}
 */
export function createServer({ root, entryFile, networkIP, liveReload }) {
  const server = http.createServer((req, res) => {
    // Normalise the URL: strip query string, decode URI encoding
    let urlPath = decodeURIComponent(req.url.split('?')[0]);

    // Root → serve entry file
    if (urlPath === '/') {
      urlPath = `/${entryFile}`;
    }

    const filePath = path.join(root, urlPath);

    // Security: make sure resolved path stays inside root
    if (!filePath.startsWith(root)) {
      res.writeHead(403, { 'Content-Type': 'text/plain' });
      res.end('403 Forbidden');
      return;
    }

    fs.stat(filePath, (err, stats) => {
      if (err || !stats.isFile()) {
        // Try appending /index.html for directory URLs
        const fallback = path.join(filePath, 'index.html');
        fs.stat(fallback, (e2, s2) => {
          if (!e2 && s2.isFile()) {
            serveFile(fallback, req, res, server, networkIP, liveReload);
          } else {
            res.writeHead(404, { 'Content-Type': 'text/plain' });
            res.end(`404 Not Found: ${urlPath}`);
          }
        });
        return;
      }

      serveFile(filePath, req, res, server, networkIP, liveReload);
    });
  });

  return server;
}

// ---------------------------------------------------------------------------

/**
 * Reads a file from disk and sends it to the client.
 * For HTML files, optionally injects the live-reload script.
 *
 * @param {string} filePath
 * @param {import('http').IncomingMessage} req
 * @param {import('http').ServerResponse} res
 * @param {import('http').Server} server
 * @param {string} networkIP
 * @param {boolean} liveReload
 */
function serveFile(filePath, req, res, server, networkIP, liveReload) {
  const contentType = mime.lookup(filePath) || 'application/octet-stream';
  const isHTML = contentType === 'text/html';

  if (isHTML && liveReload) {
    // Read the file as text, inject the script, then send
    fs.readFile(filePath, 'utf8', (err, data) => {
      if (err) {
        res.writeHead(500, { 'Content-Type': 'text/plain' });
        res.end('500 Internal Server Error');
        return;
      }

      // Use the actual bound port (available after server.listen)
      const port = server.address()?.port;

      // Decide WS host based on request origin:
      // - Requests coming from the machine itself → localhost
      // - Requests from the network → use the detected network IP
      const reqHost = req.headers.host?.split(':')[0];
      const wsHost = reqHost === 'localhost' || reqHost === '127.0.0.1'
        ? 'localhost'
        : networkIP;

      const patched = injectReloadScript(data, wsHost, port);

      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Content-Length': Buffer.byteLength(patched, 'utf8'),
        // Disable caching during development
        'Cache-Control': 'no-store',
      });
      res.end(patched);
    });
  } else {
    // Non-HTML: stream directly for efficiency
    const stat = fs.statSync(filePath);
    res.writeHead(200, {
      'Content-Type': contentType,
      'Content-Length': stat.size,
      'Cache-Control': 'no-store',
    });
    fs.createReadStream(filePath).pipe(res);
  }
}

// ---------------------------------------------------------------------------

/**
 * Attempts to listen on `port`. If the port is busy, retries on `port + 1`
 * (up to 10 attempts) to handle port conflicts automatically.
 *
 * @param {import('http').Server} server
 * @param {number} port        - Preferred port
 * @param {string} host        - Host to bind to
 * @returns {Promise<number>}  - The actual port bound
 */
export function listenWithFallback(server, port, host = '0.0.0.0') {
  return new Promise((resolve, reject) => {
    let attempt = port;
    const MAX_ATTEMPTS = 10;

    function tryListen() {
      server.listen(attempt, host, () => {
        resolve(attempt);
      });

      server.once('error', (err) => {
        if (err.code === 'EADDRINUSE' && attempt - port < MAX_ATTEMPTS) {
          console.log(chalk.yellow(`  ⚠  Port ${attempt} in use, trying ${attempt + 1}…`));
          attempt++;
          server.removeAllListeners('error');
          tryListen();
        } else {
          reject(err);
        }
      });
    }

    tryListen();
  });
}
