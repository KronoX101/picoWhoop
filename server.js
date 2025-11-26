import express from 'express';
import cors from 'cors';
import jwt from 'jsonwebtoken';
import { WebSocketServer } from 'ws';
import http from 'http';
import * as db from './db.js';

// ========================
// CONFIGURATION
// ========================

const PORT = process.env.PORT || 3000;
const WS_PORT = process.env.WS_PORT || 3001;
const JWT_SECRET = process.env.JWT_SECRET || 'activityband-secret-key-change-in-production';
const JWT_EXPIRES_IN = '24h';
const ENABLE_SIMULATION = process.env.ENABLE_SIMULATION !== 'false';
const SIMULATION_DEVICE_ID = process.env.SIMULATION_DEVICE_ID || 'DEMO-DEVICE-001';
const SIMULATION_INTERVAL_MS = parseInt(process.env.SIMULATION_INTERVAL_MS || '1000', 10);

// ========================
// EXPRESS APP SETUP
// ========================

const app = express();

// Middleware
app.use(cors());
app.use(express.json());

// Request logging middleware
app.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.path}`);
  next();
});

// ========================
// AUTHENTICATION MIDDLEWARE
// ========================

/**
 * JWT authentication middleware
 * Verifies token and attaches user info to request
 */
const authenticateToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1]; // Bearer TOKEN

  if (!token) {
    return res.status(401).json({ error: 'Access token required' });
  }

  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) {
      return res.status(403).json({ error: 'Invalid or expired token' });
    }
    req.user = user;
    next();
  });
};

// ========================
// UTILITY FUNCTIONS
// ========================

/**
 * Calculate variance from x, y, z accelerometer values
 * Used for activity classification
 * @param {number} x - X-axis value
 * @param {number} y - Y-axis value
 * @param {number} z - Z-axis value
 * @returns {number} Calculated variance
 */
const calculateVariance = (x, y, z) => {
  const values = [x, y, z];
  const mean = values.reduce((sum, val) => sum + val, 0) / values.length;
  const variance = values.reduce((sum, val) => sum + Math.pow(val - mean, 2), 0) / values.length;
  return variance;
};

/**
 * Classify activity level based on variance
 * @param {number} variance - Calculated variance
 * @returns {string} Activity level (Idle, Light, Moderate, High)
 */
const classifyActivity = (variance) => {
  if (variance < 0.1) return 'Idle';
  if (variance < 0.5) return 'Light';
  if (variance < 2.0) return 'Moderate';
  return 'High';
};

/**
 * Generate realistic sensor data for simulation
 * @param {string} activityType - Optional activity type to simulate
 * @returns {object} Simulated sensor data with x, y, z values
 */
const generateSensorData = (activityType = null) => {
  let baseVariance;
  
  // Generate data based on activity type or random
  if (!activityType) {
    const random = Math.random();
    if (random < 0.4) activityType = 'Idle';
    else if (random < 0.7) activityType = 'Light';
    else if (random < 0.9) activityType = 'Moderate';
    else activityType = 'High';
  }

  // Set base variance range for each activity type
  switch (activityType) {
    case 'Idle':
      baseVariance = 0.05;
      break;
    case 'Light':
      baseVariance = 0.3;
      break;
    case 'Moderate':
      baseVariance = 1.2;
      break;
    case 'High':
      baseVariance = 2.5;
      break;
    default:
      baseVariance = 0.5;
  }

  // Generate sensor values with some randomness
  const x = (Math.random() - 0.5) * baseVariance * 2;
  const y = (Math.random() - 0.5) * baseVariance * 2;
  const z = (Math.random() - 0.5) * baseVariance * 2;

  return { x, y, z };
};

// ========================
// AUTHENTICATION ROUTES
// ========================

/**
 * POST /api/auth/register
 * Register a new user account
 */
app.post('/api/auth/register', async (req, res) => {
  try {
    const { username, password, email } = req.body;

    // Input validation
    if (!username || !password) {
      return res.status(400).json({ error: 'Username and password are required' });
    }

    if (username.length < 3) {
      return res.status(400).json({ error: 'Username must be at least 3 characters' });
    }

    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters' });
    }

    // Create user
    const user = await db.createUser(username, password, email);

    // Generate JWT token
    const token = jwt.sign(
      { id: user.id, username: user.username },
      JWT_SECRET,
      { expiresIn: JWT_EXPIRES_IN }
    );

    res.status(201).json({
      message: 'User registered successfully',
      user: {
        id: user.id,
        username: user.username,
        email: user.email
      },
      token
    });
  } catch (error) {
    console.error('Registration error:', error);
    res.status(400).json({ error: error.message });
  }
});

/**
 * POST /api/auth/login
 * Authenticate user and return JWT token
 */
app.post('/api/auth/login', async (req, res) => {
  try {
    const { username, password } = req.body;

    // Input validation
    if (!username || !password) {
      return res.status(400).json({ error: 'Username and password are required' });
    }

    // Authenticate user
    const user = await db.authenticateUser(username, password);

    // Generate JWT token
    const token = jwt.sign(
      { id: user.id, username: user.username },
      JWT_SECRET,
      { expiresIn: JWT_EXPIRES_IN }
    );

    res.json({
      message: 'Login successful',
      user: {
        id: user.id,
        username: user.username,
        email: user.email
      },
      token
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(401).json({ error: error.message });
  }
});

// ========================
// DEVICE MANAGEMENT ROUTES
// ========================

/**
 * GET /api/devices
 * Get all devices for authenticated user
 */
app.get('/api/devices', authenticateToken, async (req, res) => {
  try {
    const devices = await db.getUserDevices(req.user.id);
    res.json({
      devices,
      count: devices.length
    });
  } catch (error) {
    console.error('Get devices error:', error);
    res.status(500).json({ error: 'Failed to retrieve devices' });
  }
});

/**
 * POST /api/devices/pair
 * Pair a new device to user account
 */
app.post('/api/devices/pair', authenticateToken, async (req, res) => {
  try {
    const { deviceId, deviceName } = req.body;

    // Input validation
    if (!deviceId) {
      return res.status(400).json({ error: 'Device ID is required' });
    }

    const device = await db.pairDevice(
      deviceId,
      req.user.id,
      deviceName || `ActivityBand ${deviceId.substring(0, 8)}`
    );

    res.status(201).json({
      message: 'Device paired successfully',
      device
    });
  } catch (error) {
    console.error('Device pairing error:', error);
    res.status(400).json({ error: error.message });
  }
});

// ========================
// DATA RETRIEVAL ROUTES
// ========================

/**
 * GET /api/data/latest
 * Get latest activity reading for user's device
 */
app.get('/api/data/latest', authenticateToken, async (req, res) => {
  try {
    const { deviceId } = req.query;

    if (!deviceId) {
      return res.status(400).json({ error: 'Device ID is required' });
    }

    // Verify device belongs to user
    const devices = await db.getUserDevices(req.user.id);
    const deviceExists = devices.some(d => d.device_id === deviceId);

    if (!deviceExists) {
      return res.status(403).json({ error: 'Device not found or unauthorized' });
    }

    const latestReading = await db.getLatestReading(deviceId);

    if (!latestReading) {
      return res.status(404).json({ error: 'No data available for this device' });
    }

    res.json({
      device_id: deviceId,
      reading: latestReading
    });
  } catch (error) {
    console.error('Get latest data error:', error);
    res.status(500).json({ error: 'Failed to retrieve latest data' });
  }
});

/**
 * GET /api/data/history
 * Get historical raw data for specified number of days
 */
app.get('/api/data/history', authenticateToken, async (req, res) => {
  try {
    const { deviceId, days = 7 } = req.query;

    if (!deviceId) {
      return res.status(400).json({ error: 'Device ID is required' });
    }

    // Validate days parameter
    const daysInt = parseInt(days);
    if (isNaN(daysInt) || daysInt < 1 || daysInt > 7) {
      return res.status(400).json({ error: 'Days must be between 1 and 7' });
    }

    // Verify device belongs to user
    const devices = await db.getUserDevices(req.user.id);
    const deviceExists = devices.some(d => d.device_id === deviceId);

    if (!deviceExists) {
      return res.status(403).json({ error: 'Device not found or unauthorized' });
    }

    const historicalData = await db.getHistoricalData(deviceId, daysInt);

    res.json({
      device_id: deviceId,
      days: daysInt,
      count: historicalData.length,
      data: historicalData
    });
  } catch (error) {
    console.error('Get history error:', error);
    res.status(500).json({ error: 'Failed to retrieve historical data' });
  }
});

/**
 * GET /api/data/summary
 * Get daily activity summary for a specific date
 */
app.get('/api/data/summary', authenticateToken, async (req, res) => {
  try {
    const { deviceId, date } = req.query;

    if (!deviceId) {
      return res.status(400).json({ error: 'Device ID is required' });
    }

    // Use today's date if not provided
    const summaryDate = date || new Date().toISOString().split('T')[0];

    // Validate date format (YYYY-MM-DD)
    const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
    if (!dateRegex.test(summaryDate)) {
      return res.status(400).json({ error: 'Invalid date format. Use YYYY-MM-DD' });
    }

    // Verify device belongs to user
    const devices = await db.getUserDevices(req.user.id);
    const deviceExists = devices.some(d => d.device_id === deviceId);

    if (!deviceExists) {
      return res.status(403).json({ error: 'Device not found or unauthorized' });
    }

    // Update summary with latest data before retrieving
    const summary = await db.updateDailySummary(deviceId, summaryDate);

    res.json({
      device_id: deviceId,
      date: summaryDate,
      summary
    });
  } catch (error) {
    console.error('Get summary error:', error);
    res.status(500).json({ error: 'Failed to retrieve summary data' });
  }
});

// ========================
// HEALTH CHECK ROUTE
// ========================

app.get('/health', (req, res) => {
  res.json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    uptime: process.uptime()
  });
});

// ========================
// ERROR HANDLING
// ========================

// 404 handler
app.use((req, res) => {
  res.status(404).json({ error: 'Endpoint not found' });
});

// Global error handler
app.use((err, req, res, next) => {
  console.error('Unhandled error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

// ========================
// WEBSOCKET SERVER
// ========================

// Create HTTP server for WebSocket
const server = http.createServer();
const wss = new WebSocketServer({ server });

// Store connected clients with their types
const wsClients = new Map();

const sendWsMessage = (ws, payload) => {
  try {
    ws.send(JSON.stringify(payload));
  } catch (error) {
    console.error('[WebSocket] Failed to send message:', error);
  }
};

const identifyClient = async (clientId, ws, data) => {
  const client = wsClients.get(clientId);
  if (!client) return;

  const clientType = data.clientType || 'unknown';

  if (clientType === 'device') {
    const { deviceId, token } = data;
    if (!deviceId || !token) {
      sendWsMessage(ws, { type: 'error', message: 'Device identification requires deviceId and token' });
      return;
    }

    try {
      const decoded = jwt.verify(token, JWT_SECRET);
      const devices = await db.getUserDevices(decoded.id);
      const ownsDevice = devices.some((device) => device.device_id === deviceId);

      if (!ownsDevice) {
        sendWsMessage(ws, { type: 'error', message: 'Device not paired to authenticated user' });
        return;
      }

      client.type = 'device';
      client.deviceId = deviceId;
      client.userId = decoded.id;

      sendWsMessage(ws, {
        type: 'identified',
        clientType,
        deviceId,
        message: 'Device authenticated successfully'
      });
      console.log(`[WebSocket] Device ${deviceId} authenticated for user ${decoded.id}`);
    } catch (error) {
      console.error('[WebSocket] Device auth failed:', error);
      sendWsMessage(ws, { type: 'error', message: 'Invalid device token' });
    }
  } else {
    client.type = clientType;
    sendWsMessage(ws, {
      type: 'identified',
      clientType,
      message: 'Client type registered successfully'
    });
  }
};

const processDeviceSample = async (clientId, ws, payload) => {
  const client = wsClients.get(clientId);
  if (!client || client.type !== 'device' || !client.deviceId) {
    sendWsMessage(ws, { type: 'error', message: 'Client not authenticated as device' });
    return;
  }

  const { x, y, z, timestamp } = payload;
  if (![x, y, z].every((value) => typeof value === 'number' && Number.isFinite(value))) {
    sendWsMessage(ws, { type: 'error', message: 'Invalid sensor payload: numeric x, y, z required' });
    return;
  }

  const sampleTimestamp = timestamp || new Date().toISOString();

  const variance = calculateVariance(x, y, z);
  const activityLevel = classifyActivity(variance);

  const dataPacket = {
    timestamp: sampleTimestamp,
    x: parseFloat(x.toFixed(4)),
    y: parseFloat(y.toFixed(4)),
    z: parseFloat(z.toFixed(4)),
    variance: parseFloat(variance.toFixed(4)),
    activityLevel
  };

  try {
    await db.insertRawData(client.deviceId, dataPacket);
    broadcastSensorData(client.deviceId, dataPacket);
    sendWsMessage(ws, { type: 'ack', message: 'Sample stored', activityLevel });
  } catch (error) {
    console.error('[WebSocket] Failed to store device sample:', error);
    sendWsMessage(ws, { type: 'error', message: 'Failed to store sample' });
  }
};

wss.on('connection', (ws, req) => {
  const clientId = Math.random().toString(36).substring(7);
  console.log(`[WebSocket] New connection: ${clientId}`);

  // Store client
  wsClients.set(clientId, {
    socket: ws,
    type: 'unknown',
    connectedAt: new Date()
  });

  // Send welcome message
  ws.send(JSON.stringify({
    type: 'welcome',
    message: 'Connected to ActivityBand WebSocket server',
    clientId
  }));

  // Handle incoming messages
  ws.on('message', async (message) => {
    try {
      const data = JSON.parse(message);

      if (data.type === 'identify') {
        await identifyClient(clientId, ws, data);
      } else if (data.type === 'sensor_sample') {
        await processDeviceSample(clientId, ws, data);
      } else {
        sendWsMessage(ws, { type: 'error', message: 'Unknown message type' });
      }
    } catch (error) {
      console.error('[WebSocket] Error parsing message:', error);
      sendWsMessage(ws, {
        type: 'error',
        message: 'Invalid message format'
      });
    }
  });

  // Handle disconnection
  ws.on('close', () => {
    console.log(`[WebSocket] Client disconnected: ${clientId}`);
    wsClients.delete(clientId);
  });

  // Handle errors
  ws.on('error', (error) => {
    console.error(`[WebSocket] Error for client ${clientId}:`, error);
  });
});

/**
 * Broadcast sensor data to all connected WebSocket clients
 * @param {object} data - Sensor data to broadcast
 */
const broadcastSensorData = (deviceId, data) => {
  const message = JSON.stringify({
    type: 'sensor_update',
    deviceId,
    data,
    timestamp: new Date().toISOString()
  });

  let broadcastCount = 0;
  wsClients.forEach((client, clientId) => {
    if (client.socket.readyState === 1) { // 1 = OPEN
      client.socket.send(message);
      broadcastCount++;
    }
  });

  if (broadcastCount > 0) {
    console.log(`[WebSocket] Broadcasted to ${broadcastCount} clients - Activity: ${data.activityLevel}`);
  }
};

/**
 * Simulate real-time sensor data generation
 * Generates data every 1 second with realistic activity patterns
 */
const startDataSimulation = () => {
  console.log('[Simulation] Starting real-time data simulation...');

  setInterval(async () => {
    try {
      // Generate sensor data
      const sensorData = generateSensorData();
      
      // Calculate variance and classify activity
      const variance = calculateVariance(sensorData.x, sensorData.y, sensorData.z);
      const activityLevel = classifyActivity(variance);

      // Prepare complete data packet
      const dataPacket = {
        timestamp: new Date().toISOString(),
        x: parseFloat(sensorData.x.toFixed(4)),
        y: parseFloat(sensorData.y.toFixed(4)),
        z: parseFloat(sensorData.z.toFixed(4)),
        variance: parseFloat(variance.toFixed(4)),
        activityLevel
      };

      // Store in database
      await db.insertRawData(SIMULATION_DEVICE_ID, dataPacket);

      // Broadcast to all connected WebSocket clients
      broadcastSensorData(SIMULATION_DEVICE_ID, dataPacket);

    } catch (error) {
      console.error('[Simulation] Error generating data:', error);
    }
  }, SIMULATION_INTERVAL_MS);
};

// ========================
// SERVER STARTUP
// ========================

/**
 * Start Express server
 */
app.listen(PORT, () => {
  console.log('\n========================================');
  console.log('  ActivityBand IoT Server Started');
  console.log('========================================');
  console.log(`✓ HTTP Server: http://localhost:${PORT}`);
  console.log(`✓ API Endpoints: http://localhost:${PORT}/api`);
  console.log(`✓ Health Check: http://localhost:${PORT}/health`);
});

/**
 * Start WebSocket server
 */
server.listen(WS_PORT, () => {
  console.log(`✓ WebSocket Server: ws://localhost:${WS_PORT}/ws`);
  console.log('========================================\n');
  
  if (ENABLE_SIMULATION) {
    // Start data simulation after WebSocket server is ready
    startDataSimulation();
  } else {
    console.log('[Simulation] Disabled via ENABLE_SIMULATION=false');
  }
});

/**
 * Schedule daily cleanup of old raw data (runs at 2 AM daily)
 */
setInterval(async () => {
  const now = new Date();
  if (now.getHours() === 2 && now.getMinutes() === 0) {
    console.log('[Maintenance] Running scheduled data cleanup...');
    try {
      await db.cleanupOldData(7);
    } catch (error) {
      console.error('[Maintenance] Cleanup failed:', error);
    }
  }
}, 60000); // Check every minute

/**
 * Graceful shutdown handler
 */
process.on('SIGINT', () => {
  console.log('\n[Shutdown] Gracefully shutting down...');
  
  // Close WebSocket connections
  wsClients.forEach((client, clientId) => {
    client.socket.close();
  });
  
  server.close(() => {
    console.log('[Shutdown] WebSocket server closed');
    process.exit(0);
  });
});

export default app;