import { WebSocketServer } from 'ws';
import chalk from 'chalk';

/**
 * Creates and manages a WebSocket server used to signal browsers to reload.
 *
 * Clients (injected browser scripts) connect here. When a file changes,
 * we broadcast a 'reload' message to all connected clients.
 *
 * @param {import('http').Server} httpServer - The HTTP server to attach the WS server to
 * @returns {{ broadcast: () => void }} Control object
 */
export function createWebSocketServer(httpServer) {
  const wss = new WebSocketServer({ server: httpServer });

  wss.on('connection', (socket) => {
    // Send a welcome ping so the client knows the connection is alive
    socket.send('connected');
  });

  wss.on('error', (err) => {
    console.error(chalk.red('[rern:ws] WebSocket server error:'), err.message);
  });

  /**
   * Broadcasts a reload signal to every connected browser client.
   */
  function broadcast() {
    for (const client of wss.clients) {
      // readyState 1 = OPEN
      if (client.readyState === 1) {
        client.send('reload');
      }
    }
  }

  /**
   * Cleanly closes the WebSocket server.
   */
  function close() {
    return new Promise((resolve) => wss.close(resolve));
  }

  return { broadcast, close };
}
