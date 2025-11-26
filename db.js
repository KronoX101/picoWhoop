import sqlite3 from 'sqlite3';
import path from 'path';
import fs from 'fs';
import bcrypt from 'bcrypt';

const sqlite = sqlite3.verbose();
const DB_FILE = process.env.DB_FILE || path.resolve(process.cwd(), 'activityband.db');
const SAMPLE_RATE_HZ = parseInt(process.env.SAMPLE_RATE_HZ || '10', 10);
const RAW_DATA_RETENTION_DAYS = parseInt(process.env.RAW_DATA_RETENTION_DAYS || '7', 10);
const SALT_ROUNDS = parseInt(process.env.SALT_ROUNDS || '10', 10);

if (!fs.existsSync(path.dirname(DB_FILE))) {
  fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });
}

const db = new sqlite.Database(DB_FILE, (err) => {
  if (err) {
    console.error('[DB] Failed to open database', err);
    throw err;
  }
  console.log(`[DB] Connected to SQLite database at ${DB_FILE}`);
});

const run = (sql, params = []) =>
  new Promise((resolve, reject) => {
    db.run(sql, params, function runCallback(err) {
      if (err) reject(err);
      else resolve(this);
    });
  });

const get = (sql, params = []) =>
  new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) reject(err);
      else resolve(row);
    });
  });

const all = (sql, params = []) =>
  new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) reject(err);
      else resolve(rows);
    });
  });

const seedDemoEntities = async () => {
  const username = process.env.DEMO_USERNAME || 'user';
  const password = process.env.DEMO_PASSWORD || 'pass';
  const email = process.env.DEMO_EMAIL || 'user@example.com';
  const deviceId = process.env.DEMO_DEVICE_ID || 'DEMO-DEVICE-001';
  const deviceName = process.env.DEMO_DEVICE_NAME || 'Demo ActivityBand';

  let user = await get(`SELECT id FROM users WHERE username = ?`, [username]);
  if (!user) {
    const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
    await run(
      `
        INSERT INTO users (username, email, password_hash)
        VALUES (?, ?, ?)
        ON CONFLICT(username) DO NOTHING
      `,
      [username, email, passwordHash]
    );
    user = await get(`SELECT id FROM users WHERE username = ?`, [username]);
    if (user) {
      console.log(`[DB] Seeded demo user "${username}"`);
    }
  }

  const existingDevice = await get(`SELECT id FROM devices WHERE device_id = ?`, [deviceId]);
  if (!existingDevice) {
    await run(
      `
        INSERT INTO devices (device_id, name, user_id)
        VALUES (?, ?, ?)
        ON CONFLICT(device_id) DO UPDATE SET
          name = excluded.name,
          user_id = excluded.user_id
      `,
      [deviceId, deviceName, user.id]
    );
    console.log(`[DB] Seeded demo device "${deviceId}"`);
  }
};

