import os from 'os';

/**
 * Detects the local IPv4 network address of the machine.
 * Skips loopback (127.x.x.x) and internal-only interfaces.
 * Falls back to '127.0.0.1' if nothing usable is found.
 *
 * @returns {string} Local IPv4 address
 */
export function getLocalIP() {
  const interfaces = os.networkInterfaces();

  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name]) {
      // We only want external IPv4 addresses
      if (iface.family === 'IPv4' && !iface.internal) {
        return iface.address;
      }
    }
  }

  return '127.0.0.1';
}
