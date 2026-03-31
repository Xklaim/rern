import chokidar from 'chokidar';
import chalk from 'chalk';

/**
 * Starts a file watcher on the current working directory.
 * Ignores node_modules, .git, and hidden directories.
 *
 * Calls `onchange` whenever any watched file is added, modified, or deleted.
 *
 * @param {string} cwd - Directory to watch
 * @param {() => void} onchange - Callback triggered on any file change
 * @returns {import('chokidar').FSWatcher} The chokidar watcher instance
 */
export function createWatcher(cwd, onchange) {
  const watcher = chokidar.watch(cwd, {
    ignored: [
      /(^|[/\\])\../,        // hidden files/dirs (e.g. .git)
      /node_modules/,         // dependencies
      /\.git/,                // git internals
    ],
    persistent: true,
    ignoreInitial: true,      // don't fire events for existing files on startup
    awaitWriteFinish: {
      stabilityThreshold: 80, // wait 80ms after the last write event
      pollInterval: 20,
    },
  });

  // Debounce rapid successive changes (e.g. formatters saving multiple files at once)
  let debounceTimer = null;
  const DEBOUNCE_MS = 120;

  function handleChange(filePath) {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      // Show a relative path to keep the output readable
      const relative = filePath.replace(cwd, '').replace(/^[/\\]/, '');
      console.log(chalk.yellow(`  ↺  changed: ${relative}`));
      onchange();
    }, DEBOUNCE_MS);
  }

  watcher
    .on('change', handleChange)
    .on('add',    handleChange)
    .on('unlink', handleChange)
    .on('error',  (err) => console.error(chalk.red('[rern:watch] Error:'), err));

  return watcher;
}