export const initializeDatabase = async () => {
  await run(`
    PRAGMA foreign_keys = ON;
  `);

  await run(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      email TEXT,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  await run(`
    CREATE TABLE IF NOT EXISTS devices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      device_id TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      user_id INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
  `);

  await run(`
    CREATE TABLE IF NOT EXISTS raw_data (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      device_id TEXT NOT NULL,
      timestamp TEXT NOT NULL,
      x REAL NOT NULL,
      y REAL NOT NULL,
      z REAL NOT NULL,
      variance REAL NOT NULL,
      activity_level TEXT NOT NULL,
      FOREIGN KEY (device_id) REFERENCES devices(device_id) ON DELETE CASCADE
    );
  `);

  await run(`
    CREATE TABLE IF NOT EXISTS daily_summary (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      device_id TEXT NOT NULL,
      date TEXT NOT NULL,
      idle_seconds REAL DEFAULT 0,
      light_seconds REAL DEFAULT 0,
      moderate_seconds REAL DEFAULT 0,
      high_seconds REAL DEFAULT 0,
      total_samples INTEGER DEFAULT 0,
      UNIQUE(device_id, date),
      FOREIGN KEY (device_id) REFERENCES devices(device_id) ON DELETE CASCADE
    );
  `);

  await run(`CREATE INDEX IF NOT EXISTS idx_raw_data_device_time ON raw_data (device_id, timestamp);`);
  await run(`CREATE INDEX IF NOT EXISTS idx_summary_device_date ON daily_summary (device_id, date);`);

  await seedDemoEntities();

  console.log('[DB] Schema ensured');
};

const dbReady = initializeDatabase().catch((err) => {
  console.error('[DB] Initialization failed', err);
  throw err;
});

const secondsPerSample = 1 / SAMPLE_RATE_HZ;

export const createUser = async (username, password, email = null) => {
  await dbReady;
  const existing = await get(`SELECT id FROM users WHERE username = ?`, [username]);
  if (existing) {
    throw new Error('Username already exists');
  }

  const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
  const result = await run(
    `INSERT INTO users (username, email, password_hash) VALUES (?, ?, ?)`,
    [username, email, passwordHash]
  );

  return {
    id: result.lastID,
    username,
    email,
  };
};

export const authenticateUser = async (username, password) => {
  await dbReady;
  const user = await get(`SELECT * FROM users WHERE username = ?`, [username]);
  if (!user) {
    throw new Error('Invalid username or password');
  }

  const valid = await bcrypt.compare(password, user.password_hash);
  if (!valid) {
    throw new Error('Invalid username or password');
  }

  return {
    id: user.id,
    username: user.username,
    email: user.email,
  };
};

export const pairDevice = async (deviceId, userId, deviceName) => {
  await dbReady;
  const existingDevice = await get(`SELECT * FROM devices WHERE device_id = ?`, [deviceId]);

  if (existingDevice && existingDevice.user_id !== userId) {
    throw new Error('Device already paired to another user');
  }

  if (existingDevice) {
    await run(`UPDATE devices SET name = ?, user_id = ? WHERE device_id = ?`, [deviceName, userId, deviceId]);
    return {
      device_id: deviceId,
      name: deviceName,
      user_id: userId,
    };
  }

  await run(
    `INSERT INTO devices (device_id, name, user_id) VALUES (?, ?, ?)`,
    [deviceId, deviceName, userId]
  );

  return {
    device_id: deviceId,
    name: deviceName,
    user_id: userId,
  };
};

export const getUserDevices = async (userId) => {
  await dbReady;
  return all(`SELECT device_id, name, created_at FROM devices WHERE user_id = ? ORDER BY created_at DESC`, [userId]);
};

export const insertRawData = async (deviceId, data) => {
  await dbReady;
  const timestamp = data.timestamp || new Date().toISOString();
  await run(
    `
      INSERT INTO raw_data (device_id, timestamp, x, y, z, variance, activity_level)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `,
    [deviceId, timestamp, data.x, data.y, data.z, data.variance, data.activityLevel]
  );
};

export const getLatestReading = async (deviceId) => {
  await dbReady;
  return get(
    `
      SELECT timestamp, x, y, z, variance, activity_level AS activityLevel
      FROM raw_data
      WHERE device_id = ?
      ORDER BY timestamp DESC
      LIMIT 1
    `,
    [deviceId]
  );
};

export const getHistoricalData = async (deviceId, days = RAW_DATA_RETENTION_DAYS) => {
  await dbReady;
  const end = new Date();
  const start = new Date(end.getTime() - days * 24 * 60 * 60 * 1000);

  return all(
    `
      SELECT timestamp, x, y, z, variance, activity_level AS activityLevel
      FROM raw_data
      WHERE device_id = ?
        AND timestamp BETWEEN ? AND ?
      ORDER BY timestamp DESC
    `,
    [deviceId, start.toISOString(), end.toISOString()]
  );
};

export const updateDailySummary = async (deviceId, dateISO) => {
  await dbReady;
  const targetDate = dateISO || new Date().toISOString().split('T')[0];
  const start = new Date(`${targetDate}T00:00:00.000Z`);
  const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);

  const dataPoints = await all(
    `
      SELECT activity_level
      FROM raw_data
      WHERE device_id = ?
        AND timestamp BETWEEN ? AND ?
    `,
    [deviceId, start.toISOString(), end.toISOString()]
  );

  const summary = {
    Idle: 0,
    Light: 0,
    Moderate: 0,
    High: 0,
  };

  dataPoints.forEach(({ activity_level }) => {
    if (summary[activity_level] !== undefined) {
      summary[activity_level] += 1;
    }
  });

  const idleSeconds = summary.Idle * secondsPerSample;
  const lightSeconds = summary.Light * secondsPerSample;
  const moderateSeconds = summary.Moderate * secondsPerSample;
  const highSeconds = summary.High * secondsPerSample;
  const totalSamples = dataPoints.length;

  await run(
    `
      INSERT INTO daily_summary (device_id, date, idle_seconds, light_seconds, moderate_seconds, high_seconds, total_samples)
      VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(device_id, date) DO UPDATE SET
        idle_seconds = excluded.idle_seconds,
        light_seconds = excluded.light_seconds,
        moderate_seconds = excluded.moderate_seconds,
        high_seconds = excluded.high_seconds,
        total_samples = excluded.total_samples
    `,
    [deviceId, targetDate, idleSeconds, lightSeconds, moderateSeconds, highSeconds, totalSamples]
  );

  return {
    idle_seconds: idleSeconds,
    light_seconds: lightSeconds,
    moderate_seconds: moderateSeconds,
    high_seconds: highSeconds,
    total_samples: totalSamples,
  };
};

export const cleanupOldData = async (retentionDays = RAW_DATA_RETENTION_DAYS) => {
  await dbReady;
  const cutoff = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000).toISOString();
  await run(`DELETE FROM raw_data WHERE timestamp < ?`, [cutoff]);
  console.log(`[DB] Removed raw samples older than ${retentionDays} days`);
};

process.on('SIGINT', () => {
  db.close();
});

