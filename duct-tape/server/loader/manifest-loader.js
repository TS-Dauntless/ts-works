'use strict';

const fs = require('fs');
const path = require('path');
const logger = require('../utils/logger');

/**
 * Discovers and loads manifest files from the workspace.
 * 
 * Sources:
 *   - mothership/api/manifest.js → type: 'mothership'
 *   - ships/{name}/api/manifest.js → type: 'ship'
 *   - lab-rats/{name}/api/manifest.js → type: 'lab'
 */
function discoverManifests(rootDir) {
  const manifests = [];

  // Mothership
  const mothershipPath = path.join(rootDir, 'mothership', 'api', 'manifest.js');
  if (fs.existsSync(mothershipPath)) {
    const manifest = loadManifest(mothershipPath, 'mothership', 'mothership');
    if (manifest) manifests.push(manifest);
  }

  // Ships
  const shipsDir = path.join(rootDir, 'ships');
  if (fs.existsSync(shipsDir)) {
    const ships = fs.readdirSync(shipsDir, { withFileTypes: true })
      .filter(d => d.isDirectory());

    for (const ship of ships) {
      const manifestPath = path.join(shipsDir, ship.name, 'api', 'manifest.js');
      if (fs.existsSync(manifestPath)) {
        const manifest = loadManifest(manifestPath, 'ship', ship.name);
        if (manifest) manifests.push(manifest);
      }
    }
  }

  // Lab-rats
  const labDir = path.join(rootDir, 'lab-rats');
  if (fs.existsSync(labDir)) {
    const experiments = fs.readdirSync(labDir, { withFileTypes: true })
      .filter(d => d.isDirectory());

    for (const exp of experiments) {
      const manifestPath = path.join(labDir, exp.name, 'api', 'manifest.js');
      if (fs.existsSync(manifestPath)) {
        const manifest = loadManifest(manifestPath, 'lab', exp.name);
        if (manifest) manifests.push(manifest);
      }
    }
  }

  return manifests;
}

function loadManifest(filePath, type, sourceName) {
  try {
    // Clear require cache for hot-reload support
    delete require.cache[require.resolve(filePath)];
    const manifest = require(filePath);

    // Validate manifest structure
    if (!manifest.name || !manifest.routes || !Array.isArray(manifest.routes)) {
      logger.warn({ filePath }, 'Invalid manifest: missing name or routes array');
      return null;
    }

    return {
      ...manifest,
      _type: type,
      _sourceName: sourceName,
      _filePath: filePath,
      _version: manifest.version || '0.0.0',
      enabled: manifest.enabled !== false,
    };
  } catch (err) {
    logger.error({ err, filePath }, 'Failed to load manifest');
    return null;
  }
}

/**
 * Watch lab-rat manifests for changes and trigger reload callback.
 * Only active in development mode.
 */
function watchLabManifests(rootDir, onReload) {
  let chokidar;
  try {
    chokidar = require('chokidar');
  } catch {
    logger.warn('chokidar not available — lab-rat hot-reload disabled');
    return null;
  }

  const labDir = path.join(rootDir, 'lab-rats');
  if (!fs.existsSync(labDir)) return null;

  const watcher = chokidar.watch(path.join(labDir, '*/api/**/*.js'), {
    ignoreInitial: true,
    awaitWriteFinish: { stabilityThreshold: 300 },
  });

  watcher.on('change', (filePath) => {
    logger.info({ filePath }, '🔄 Lab-rat file changed — reloading');
    // Clear all cached modules under lab-rats/
    Object.keys(require.cache)
      .filter(k => k.includes(labDir))
      .forEach(k => delete require.cache[k]);
    onReload();
  });

  watcher.on('add', (filePath) => {
    logger.info({ filePath }, '➕ Lab-rat file added — reloading');
    onReload();
  });

  watcher.on('unlink', (filePath) => {
    logger.info({ filePath }, '➖ Lab-rat file removed — reloading');
    Object.keys(require.cache)
      .filter(k => k.includes(labDir))
      .forEach(k => delete require.cache[k]);
    onReload();
  });

  logger.info('👀 Watching lab-rats/ for changes (hot-reload enabled)');
  return watcher;
}

module.exports = { discoverManifests, loadManifest, watchLabManifests };
