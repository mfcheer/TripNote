import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const CURRENT_VERSION = 14;

const DEFAULT_SETTINGS = {
  amapJsKey: '',
  mapDisplayProvider: 'osm',
  mapRouteMode: 'direct',
  agentServiceUrl: '',
  agentAccessToken: '',
};

function normalizeSettings(raw) {
  return {
    amapJsKey: typeof raw?.amapJsKey === 'string' ? raw.amapJsKey : '',
    mapDisplayProvider: raw?.mapDisplayProvider === 'amap' ? 'amap' : 'osm',
    mapRouteMode: raw?.mapRouteMode === 'walking' ? 'walking' : 'direct',
    agentServiceUrl: typeof raw?.agentServiceUrl === 'string' ? raw.agentServiceUrl : '',
    agentAccessToken: typeof raw?.agentAccessToken === 'string' ? raw.agentAccessToken : '',
  };
}

function normalizeConversations(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  return raw;
}

export function createTripNoteStore(dbPath) {
  const dir = path.dirname(dbPath);
  fs.mkdirSync(dir, { recursive: true });

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec(`
    CREATE TABLE IF NOT EXISTS meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS trips (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      search_region TEXT,
      total_budget REAL NOT NULL DEFAULT 0,
      days_count INTEGER NOT NULL DEFAULT 0,
      data TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS deleted_trips (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      deleted_at TEXT NOT NULL,
      data TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0
    );
  `);

  function runInTransaction(fn) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = fn();
      db.exec('COMMIT');
      return result;
    } catch (err) {
      try {
        db.exec('ROLLBACK');
      } catch {
        // Ignore rollback failure
      }
      throw err;
    }
  }

  function getMetaValue(key) {
    const row = db.prepare('SELECT value FROM meta WHERE key = ?').get(key);
    return row ? row.value : null;
  }

  function setMetaValue(key, value) {
    db.prepare('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)').run(key, value);
  }

  function getState() {
    const initialized = getMetaValue('initialized') === '1';
    const updatedAt = getMetaValue('updatedAt');

    if (!initialized) {
      return {
        initialized: false,
        version: CURRENT_VERSION,
        updatedAt,
        dbPath,
        state: null,
      };
    }

    const tripRows = db
      .prepare('SELECT data FROM trips ORDER BY sort_order ASC, rowid ASC')
      .all();
    const deletedRows = db
      .prepare('SELECT data, deleted_at FROM deleted_trips ORDER BY sort_order ASC, rowid ASC')
      .all();

    const trips = [];
    for (const row of tripRows) {
      try {
        trips.push(JSON.parse(row.data));
      } catch {
        // Skip malformed row
      }
    }

    const deletedTrips = [];
    for (const row of deletedRows) {
      try {
        deletedTrips.push({
          trip: JSON.parse(row.data),
          deletedAt: row.deleted_at,
        });
      } catch {
        // Skip malformed row
      }
    }

    let settings = DEFAULT_SETTINGS;
    const rawSettings = getMetaValue('settings');
    if (rawSettings) {
      try {
        settings = normalizeSettings(JSON.parse(rawSettings));
      } catch {
        settings = DEFAULT_SETTINGS;
      }
    }

    let agentConversations = {};
    const rawConversations = getMetaValue('agentConversations');
    if (rawConversations) {
      try {
        agentConversations = normalizeConversations(JSON.parse(rawConversations));
      } catch {
        agentConversations = {};
      }
    }

    const activeTripId = getMetaValue('activeTripId') || trips[0]?.id || '';

    return {
      initialized: true,
      version: CURRENT_VERSION,
      updatedAt,
      dbPath,
      state: {
        trips,
        deletedTrips,
        activeTripId,
        ...settings,
        agentConversations,
      },
    };
  }

  function replaceState(nextState) {
    const trips = Array.isArray(nextState?.trips) ? nextState.trips : [];
    const deletedTrips = Array.isArray(nextState?.deletedTrips) ? nextState.deletedTrips : [];
    const settings = normalizeSettings(nextState);
    const agentConversations = normalizeConversations(nextState?.agentConversations);
    const activeTripId =
      typeof nextState?.activeTripId === 'string' && nextState.activeTripId
        ? nextState.activeTripId
        : trips[0]?.id || '';
    const now = new Date().toISOString();

    runInTransaction(() => {
      db.exec('DELETE FROM trips');
      db.exec('DELETE FROM deleted_trips');

      const insertTrip = db.prepare(`
        INSERT INTO trips (
          id, name, search_region, total_budget, days_count, data, sort_order, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `);

      trips.forEach((trip, idx) => {
        if (!trip || typeof trip !== 'object' || typeof trip.id !== 'string' || !trip.id) return;
        insertTrip.run(
          trip.id,
          typeof trip.name === 'string' ? trip.name : '未命名旅程',
          typeof trip.searchRegion === 'string' ? trip.searchRegion : null,
          Number.isFinite(trip.totalBudget) ? Number(trip.totalBudget) : 0,
          Array.isArray(trip.days) ? trip.days.length : Number(trip.daysCount || 0),
          JSON.stringify(trip),
          idx,
          now,
        );
      });

      const insertDeleted = db.prepare(`
        INSERT INTO deleted_trips (id, name, deleted_at, data, sort_order)
        VALUES (?, ?, ?, ?, ?)
      `);

      deletedTrips.forEach((entry, idx) => {
        const trip = entry?.trip;
        if (!trip || typeof trip !== 'object' || typeof trip.id !== 'string' || !trip.id) return;
        insertDeleted.run(
          trip.id,
          typeof trip.name === 'string' ? trip.name : '未命名旅程',
          typeof entry.deletedAt === 'string' ? entry.deletedAt : now,
          JSON.stringify(trip),
          idx,
        );
      });

      setMetaValue('initialized', '1');
      setMetaValue('version', String(CURRENT_VERSION));
      setMetaValue('activeTripId', activeTripId);
      setMetaValue('settings', JSON.stringify(settings));
      setMetaValue('agentConversations', JSON.stringify(agentConversations));
      setMetaValue('updatedAt', now);
    });

    return getState();
  }

  function close() {
    db.close();
  }

  return {
    dbPath,
    getState,
    replaceState,
    close,
  };
}
