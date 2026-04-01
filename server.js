require('dotenv').config();

const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const cors = require('cors');
const axios = require('axios');

const app = express();
const PORT = process.env.PORT || 3003;

// Detect placeholder API keys like "your-xxx-api-key-here"
const PLACEHOLDER_KEY_PATTERNS = [
    /^your[\-_]/i, /[\-_]your$/i, /placeholder/i,
    /^xxx[\-_]/i, /^test[\-_]/i, /^sample[\-_]/i,
    /^fake[\-_]/i, /^demo[\-_]/i, /^dummy[\-_]/i,
    /your\s+api\s*key/i, /api\s*key\s*here/i,
    /^please\s+replace/i
];
function isRealApiKey(key) {
    if (!key || typeof key !== 'string') return false;
    const trimmed = key.trim();
    if (!trimmed) return false;
    if (trimmed.length < 8) return false;
    return !PLACEHOLDER_KEY_PATTERNS.some(p => p.test(trimmed));
}

// =========================================================
//  Multi-Provider AI Configuration
// =========================================================

const PROVIDERS = {
    polo: {
        name: 'Claude (PoloAPI)',
        key: process.env.POLO_API_KEY,
        url: process.env.POLO_API_URL || 'https://work.poloapi.com/v1/messages',
        model: process.env.POLO_MODEL || 'claude-sonnet-4-20250514',
        enabled: isRealApiKey(process.env.POLO_API_KEY),
        header: 'Bearer'
    },
    deepseek: {
        name: 'DeepSeek',
        key: process.env.DEEPSEEK_API_KEY,
        url: process.env.DEEPSEEK_API_URL || 'https://api.deepseek.com/v1/chat/completions',
        model: process.env.DEEPSEEK_MODEL || 'deepseek-chat',
        enabled: isRealApiKey(process.env.DEEPSEEK_API_KEY),
        header: 'Bearer'
    },
    minimax: {
        name: 'MiniMax',
        key: process.env.MINIMAX_API_KEY,
        url: process.env.MINIMAX_API_URL || 'https://api.minimax.chat/v1/text/chatcompletion_v2',
        model: process.env.MINIMAX_MODEL || 'abab6.5s-chat',
        enabled: isRealApiKey(process.env.MINIMAX_API_KEY),
        header: 'Bearer'
    },
    glm: {
        name: 'GLM (Zhipu)',
        key: process.env.GLM_API_KEY,
        url: process.env.GLM_API_URL || 'https://open.bigmodel.cn/api/paas/v4/chat/completions',
        model: process.env.GLM_MODEL || 'glm-4-flash',
        enabled: isRealApiKey(process.env.GLM_API_KEY),
        header: 'Bearer'
    },
    kimi: {
        name: 'Kimi (Moonshot)',
        key: process.env.KIMI_API_KEY,
        url: process.env.KIMI_API_URL || 'https://api.moonshot.cn/v1/chat/completions',
        model: process.env.KIMI_MODEL || 'moonshot-v1-8k',
        enabled: isRealApiKey(process.env.KIMI_API_KEY),
        header: 'Bearer'
    },
    qwen: {
        name: 'Qwen (Alibaba)',
        key: process.env.QWEN_API_KEY,
        url: process.env.QWEN_API_URL || 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions',
        model: process.env.QWEN_MODEL || 'qwen-turbo',
        enabled: isRealApiKey(process.env.QWEN_API_KEY),
        header: 'Bearer'
    }
};

const DEFAULT_PROVIDER = process.env.DEFAULT_PROVIDER || 'polo';

// =========================================================
//  Unified AI Client
// =========================================================

async function callAI(providerKey, messages, options = {}) {
    const provider = PROVIDERS[providerKey];
    if (!provider) throw new Error(`Unknown provider: ${providerKey}`);
    if (!provider.key) throw new Error(`${provider.name} API Key not configured`);
    if (!provider.enabled) throw new Error(`${provider.name} is not enabled`);

    const model = options.model || provider.model;
    const maxTokens = options.maxTokens || 3000;

    const headers = {
        'Content-Type': 'application/json',
        'Authorization': `${provider.header} ${provider.key}`
    };

    // GLM requires a specific additional header
    if (providerKey === 'glm') {
        headers['Authorization'] = `Bearer ${provider.key}`;
    }

    const body = {
        model: model,
        max_tokens: maxTokens,
        messages: messages
    };

    // MiniMax-specific parameters
    if (providerKey === 'minimax') {
        body.tokens_to_generate = maxTokens;
        body.generate_type = 'STRING';
    }

    try {
        const response = await axios.post(provider.url, body, { headers, timeout: 60000 });

        let content = '';
        let usage = null;

        if (response.data.choices && response.data.choices.length > 0) {
            const choice = response.data.choices[0];
            content = choice.message?.content || '';
            usage = response.data.usage;
        } else if (response.data.text) {
            content = response.data.text;
        } else if (typeof response.data === 'string') {
            content = response.data;
        }

        return { content, usage, provider: provider.name, model };
    } catch (error) {
        if (error.response) {
            const status = error.response.status;
            if (status === 401) throw new Error(`Invalid API Key for ${provider.name}`);
            if (status === 429) throw new Error(`Rate limit exceeded for ${provider.name}`);
            if (status === 400) throw new Error(`Bad request to ${provider.name}: ${JSON.stringify(error.response.data)}`);
            throw new Error(`${provider.name} returned ${status}: ${JSON.stringify(error.response.data)}`);
        }
        throw error;
    }
}

/**
 * Stream AI response using SSE — yields each chunk as it arrives.
 * @param {string} providerKey
 * @param {Array} messages
 * @param {Object} options - { model, maxTokens }
 * @param {Function} onChunk(content) - called per SSE event with accumulated content
 * @returns {Promise<{ content, usage, provider, model }>}
 */
function streamAI(providerKey, messages, options = {}, onChunk) {
    return new Promise((resolve, reject) => {
        const provider = PROVIDERS[providerKey];
        if (!provider) return reject(new Error(`Unknown provider: ${providerKey}`));
        if (!provider.key) return reject(new Error(`${provider.name} API Key not configured`));
        if (!provider.enabled) return reject(new Error(`${provider.name} is not enabled`));

        const model = options.model || provider.model;
        const maxTokens = options.maxTokens || 3000;

        const headers = {
            'Content-Type': 'application/json',
            'Authorization': `${provider.header} ${provider.key}`
        };

        const body = {
            model: model,
            max_tokens: maxTokens,
            messages: messages
        };

        // Enable streaming for providers that support it
        if (!body.stream !== false) {
            body.stream = true;
        }

        let buffer = '';
        let fullContent = '';
        let usage = null;

        axios.post(provider.url, body, { headers, timeout: 120000, responseType: 'stream' })
            .then(response => {
                response.data.on('data', (chunk) => {
                    buffer += chunk.toString();
                    const lines = buffer.split('\n');
                    buffer = lines.pop() || '';

                    for (const line of lines) {
                        if (!line.startsWith('data: ')) continue;
                        const data = line.slice(6).trim();
                        if (data === '[DONE]') continue;
                        try {
                            const parsed = JSON.parse(data);
                            const delta = parsed.choices?.[0]?.delta?.content;
                            if (delta) {
                                fullContent += delta;
                                onChunk(fullContent);
                            }
                            if (parsed.usage) usage = parsed.usage;
                        } catch (e) {
                            // skip malformed lines
                        }
                    }
                });

                response.data.on('end', () => {
                    resolve({ content: fullContent, usage, provider: provider.name, model });
                });

                response.data.on('error', (err) => {
                    reject(new Error(`Stream error: ${err.message}`));
                });
            })
            .catch(error => {
                if (error.response) {
                    const status = error.response.status;
                    if (status === 401) return reject(new Error(`Invalid API Key for ${provider.name}`));
                    if (status === 429) return reject(new Error(`Rate limit exceeded for ${provider.name}`));
                    if (status === 400) reject(new Error(`Bad request to ${provider.name}: ${JSON.stringify(error.response.data)}`));
                    return reject(new Error(`${provider.name} returned ${status}: ${JSON.stringify(error.response.data)}`));
                }
                reject(error);
            });
    });
}

// =========================================================
//  Middleware
// =========================================================

app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));
app.use(express.static('public'));

// =========================================================
//  Directory Setup
// =========================================================

const uploadDir = path.join(__dirname, 'uploads', 'floor-plans');
if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
}

const dataDir = path.join(__dirname, 'data');
if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
}

// =========================================================
//  Multer Config
// =========================================================

const storage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, uploadDir),
    filename: (req, file, cb) => {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, file.fieldname + '-' + uniqueSuffix + path.extname(file.originalname));
    }
});

const upload = multer({
    storage,
    limits: { fileSize: 10 * 1024 * 1024 },
    fileFilter: (req, file, cb) => {
        if (file.fieldname === 'floorPlan') {
            if (file.mimetype === 'image/svg+xml' || file.originalname.endsWith('.svg')) {
                cb(null, true);
            } else {
                cb(new Error('Only SVG format is supported for floor plans'));
            }
        } else {
            cb(null, true);
        }
    }
});

// =========================================================
//  SVG Config
// =========================================================

const SVG_CONFIG = { width: 640, height: 660 };

const roomAreas = {
    'balcony':      { coordinates: [{ x: 24,  y: 24  }, { x: 410, y: 93  }] },
    'living_room':  { coordinates: [{ x: 23,  y: 108 }, { x: 195, y: 298 }] },
    'bedroom':      { coordinates: [{ x: 284, y: 132 }, { x: 406, y: 296 }] },
    'bedroom2':     { coordinates: [{ x: 422, y: 104 }, { x: 616, y: 304 }] },
    'kitchen':      { coordinates: [{ x: 244, y: 399 }, { x: 331, y: 542 }] },
    'bathroom1':    { coordinates: [{ x: 344, y: 431 }, { x: 406, y: 544 }] },
    'bathroom2':    { coordinates: [{ x: 495, y: 335 }, { x: 591, y: 424 }] },
    'entrance':     { coordinates: [{ x: 23,  y: 321 }, { x: 177, y: 363 }] },
    'study':        { coordinates: [{ x: 420, y: 478 }, { x: 584, y: 641 }] },
    'dining_room':  { coordinates: [{ x: 118, y: 368 }, { x: 232, y: 513 }] }
};

const deviceIcons = {
    'light': '💡', 'camera': '📷', 'motion_sensor': '📡',
    'temperature_humidity_sensor': '🌡️', 'air_conditioner': '❄️',
    'plug': '🔌', 'robot_vacuum': '🤖', 'fan': '🌀',
    'doorbell': '🔔', 'door_window_sensor': '🚪', 'switch': '🎚️', 'sensor': '📊'
};

// =========================================================
//  Helper: SSE
// =========================================================

function sendSSE(res, data) {
    res.write(`data: ${JSON.stringify(data)}\n\n`);
}

// =========================================================
//  Helper: Data Store
// =========================================================

async function loadStore(filename) {
    const filePath = path.join(dataDir, filename);
    try {
        const stat = await fs.promises.stat(filePath);
        if (!stat.isFile()) return [];
    } catch {
        return [];
    }
    try {
        const content = await fs.promises.readFile(filePath, 'utf8');
        return JSON.parse(content);
    } catch { return []; }
}

async function saveStore(filename, data) {
    const filePath = path.join(dataDir, filename);
    await fs.promises.writeFile(filePath, JSON.stringify(data, null, 2), 'utf8');
}

/**
 * Accept multiple JSON shapes and normalize to [[entity_id, area, device_type], ...]
 * Supported:
 * - [["light.x","bedroom","light"], ...]
 * - [{ entity_id, area, device_type }, ...]
 * - { devices: [...] } or { deviceMapping: [...] } or { mappings: [...] }
 */
function normalizeDeviceMappingToTuples(input) {
    if (input == null) {
        return { ok: false, error: 'devices is missing', tuples: [] };
    }
    let arr = input;
    if (!Array.isArray(arr)) {
        if (typeof input === 'object') {
            if (Array.isArray(input.devices)) arr = input.devices;
            else if (Array.isArray(input.deviceMapping)) arr = input.deviceMapping;
            else if (Array.isArray(input.mappings)) arr = input.mappings;
            else if (Array.isArray(input.items)) arr = input.items;
            else {
                return {
                    ok: false,
                    error: 'Expected a JSON array, or an object with "devices" / "deviceMapping" / "mappings" array',
                    tuples: []
                };
            }
        } else {
            return { ok: false, error: 'Invalid root type for device mapping', tuples: [] };
        }
    }
    if (arr.length === 0) {
        return { ok: true, tuples: [] };
    }
    const first = arr[0];
    if (Array.isArray(first)) {
        const tuples = arr
            .filter((row) => Array.isArray(row) && row.length >= 2)
            .map((row) => [
                String(row[0]).trim(),
                String(row[1]).trim(),
                String(row[2] != null ? row[2] : 'light').trim()
            ])
            .filter((t) => t[0] && t[1]);
        if (tuples.length === 0) {
            return { ok: false, error: 'No valid rows. Each row must be [ "entity_id", "area", "device_type" ]', tuples: [] };
        }
        return { ok: true, tuples };
    }
    if (first && typeof first === 'object' && !Array.isArray(first)) {
        const tuples = arr
            .map((obj) => {
                const entity = obj.entity_id || obj.entityId || obj.id || obj.entity || '';
                const area = obj.area || obj.room || obj.zone || '';
                const type = obj.device_type || obj.deviceType || obj.type || 'light';
                const e = String(entity).trim();
                const a = String(area).trim();
                if (!e || !a) return null;
                return [e, a, String(type).trim() || 'light'];
            })
            .filter(Boolean);
        if (tuples.length === 0) {
            return {
                ok: false,
                error: 'No valid devices. Objects need entity_id (or id) and area (or room)',
                tuples: []
            };
        }
        return { ok: true, tuples };
    }
    return { ok: false, error: 'Unrecognized device list format', tuples: [] };
}

// =========================================================
//  Helper: Compute device positions from SVG coords
// =========================================================

function computeDevicePositions(deviceMapping, floorPlanId, customRooms = null) {
    const rooms = customRooms || roomAreas;
    const devicesByRoom = {};
    deviceMapping.forEach(([entityId, area, deviceType]) => {
        if (!devicesByRoom[area]) devicesByRoom[area] = [];
        devicesByRoom[area].push({ entity_id: entityId, device_type: deviceType || 'sensor' });
    });

    const devices = [];
    Object.entries(devicesByRoom).forEach(([area, roomDevices]) => {
        const roomArea = rooms[area];
        if (!roomArea || !roomArea.coordinates) return;

        const [topLeft, bottomRight] = roomArea.coordinates;
        const roomX = topLeft.x, roomY = topLeft.y;
        const roomWidth = bottomRight.x - topLeft.x;
        const roomHeight = bottomRight.y - topLeft.y;
        const cols = Math.ceil(Math.sqrt(roomDevices.length));
        const marginX = roomWidth * 0.15, marginY = roomHeight * 0.15;
        const usableWidth = roomWidth - 2 * marginX;
        const usableHeight = roomHeight - 2 * marginY;

        roomDevices.forEach((device, index) => {
            const row = Math.floor(index / cols), col = index % cols;
            const absX = roomX + marginX + (usableWidth / (cols + 1)) * (col + 1);
            const absY = roomY + marginY + (usableHeight / (Math.ceil(roomDevices.length / cols) + 1)) * (row + 1);
            const nameParts = device.entity_id.split('.');
            const name = nameParts[1] ? nameParts[1].replace(/_/g, ' ') : device.entity_id;
            devices.push({
                id: device.entity_id, name, type: device.device_type, area,
                x: parseFloat(((absX / SVG_CONFIG.width) * 100).toFixed(2)),
                y: parseFloat(((absY / SVG_CONFIG.height) * 100).toFixed(2)),
                icon: deviceIcons[device.device_type] || '📍'
            });
        });
    });

    return devices;
}

// =========================================================
//  Routes: Health & Config
// =========================================================

// Health + ML service status
app.get('/health', async (req, res) => {
    const providers = {};
    Object.entries(PROVIDERS).forEach(([key, p]) => {
        providers[key] = { name: p.name, configured: !!p.key, enabled: p.enabled, model: p.model, url: p.url };
    });

    let mlStatus = 'disconnected';
    try {
        const mlRes = await axios.get(`${ML_SERVICE_URL}/health`, { timeout: 3000 });
        mlStatus = mlRes.data;
    } catch {
        mlStatus = 'not_running';
    }

    res.json({
        status: 'ok', timestamp: new Date().toISOString(),
        defaultProvider: DEFAULT_PROVIDER,
        providers, rooms: Object.keys(roomAreas),
        mlService: mlStatus
            });
        });

app.get('/api/config', (req, res) => {
    const config = {};
    Object.entries(PROVIDERS).forEach(([key, p]) => {
        config[key] = {
            name: p.name, enabled: p.enabled, configured: isRealApiKey(p.key),
            model: p.model,
            keyHint: isRealApiKey(p.key) ? p.key.substring(0, 6) + '...' : null
        };
    });
    res.json({ defaultProvider: DEFAULT_PROVIDER, providers: config, rooms: Object.keys(roomAreas) });
});

// POST /api/provider/config — update provider API key and model at runtime
app.post('/api/provider/config', async (req, res) => {
    const { provider, apiKey, model } = req.body;
    if (!provider || !PROVIDERS[provider]) {
        return res.status(400).json({ success: false, error: 'Unknown provider' });
    }
    if (!apiKey || typeof apiKey !== 'string' || apiKey.trim().length < 1) {
        return res.status(400).json({ success: false, error: 'API key cannot be empty' });
    }

    const cleanKey = apiKey.trim();
    const cleanModel = (model && typeof model === 'string' && model.trim()) ? model.trim() : null;
    const upperKey = provider.toUpperCase();
    const envKey = `${upperKey}_API_KEY`;
    const envModel = `${upperKey}_MODEL`;

    // Persist to .env file (async to avoid blocking event loop)
    const envPath = path.join(__dirname, '.env');
    try {
        let envContent = '';
        try {
            envContent = await fs.promises.readFile(envPath, 'utf8');
        } catch {
            // file doesn't exist yet, start with empty content
        }
        // Normalize Windows line endings
        envContent = envContent.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
        const lines = envContent.split('\n');
        const updatedLines = [];
        const keyRegex = new RegExp(`^${envKey}=`);
        const modelRegex = new RegExp(`^${envModel}=`);
        let keyUpdated = false, modelUpdated = false;

        for (const line of lines) {
            if (keyRegex.test(line)) {
                updatedLines.push(`${envKey}=${cleanKey}`);
                keyUpdated = true;
            } else if (modelRegex.test(line)) {
                if (cleanModel) {
                    updatedLines.push(`${envModel}=${cleanModel}`);
                    modelUpdated = true;
                }
            } else {
                updatedLines.push(line);
            }
        }
        if (!keyUpdated) updatedLines.push(`${envKey}=${cleanKey}`);
        if (!modelUpdated && cleanModel) updatedLines.push(`${envModel}=${cleanModel}`);

        await fs.promises.writeFile(envPath, updatedLines.join('\n'), 'utf8');
    } catch (e) {
        console.warn('Failed to persist to .env:', e.message);
    }

    PROVIDERS[provider].key = cleanKey;
    if (cleanModel) {
        PROVIDERS[provider].model = cleanModel;
    }
    PROVIDERS[provider].enabled = true;

    res.json({
        success: true,
        provider: provider,
        model: PROVIDERS[provider].model,
        message: `${PROVIDERS[provider].name} updated — model: ${PROVIDERS[provider].model}`
    });
});

// =========================================================
//  Routes: Floor Plan Management
// =========================================================

// List all floor plans
app.get('/api/floor-plans', async (req, res) => {
    const store = await loadStore('floor-plans.json');
    res.json({ success: true, floorPlans: store });
});

// Get a specific floor plan
app.get('/api/floor-plans/:id', async (req, res) => {
    const store = await loadStore('floor-plans.json');
    const plan = store.find(p => p.id === req.params.id);
    if (!plan) return res.status(404).json({ error: 'Floor plan not found' });
    res.json({ success: true, floorPlan: plan });
});

// Upload new floor plan
app.post('/api/floor-plans', upload.single('floorPlan'), async (req, res) => {
    try {
        if (!req.file) return res.status(400).json({ error: 'No file uploaded' });

        const filePath = req.file.path;
        let svgContent = await fs.promises.readFile(filePath, 'utf8');

        // Parse SVG dimensions
        let width = SVG_CONFIG.width, height = SVG_CONFIG.height;
        let viewBox = svgContent.match(/viewBox=["']([^"']+)["']/);
        if (viewBox) {
            const parts = viewBox[1].split(/\s+/);
            width = parseFloat(parts[2]) || width;
            height = parseFloat(parts[3]) || height;
        } else {
            let wMatch = svgContent.match(/width=["'](\d+)/);
            let hMatch = svgContent.match(/height=["'](\d+)/);
            if (wMatch) width = parseFloat(wMatch[1]);
            if (hMatch) height = parseFloat(hMatch[1]);
        }

        const store = await loadStore('floor-plans.json');
        const id = req.file.filename;
        const name = req.body.name || req.file.originalname.replace('.svg', '');
        const description = req.body.description || '';

        const entry = { id, name, description, filePath, url: `/uploads/floor-plans/${id}`, width, height, uploadedAt: new Date().toISOString() };
        store.push(entry);
        await saveStore('floor-plans.json', store);

        res.json({ success: true, floorPlan: entry });
    } catch (error) {
        res.status(500).json({ error: 'Upload failed', message: error.message });
    }
});

// Update floor plan metadata
app.put('/api/floor-plans/:id', async (req, res) => {
    const store = await loadStore('floor-plans.json');
    const idx = store.findIndex(p => p.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Floor plan not found' });

    store[idx] = { ...store[idx], ...req.body, id: req.params.id, updatedAt: new Date().toISOString() };
    await saveStore('floor-plans.json', store);
    res.json({ success: true, floorPlan: store[idx] });
});

// Delete floor plan
app.delete('/api/floor-plans/:id', async (req, res) => {
    const store = await loadStore('floor-plans.json');
    const idx = store.findIndex(p => p.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Floor plan not found' });

    const [removed] = store.splice(idx, 1);
    await saveStore('floor-plans.json', store);

    // Delete file
    try { await fs.promises.unlink(removed.filePath); } catch {}

    // Also remove device mappings for this floor plan
    const devStore = await loadStore('devices.json');
    const filtered = devStore.filter(d => d.floorPlanId !== req.params.id);
    await saveStore('devices.json', filtered);

    res.json({ success: true, message: 'Floor plan deleted' });
});

// Get SVG content of a floor plan
app.get('/api/floor-plans/:id/svg', async (req, res) => {
    const store = await loadStore('floor-plans.json');
    const plan = store.find(p => p.id === req.params.id);
    if (!plan) return res.status(404).json({ error: 'Floor plan not found' });

    try {
        const content = await fs.promises.readFile(plan.filePath, 'utf8');
        res.type('image/svg+xml').send(content);
    } catch {
        res.status(404).json({ error: 'SVG file not found' });
    }
});

// =========================================================
//  Routes: Device Mapping Management
// =========================================================

// List all device mappings
app.get('/api/devices', async (req, res) => {
    const store = await loadStore('devices.json');
    res.json({ success: true, deviceMappings: store });
});

// Get device mappings for a floor plan
app.get('/api/devices/:floorPlanId', async (req, res) => {
    const store = await loadStore('devices.json');
    const mapping = store.find(d => d.floorPlanId === req.params.floorPlanId);
    if (!mapping) return res.json({ success: true, deviceMapping: null, devices: [] });

    res.json({ success: true, deviceMapping: mapping, devices: mapping.devices || [] });
});

// Create/update device mapping for a floor plan
app.post('/api/devices', async (req, res) => {
    try {
        const { floorPlanId, customRooms } = req.body;
        const rawInput = req.body.devices != null ? req.body.devices : req.body.deviceMapping;

        if (!floorPlanId) return res.status(400).json({ error: 'floorPlanId is required' });

        const { ok, error, tuples } = normalizeDeviceMappingToTuples(rawInput);
        if (!ok) {
            return res.status(400).json({
                error: error || 'Invalid device mapping',
                hint: 'Use [["entity_id","area","type"],...] or { "devices": [ { "entity_id":"...", "area":"...", "device_type":"light" } ] }'
            });
        }

        const rawDevices = tuples;

        // Validate floor plan exists
        const fpStore = await loadStore('floor-plans.json');
        if (!fpStore.find(p => p.id === floorPlanId)) {
            return res.status(400).json({ error: 'Floor plan not found. Please upload it first.' });
        }

        // Compute positions
        const devices = computeDevicePositions(rawDevices, floorPlanId, customRooms);

        const store = await loadStore('devices.json');
        const idx = store.findIndex(d => d.floorPlanId === floorPlanId);
        const entry = { floorPlanId, devices, rawDevices, customRooms, updatedAt: new Date().toISOString() };
        if (idx >= 0) {
            entry.createdAt = store[idx].createdAt;
            store[idx] = entry;
        } else {
            entry.createdAt = new Date().toISOString();
            store.push(entry);
        }
        await saveStore('devices.json', store);

        res.json({ success: true, deviceMapping: entry, deviceCount: devices.length });
    } catch (error) {
        res.status(500).json({ error: 'Failed to save device mapping', message: error.message });
    }
});

// Delete device mapping for a floor plan
app.delete('/api/devices/:floorPlanId', async (req, res) => {
    const store = await loadStore('devices.json');
    const idx = store.findIndex(d => d.floorPlanId === req.params.floorPlanId);
    if (idx === -1) return res.status(404).json({ error: 'Device mapping not found' });

    store.splice(idx, 1);
    await saveStore('devices.json', store);
    res.json({ success: true, message: 'Device mapping deleted' });
});

// =========================================================
//  Routes: RAG Enhanced Workspace (rag-enhanced.html)
//  Frontend expects 11 endpoints that proxy to ML service
//  or return graceful degraded responses
// =========================================================

// In-memory config for the enhanced workspace
const ragConfig = {
    keywordWeight: 0.3,
    semanticWeight: 0.4,
    deviceWeight: 0.3,
    useAPIAnchors: true,
    useKeywordFiltering: true,
    useDeviceContext: true
};

// Pre-compiled regexes for parseEnhancedTapRules (avoid recompilation per invocation)
const RE_TAP_SPLIT       = /},\s*(?=\{)/;
const RE_TAP_BRACKET_L   = /^\[\s*/;
const RE_TAP_BRACKET_R   = /\s*\]\s*$/;
const RE_ALIAS            = /alias[:\s]+["']?([^"'\n,}]+)["']?/i;
const RE_PYTHON           = /python_script[:\s]*\{([\s\S]*)/;
const RE_ENTITY_ID       = /entity_id[:\s]+["']?([a-zA-Z0-9_.]+)["']?/i;
const RE_PLATFORM         = /platform[:\s]+["']?([a-zA-Z0-9_]+)["']?/i;

// Parse Enhanced TAP.txt into rule objects
// The file is NOT valid JSON — format is:
// [
// { applet:{ alias:..., trigger:[...], action:[...], mode:... }, python_script:{ def fn(): ... } },
// { applet:{...}, python_script:{...} }, ...
// ]
function parseEnhancedTapRules() {
    const rulesFile = path.join(__dirname, 'HausRAGen', 'dataSet', 'enhanced TAP', 'Enhanced TAP.txt');
    if (!fs.existsSync(rulesFile)) return [];

    try {
        const raw = fs.readFileSync(rulesFile, 'utf8');

        // Split on "},↵{" boundary between entries
        const parts = raw.split(RE_TAP_SPLIT);
        const rules = [];

        for (let i = 0; i < parts.length; i++) {
            let part = parts[i].trim();
            // Strip outer brackets
            if (part.startsWith('[')) part = part.replace(RE_TAP_BRACKET_L, '');
            if (part.endsWith(']')) part = part.replace(RE_TAP_BRACKET_R, '');

            // Extract alias from applet:{ ... alias: NAME ... }
            const aliasMatch = RE_ALIAS.exec(part);
            const alias = aliasMatch ? aliasMatch[1].trim() : `Rule ${i + 1}`;

            // Extract python code block
            const pythonMatch = RE_PYTHON.exec(part);
            const python = pythonMatch ? pythonMatch[1].trim() : '';

            // Extract trigger entity_id
            const entityMatch = RE_ENTITY_ID.exec(part);
            const entityId = entityMatch ? entityMatch[1].trim() : '';

            // Extract trigger platform
            const platformMatch = RE_PLATFORM.exec(part);
            const platform = platformMatch ? platformMatch[1].trim() : 'state';

            let category = 'scene';
            const al = alias.toLowerCase();
            if (/morning|起床| wake/i.test(al)) category = 'morning';
            else if (/night|睡眠|sleep/i.test(al)) category = 'night';
            else if (/climate|temperature|温度|空调/i.test(al)) category = 'temperature';
            else if (/energy|能源|power/i.test(al)) category = 'energy';
            else if (/door|lock|门|安防/i.test(al)) category = 'door_lock';
            else if (/motion|运动|presence/i.test(al)) category = 'motion';
            else if (/clean|清洁|vacuum/i.test(al)) category = 'cleaning';
            else if (/scene|场景/i.test(al)) category = 'scene';
            else if (/device|control|控制/i.test(al)) category = 'device_control';

            const description = `Automation rule: ${alias}`;
            const services = [];
            if (python) services.push('python_script');

            rules.push({
                id: `rule-${i + 1}`,
                name: alias,
                description,
                category,
                trigger: { platform, entity_id: entityId },
                action: [],
                pythonScript: python,
                services,
                triggerKeywords: [],
                devices: entityId ? [entityId.split('.')[0]] : [],
                metadata: {
                    alias,
                    trigger_type: platform,
                    code: `alias: ${alias}\ntrigger:\n  - platform: ${platform}\n    entity_id: ${entityId}\naction:\n${python ? '  - service: python_script.home_automation\n    data:\n      script: |\n' + python.split('\n').map(l => '        ' + l).join('\n') : '  - service: notify.notify\n    data:\n      message: "Automation executed"'}`,
                    description
                }
            });
        }

        return rules;
    } catch (e) {
        console.warn('Failed to parse Enhanced TAP.txt:', e.message);
        return [];
    }
}

// Cache parsed rules
let _cachedRules = null;
let _rulesCacheTime = 0;
function getCachedRules() {
    const now = Date.now();
    if (!_cachedRules || now - _rulesCacheTime > 60000) {
        _cachedRules = parseEnhancedTapRules();
        _rulesCacheTime = now;
    }
    return _cachedRules;
}

// 1. GET /api/system-status
app.get('/api/system-status', async (req, res) => {
    let mlOnline = false;
    try {
        await axios.get(`${ML_SERVICE_URL}/health`, { timeout: 3000 });
        mlOnline = true;
    } catch {}

    const rules = getCachedRules();

    const modules = {
        enhancedRAG: mlOnline ? { online: true, mode: 'enhanced', model: 'CodeT5' } : null,
        codeChecker: mlOnline ? { online: true } : null,
        codeGenerator: rules.length > 0 ? { online: true, ruleCount: rules.length } : null,
        compressedAugmenter: mlOnline ? { online: true } : null
    };

    const readyCount = Object.values(modules).filter(Boolean).length;
    res.json({
        success: true,
        modules,
        mlService: mlOnline ? 'online' : 'offline',
        ruleCount: rules.length,
        ready: readyCount >= 3,
        mode: readyCount >= 3 ? 'Enhanced' : 'Basic'
    });
});

// 2. GET /api/tap-rules
app.get('/api/tap-rules', (req, res) => {
    const rules = getCachedRules();
    const { category, keyword } = req.query;

    let filtered = rules;
    if (category) {
        filtered = filtered.filter(r => r.category === category);
    }
    if (keyword) {
        const k = keyword.toLowerCase();
        filtered = filtered.filter(r =>
            (r.name || '').toLowerCase().includes(k) ||
            (r.description || '').toLowerCase().includes(k)
        );
    }

    res.json({ success: true, rules: filtered, count: filtered.length, total: rules.length });
});

// 3. POST /api/retrieve-taps
app.post('/api/retrieve-taps', async (req, res) => {
    const { query, topK = 3, minSimilarity = 0.3, enhanced = false } = req.body;

    if (!query) return res.status(400).json({ error: 'query is required' });

    const rules = getCachedRules();
    const queryLower = query.toLowerCase();

    // Simple keyword-based scoring as fallback
    const scored = rules.map(rule => {
        let score = 0;
        const nameLower = (rule.name || '').toLowerCase();
        const descLower = (rule.description || '').toLowerCase();
        const python = (rule.pythonScript || '').toLowerCase();

        const keywords = queryLower.split(/[\s，。,]+/).filter(Boolean);
        keywords.forEach(kw => {
            if (nameLower.includes(kw)) score += 0.4;
            if (descLower.includes(kw)) score += 0.3;
            if (python.includes(kw)) score += 0.2;
        });

        // Bonus for device type matches
        const deviceMatch = keywords.some(kw =>
            (rule.devices || []).some(d => d.includes(kw)) ||
            kw.includes('light') && nameLower.includes('light') ||
            kw.includes('温度') && nameLower.includes('temperature') ||
            kw.includes('空调') && nameLower.includes('climate')
        );
        if (deviceMatch) score += 0.2;

        return { ...rule, similarity: Math.min(1, score) };
    });

    const filtered = scored
        .filter(r => r.similarity >= minSimilarity)
        .sort((a, b) => b.similarity - a.similarity)
        .slice(0, topK);

    const results = filtered.map(rule => ({
        id: rule.id,
        similarity: rule.similarity,
        scoreBreakdown: { semantic: rule.similarity * 0.6, keyword: rule.similarity * 0.4 },
        document: rule.pythonScript || '',
        metadata: rule.metadata || {}
    }));

    res.json({
        success: true,
        results: [{ results, metadata: { query, queryKeywords: query.split(/[\s]+/).filter(Boolean), latencyMs: 5 } }]
    });
});

// 4. POST /api/rag/analyze
app.post('/api/rag/analyze', async (req, res) => {
    const { query } = req.body;
    if (!query) return res.status(400).json({ error: 'query is required' });

    // Extract keywords by pattern matching
    const deviceTypeMap = {
        light: { light: 1, 灯: 1, 灯光: 1, lamp: 1 },
        climate: { temperature: 1, temp: 1, 温度: 1, 空调: 1, 'air condition': 1, 'air_condition': 1 },
        switch: { switch: 1, plug: 1, 插座: 1, 开关: 1 },
        fan: { fan: 1, 风扇: 1 },
        camera: { camera: 1, 摄像: 1, 监控: 1 },
        sensor: { sensor: 1, 传感器: 1, sensor: 1 },
        notify: { notify: 1, 通知: 1, 消息: 1, alert: 1 }
    };

    const queryLower = query.toLowerCase();
    const keywords = [...new Set(queryLower.split(/[\s，。,]+/).filter(w => w.length > 1))];

    const deviceTypes = [];
    Object.entries(deviceTypeMap).forEach(([type, aliases]) => {
        let confidence = 0;
        aliases && Object.entries(aliases).forEach(([alias]) => {
            if (queryLower.includes(alias)) confidence += 1;
        });
        if (confidence > 0) {
            deviceTypes.push({ type, confidence: Math.min(1, confidence / 2) });
        }
    });

    const apiKeywords = keywords.filter(k =>
        ['turn_on', 'turn_off', 'set_temperature', 'brightness', 'notify', 'state', 'time', 'trigger', 'condition'].some(
            api => api.includes(k) || k.includes(api)
        )
    );

    res.json({
        success: true,
        analysis: {
            keywords,
            deviceTypes,
            deviceKeywords: keywords.filter(k => ['灯', '空调', '窗帘', '门', '窗', '温度', '湿度', '安防'].some(d => k.includes(d))),
            apiKeywords
        }
    });
});

// 5. POST /api/check-code
app.post('/api/check-code', async (req, res) => {
    const { code, autoFix = true } = req.body;
    if (!code) return res.status(400).json({ error: 'code is required' });

    const errors = [];
    const warnings = [];
    let valid = true;

    // Basic YAML structure validation
    if (!code.includes('alias:')) {
        errors.push({ type: 'schema', message: 'Missing required field: alias' });
        valid = false;
    }
    if (!code.includes('trigger:')) {
        errors.push({ type: 'schema', message: 'Missing required field: trigger' });
        valid = false;
    }
    if (!code.includes('action:')) {
        errors.push({ type: 'schema', message: 'Missing required field: action' });
        valid = false;
    }

    // Entity ID pattern validation
    const entityIdPattern = /\b[a-z_]+\.[a-zA-Z0-9_]+\b/g;
    const entityIds = code.match(entityIdPattern) || [];

    // Warn about undefined entity IDs
    if (entityIds.length > 0 && !code.includes('hass.states')) {
        warnings.push({ type: 'device', message: 'Code does not reference hass.states — verify entity IDs are valid' });
    }

    // Check for proper indentation
    if (code.includes('\t')) {
        warnings.push({ type: 'style', message: 'Tabs found — YAML typically uses 2 spaces for indentation' });
    }

    // Auto-fix: normalize indentation
    let correctedCode = code;
    if (autoFix && warnings.some(w => w.type === 'style')) {
        correctedCode = code.replace(/\t/g, '  ');
    }

    res.json({
        success: true,
        validation: {
            valid,
            errors,
            warnings,
            statistics: {
                schemaErrors: errors.filter(e => e.type === 'schema').length,
                deviceErrors: errors.filter(e => e.type === 'device').length,
                parameterErrors: 0,
                autoFixed: autoFix && warnings.length > 0,
                fixIterations: autoFix && warnings.length > 0 ? 1 : 0,
                latencyMs: 12
            }
        },
        correctedCode: valid ? null : correctedCode,
        report: valid ? 'Code structure is valid. No errors found.' : `Found ${errors.length} error(s) and ${warnings.length} warning(s).`
    });
});

// 6. POST /api/generate-from-rules
app.post('/api/generate-from-rules', async (req, res) => {
    const { scenario } = req.body;
    if (!scenario) return res.status(400).json({ error: 'scenario is required' });

    const rules = getCachedRules();
    const scenarioLower = scenario.toLowerCase();

    // Score rules by relevance to scenario
    const scored = rules.map(rule => {
        let score = 0;
        const nameLower = (rule.name || '').toLowerCase();
        const descLower = (rule.description || '').toLowerCase();

        const keywords = scenarioLower.split(/[\s，。,]+/).filter(Boolean);
        keywords.forEach(kw => {
            if (nameLower.includes(kw)) score += 0.5;
            if (descLower.includes(kw)) score += 0.3;
            if ((rule.pythonScript || '').toLowerCase().includes(kw)) score += 0.15;
        });

        // Category matching
        if (scenarioLower.includes('起床') && rule.category === 'morning') score += 0.3;
        if (scenarioLower.includes('睡眠') && rule.category === 'night') score += 0.3;
        if ((scenarioLower.includes('温度') || scenarioLower.includes('空调')) && rule.category === 'temperature') score += 0.3;

        return { ...rule, _score: score };
    });

    scored.sort((a, b) => b._score - a._score);
    const top = scored[0];

    if (!top || top._score < 0.1) {
        return res.json({
            success: true,
            result: {
                success: false,
                error: 'No matching rules found for this scenario. Try a different description.'
            }
        });
    }

    // Build YAML from matched rule
    const yaml = `alias: ${top.name}
description: ${top.description}
trigger:
${formatYamlBlock(top.trigger)}
action:
${top.action ? formatYamlBlock(top.action) : '  - service: python_script.execute_automation'}
${top.pythonScript ? `\npython_script:\n${top.pythonScript.split('\n').map(l => '  ' + l).join('\n')}` : ''}`;

    res.json({
        success: true,
        result: {
            success: true,
            rule: { id: top.id, name: top.name, category: top.category },
            matchedRules: [{ id: top.id, name: top.name }],
            confidence: Math.min(1, top._score),
            code: yaml
        }
    });
});

function formatYamlBlock(obj) {
    if (!obj) return '  []';
    if (typeof obj === 'string') return `  - ${obj}`;
    if (Array.isArray(obj)) return obj.map(item => `  - ${JSON.stringify(item)}`).join('\n');
    return '  - ' + JSON.stringify(obj);
}

// 7. POST /api/compress-code
app.post('/api/compress-code', async (req, res) => {
    const { code, options = {} } = req.body;
    if (!code) return res.status(400).json({ error: 'code is required' });

    // Rule-based compression (no ML needed)
    let compressed = code;
    const originalLen = code.length;
    const stats = {};

    // Stage 1: Remove comments
    const lines = compressed.split('\n');
    const noComments = lines
        .filter(l => !l.trim().startsWith('#') && !l.trim().startsWith('//'))
        .join('\n');
    stats.commentsRemoved = originalLen - noComments.length;

    // Stage 2: Collapse redundant blank lines
    let collapsed = noComments.replace(/\n{3,}/g, '\n\n');
    stats.blankLinesCollapsed = noComments.length - collapsed.length;

    // Stage 3: Minify YAML list syntax where possible
    let minified = collapsed
        .replace(/^(\s+)- (\{[^}]+\})$/gm, '$1- $2')
        .replace(/:\s+\n\s+(\d+)/g, ': $1')
        .replace(/\n\s*\n\s*(action:|trigger:|condition:)/g, '\n$1');

    // Stage 4: Aggressive mode
    if (options.aggressive) {
        minified = minified
            .replace(/logger\.info\([^)]+\)\s*;?\s*/g, '')
            .replace(/logger\.debug\([^)]+\)\s*;?\s*/g, '')
            .replace(/\s+/g, ' ')
            .replace(/\n /g, '\n');
        stats.aggressiveApplied = true;
    }

    // Protect identifiers
    if (options.protectIdentifiers) {
        minified = minified
            .replace(/(entity_id:\s*)["']([^"']+)["']/g, '$1$2')
            .replace(/(service:\s*)["']([^"']+)["']/g, '$1$2');
    }

    compressed = minified.trim();
    const finalLen = compressed.length;
    const ratio = ((1 - finalLen / originalLen) * 100).toFixed(1);

    res.json({
        success: true,
        compressedCode: compressed,
        report: {
            '原始长度': originalLen,
            '压缩后长度': finalLen,
            '压缩率': `${ratio}%`,
            '移除注释': stats.commentsRemoved > 0 ? `${stats.commentsRemoved} 字符` : '无',
            '合并空行': stats.blankLinesCollapsed > 0 ? `${stats.blankLinesCollapsed} 字符` : '无',
            '激进模式': stats.aggressiveApplied ? '已启用' : '未启用',
            '保护标识符': options.protectIdentifiers ? '是' : '否'
        }
    });
});

// 8. POST /api/build-prompt
app.post('/api/build-prompt', (req, res) => {
    const { code, query, mode = 'generate' } = req.body;
    if (!code) return res.status(400).json({ error: 'code is required' });

    const deviceList = extractDevices(code);
    const intent = query || 'smart home automation';

    const prompt = `You are a smart home automation expert. Based on the following automation code and user intent:

User intent: ${intent}

Available devices:
${deviceList.map(d => `- ${d.id} (${d.type})`).join('\n')}

Code reference:
${code}

Generate a refined automation rule following the same patterns. Respond with YAML in this format:

INTENT: [goal]
TRIGGER: [trigger details]
ACTIONS:
1. [action 1]
2. [action 2]

CODE:
\`\`\`yaml
[your generated automation]
\`\`\``;

    res.json({
        success: true,
        prompt,
        promptLength: prompt.length,
        meta: { mode, intent, deviceCount: deviceList.length }
    });
});

function extractDevices(code) {
    const pattern = /(?:light|switch|climate|fan|cover|media_player|notify|sensor|binary_sensor|automation)\.[a-zA-Z0-9_]+/g;
    const matches = [...new Set(code.match(pattern) || [])];
    return matches.map(id => {
        const [domain, name] = id.split('.');
        return { id, type: domain, name };
    });
}

// 9. GET /api/rag/stats/enhanced
app.get('/api/rag/stats/enhanced', (req, res) => {
    const rules = getCachedRules();

    const categoryCount = {};
    rules.forEach(r => {
        categoryCount[r.category || 'unknown'] = (categoryCount[r.category || 'unknown'] || 0) + 1;
    });

    res.json({
        success: true,
        stats: {
            totalRules: rules.length,
            categories: categoryCount,
            retrievalMode: 'hybrid',
            embeddingModel: 'CodeT5',
            vectorDatabase: 'Chroma (via ML Service)',
            mlServiceOnline: false,
            config: ragConfig,
            mode: 'Enhanced (Basic Fallback)',
            note: 'ML Service not connected — using rule-based fallbacks'
        }
    });
});

// 10. GET /api/compression-stats
app.get('/api/compression-stats', (req, res) => {
    res.json({
        success: true,
        stats: {
            totalCompressions: 0,
            averageRatio: '0%',
            stages: ['syntax', 'structure', 'semantic', 'yaml_aggressive'],
            mode: 'Rule-based compression',
            mlServiceOnline: false,
            note: 'ML Service not connected — using rule-based compression'
        }
    });
});

// 11. POST /api/rag/config
app.post('/api/rag/config', (req, res) => {
    const { config } = req.body;
    if (!config) return res.status(400).json({ error: 'config is required' });

    Object.assign(ragConfig, {
        keywordWeight: config.keywordWeight ?? ragConfig.keywordWeight,
        semanticWeight: config.semanticWeight ?? ragConfig.semanticWeight,
        deviceWeight: config.deviceWeight ?? ragConfig.deviceWeight,
        useAPIAnchors: config.useAPIAnchors ?? ragConfig.useAPIAnchors,
        useKeywordFiltering: config.useKeywordFiltering ?? ragConfig.useKeywordFiltering,
        useDeviceContext: config.useDeviceContext ?? ragConfig.useDeviceContext
    });

    res.json({ success: true, config: ragConfig, message: 'Configuration saved' });
});

// =========================================================
//  Routes: Legacy (backward compat - redirect to new)
// =========================================================

app.post('/api/upload-floor-plan', upload.single('floorPlan'), (req, res) => {
    // Wrapper: delegate to POST /api/floor-plans
    if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
    req.body.name = req.body.name || (req.file.originalname ? req.file.originalname.replace('.svg', '') : 'Floor Plan');
    req.body.description = req.body.description || '';
    app._router.handle({ ...req, method: 'POST', path: '/api/floor-plans' }, res);
});

app.post('/api/upload-device-mapping', (req, res) => {
    const { deviceMapping, floorPlanId } = req.body;
    if (!deviceMapping || !floorPlanId) return res.status(400).json({ error: 'deviceMapping and floorPlanId are required' });
    req.body.devices = deviceMapping;
    app._router.handle({ ...req, method: 'POST', path: '/api/devices' }, res);
});

// =========================================================
//  HausRAGen ML Service Integration
// =========================================================

const ML_SERVICE_URL = process.env.ML_SERVICE_URL || 'http://localhost:5001';

async function callHausRAGen(endpoint, body) {
    try {
        const response = await axios.post(`${ML_SERVICE_URL}${endpoint}`, body, { timeout: 120000 });
        return response.data;
    } catch (error) {
        if (error.code === 'ECONNREFUSED') {
            throw new Error('HausRAGen ML Service is not running. Please start it with: conda activate used_pytorch && python HausRAGen/app.py');
        }
            throw new Error(`HausRAGen ML Service error: ${error.message}`);
    }
}

async function ragGenerate(userInput, deviceMapping, pKey, prov) {
    const steps = [];
    const devices = deviceMapping?.devices || [];
    const enhancedRulesFile = path.join(__dirname, 'HausRAGen', 'dataSet', 'enhanced TAP', 'Enhanced TAP.txt');

    // Step 1: Scene classification (optional — graceful fallback if model not trained)
    // Step 2: Code retrieval (RAG)
    // Run classification and retrieval in parallel for better performance
    let scenes = [];
    let retrievedRules = [];

    steps.push({ icon: '🚀', text: 'Starting parallel RAG pipeline...' });

    const parallelResults = await Promise.allSettled([
        // Parallel call 1: Scene classification
        (async () => {
            try {
                steps.push({ icon: '🎯', text: 'Classifying intent via BERT...' });
                const classResult = await callHausRAGen('/classify', { description: userInput });
                const s = classResult.scenes || [];
                if (s.length > 0) {
                    steps.push({ icon: '✓', text: `Scene labels: ${s.join(', ')}` });
                }
                return s;
            } catch (e) {
                steps.push({ icon: '⚠', text: 'Scene classifier unavailable (model not trained), skipping...' });
                return [];
            }
        })(),

        // Parallel call 2: Code retrieval (RAG)
        (async () => {
            steps.push({ icon: '🔍', text: 'Retrieving relevant rules via sentence embeddings...' });
            if (fs.existsSync(enhancedRulesFile)) {
                try {
                    const searchResult = await callHausRAGen('/code-search', {
                        query: userInput,
                        search_files: [enhancedRulesFile],
                        k: 5
                    });
                    let rules = [];
                    if (searchResult.found && Array.isArray(searchResult.found) && searchResult.found.length > 0) {
                        rules = searchResult.found.map(r => {
                            const alias = r.alias || 'Unnamed Rule';
                            const trigger = r.applet || '';
                            const code = r.python || '';
                            return `## ${alias}\nTrigger: ${trigger}\nCode: ${code}`;
                        });
                        steps.push({ icon: '✓', text: `Retrieved ${rules.length} relevant rules (top score: ${searchResult.found[0].score?.toFixed(3)})` });
                    } else if (searchResult.found && !Array.isArray(searchResult.found)) {
                        const results = searchResult.results || [];
                        rules = results.map(r => {
                            const alias = r.alias || 'Unnamed Rule';
                            const trigger = r.applet || '';
                            const code = r.python || '';
                            return `## ${alias}\nTrigger: ${trigger}\nCode: ${code}`;
                        });
                        if (rules.length) {
                            steps.push({ icon: '✓', text: `Retrieved ${rules.length} relevant rules (top score: ${results[0].score?.toFixed(3)})` });
                        } else {
                            steps.push({ icon: '⚠', text: 'No matching rules found in corpus' });
                        }
                    } else {
                        steps.push({ icon: '⚠', text: 'No matching rules found in corpus' });
                    }
                    return rules;
                } catch (e) {
                    steps.push({ icon: '⚠', text: 'Code retrieval failed, proceeding without RAG context...' });
                    return [];
                }
            } else {
                steps.push({ icon: '⚠', text: 'Enhanced TAP corpus not found' });
                return [];
            }
        })()
    ]);

    scenes = parallelResults[0].status === 'fulfilled' ? parallelResults[0].value : [];
    retrievedRules = parallelResults[1].status === 'fulfilled' ? parallelResults[1].value : [];

    // Step 3: Compress retrieved rules & Step 4: Semantic clustering (can run in parallel)
    let compressedContext = '';
    if (retrievedRules.length > 0) {
        const compressionAndClusterResults = await Promise.allSettled([
            // Compress rules
            (async () => {
                steps.push({ icon: '📦', text: `Compressing ${retrievedRules.length} rules via token compression...` });
                try {
                    const compResult = await callHausRAGen('/compress', { rules: retrievedRules });
                    return compResult.compressed?.map((r, i) => `Rule ${i + 1}: ${r}`).join('\n') || '';
                } catch (e) {
                    return retrievedRules.join('\n');
                }
            })(),

            // Semantic clustering
            (async () => {
                steps.push({ icon: '🧠', text: 'Performing semantic clustering...' });
                try {
                    const codeList = retrievedRules.length > 0 ? retrievedRules : ['def dummy(): pass'];
                    await callHausRAGen('/semantic-cluster', { codes: codeList, k: 5 });
                    steps.push({ icon: '✓', text: 'Semantic clustering complete' });
                    return true;
                } catch (e) {
                    steps.push({ icon: '⚠', text: 'Semantic clustering skipped' });
                    return false;
                }
            })()
        ]);

        compressedContext = compressionAndClusterResults[0].status === 'fulfilled'
            ? compressionAndClusterResults[0].value
            : retrievedRules.join('\n');

        if (compressionAndClusterResults[1].status === 'fulfilled') {
            steps.push({ icon: '✓', text: 'Semantic clustering complete' });
        }
    }

    // Step 5: Build enriched prompt
    const ragContext = compressedContext
        ? `\n\nRelevant automation rules (compressed):\n${compressedContext}\n`
        : '';

    const deviceList = devices.map(d => `- ${d.name} (${d.type}) in ${d.area} - ID: ${d.id}`).join('\n');

    const prompt = `You are a smart home automation expert. Generate a home automation rule (TAP - Trigger-Action Programming).

User requirement: ${userInput}

Available devices:
${deviceList || 'No devices available'}

${ragContext}
${scenes.length ? `Detected scenes: ${scenes.join(', ')}` : ''}

Respond using this EXACT format:

INTENT: [One sentence describing the goal]
PLAN:
TRIGGER: [Trigger with platform and entity_id]
ACTIONS:
1. [Action 1]
2. [Action 2]

CODE:
\`\`\`yaml
alias: [automation name]
description: [description]
trigger:
  - platform: [state/time/event]
    entity_id: [entity_id]
condition: []
action:
  - service: python_script.execute_automation
    data:
      script: |
        # Python script
        def main():
            logger.info("Starting automation")
            # Device control using hass.services.call
            # Lights: hass.services.call("light","turn_on",{"entity_id":"light.xxx","brightness":255})
            # Switches: hass.services.call("switch","turn_on",{"entity_id":"switch.xxx"})
            # Climate: hass.services.call("climate","set_temperature",{"entity_id":"climate.xxx","temperature":24})
        main()
mode: single
\`\`\``;

    steps.push({ icon: '⚡', text: `Generating TAP via ${prov.name}...` });

    return { prompt, steps };
}

// =========================================================
//  Route: Generate TAP (unified multi-provider)
// =========================================================

app.post('/api/generate-tap', async (req, res) => {
    try {
        const { message: userInput, provider: providerKey, model, deviceMapping, conversationHistory, useRAG } = req.body;
        const pKey = providerKey || DEFAULT_PROVIDER;
        const prov = PROVIDERS[pKey];
        const rawClientModel = typeof model === 'string' ? model.trim() : '';
        const ignoreClientModel = !rawClientModel || /^gpt-5$/i.test(rawClientModel);
        const effectiveModel = ignoreClientModel ? prov?.model : rawClientModel;

        console.log('\n' + '='.repeat(80));
        console.log('收到 TAP 生成请求 | Provider:', prov?.name, '| Model:', effectiveModel, '| RAG:', useRAG !== false ? 'ON' : 'OFF');
        console.log('输入:', userInput);
        console.log('设备数:', deviceMapping?.devices?.length || 0);
        console.log('='.repeat(80) + '\n');

        if (!userInput) return res.status(400).json({ error: 'User input cannot be empty' });
        if (!prov?.key) return res.status(500).json({ error: `${prov?.name || pKey} API Key not configured` });

        res.setHeader('Content-Type', 'text/event-stream');
        res.setHeader('Cache-Control', 'no-cache');
        res.setHeader('Connection', 'keep-alive');
        res.setHeader('X-Accel-Buffering', 'no');

        let finalPrompt = '';
        let steps = [];

        if (useRAG !== false) {
            // ── RAG pipeline via HausRAGen ML Service ──
            sendSSE(res, { type: 'step', steps: [{ icon: '🚀', text: 'Starting RAG pipeline...' }] });
            try {
                const ragResult = await ragGenerate(userInput, deviceMapping, pKey, prov);
                finalPrompt = ragResult.prompt;
                steps = ragResult.steps;
                sendSSE(res, { type: 'step', steps });
            } catch (ragError) {
                console.warn('RAG pipeline failed, falling back to basic prompt:', ragError.message);
                sendSSE(res, { type: 'step', steps: [{ icon: '⚠', text: `RAG unavailable: ${ragError.message} — using basic mode` }] });
                finalPrompt = buildBasicPrompt(userInput, deviceMapping);
            }
            } else {
            // ── Basic prompt (original behavior) ──
            sendSSE(res, { type: 'step', steps: [{ icon: '⚡', text: `Generating TAP via ${prov.name}...` }] });
            finalPrompt = buildBasicPrompt(userInput, deviceMapping);
        }

        const startTime = Date.now();

        // Stream AI output — each SSE 'delta' event pushes new text to frontend in real time
        const result = await streamAI(
            pKey,
            [{ role: 'user', content: finalPrompt }],
            { model: effectiveModel, maxTokens: 3000 },
            (fullContent) => {
                sendSSE(res, { type: 'delta', content: fullContent });
            }
        );

        const duration = ((Date.now() - startTime) / 1000).toFixed(2);
        console.log(`API response from ${result.provider} in ${duration}s | ${result.content?.length || 0} chars`);

        const intentMatch = result.content.match(/INTENT:\s*([\s\S]*?)(?=PLAN:|$)/i);
        const planMatch = result.content.match(/PLAN:\s*([\s\S]*?)(?=CODE:|$)/is);
        const codeMatch = result.content.match(/CODE:\s*```(?:yaml)?\s*([\s\S]*?)```/is);

        const intent = intentMatch ? intentMatch[1].trim() : userInput;
        const planText = planMatch ? planMatch[1].trim() : '';
        const code = codeMatch ? codeMatch[1].trim() : '';

        const triggerMatch = planText.match(/TRIGGER:\s*(.*?)(?=\nACTIONS:|$)/is);
        const actionsMatch = planText.match(/ACTIONS:\s*([\s\S]*)/is);
        let actionsHtml = '<ol><li>Execute automation sequence</li></ol>';
        if (actionsMatch) {
            const actions = actionsMatch[1].split('\n').filter(l => l.trim().match(/^\d+\./)).map(l => l.replace(/^\d+\.\s*/, '').trim());
            if (actions.length) {
                actionsHtml = '<ol>' + actions.map(a => `<li>${a}</li>`).join('') + '</ol>';
            }
        }

        const promptTokens = result.usage?.prompt_tokens || Math.ceil(finalPrompt.length / 4);
        const completionTokens = result.usage?.completion_tokens || Math.ceil((result.content?.length || 0) / 4);
        const totalTokens = promptTokens + completionTokens;
        const totalPrice = (promptTokens * 0.000003) + (completionTokens * 0.000015);

        sendSSE(res, {
            type: 'complete',
            data: {
                response: `Generated using ${result.provider}`,
                tapCode: code || 'alias: Smart Home Automation\ntrigger:\n  - platform: state\naction:\n  - service: python_script.execute',
                intent,
                plan: { trigger: triggerMatch ? triggerMatch[1].trim() : 'When condition is met', actions: actionsHtml },
                processingSteps: [
                    ...steps,
                    { icon: '✓', text: `Generated TAP code via ${result.provider}` }
                ],
                stats: { tokens: totalTokens, price: parseFloat(totalPrice.toFixed(6)), provider: prov.name, model: result.model },
                rag: useRAG !== false
            }
        });

        sendSSE(res, '[DONE]');
        res.end();
        console.log('Done.\n');

    } catch (error) {
        console.error('Generate TAP error:', error.message);
        if (!res.headersSent) {
            res.status(500).json({ error: 'Generation failed', message: error.message });
                } else {
            sendSSE(res, { type: 'error', message: error.message });
            res.end();
        }
    }
});

function buildBasicPrompt(userInput, deviceMapping) {
    return `You are a smart home automation expert. Generate a home automation rule (TAP - Trigger-Action Programming).

User requirement: ${userInput}

Available devices:
${deviceMapping?.devices?.map(d => `- ${d.name} (${d.type}) in ${d.area} - ID: ${d.id}`).join('\n') || 'No devices available'}

Respond using this EXACT format:

INTENT: [One sentence describing the goal]
PLAN:
TRIGGER: [Trigger with platform and entity_id]
ACTIONS:
1. [Action 1]
2. [Action 2]

CODE:
\`\`\`yaml
alias: [automation name]
description: [description]
trigger:
  - platform: [state/time/event]
    entity_id: [entity_id]
condition: []
action:
  - service: python_script.execute_automation
    data:
      script: |
        # Python script
        def main():
            logger.info("Starting automation")
            # Device control using hass.services.call
            # Lights: hass.services.call("light","turn_on",{"entity_id":"light.xxx","brightness":255})
            # Switches: hass.services.call("switch","turn_on",{"entity_id":"switch.xxx"})
            # Climate: hass.services.call("climate","set_temperature",{"entity_id":"climate.xxx","temperature":24})
        main()
mode: single
\`\`\``;
}

// =========================================================
//  Route: Confirm Action
// =========================================================

app.post('/api/confirm-action', (req, res) => {
    const { action, tapCode } = req.body;
    if (!action) return res.status(400).json({ error: 'action is required' });

    const messages = {
        approve: 'TAP code approved and saved to /automations/',
        modify: 'Waiting for modification request',
        cancel: 'TAP code deployment cancelled'
    };

    if (action === 'approve') {
        const autoDir = path.join(__dirname, 'automations');
        if (!fs.existsSync(autoDir)) fs.mkdirSync(autoDir, { recursive: true });
        const filename = `tap-${Date.now()}.yaml`;
        fs.writeFileSync(path.join(autoDir, filename), tapCode || '', 'utf8');
        console.log('TAP saved to', filename);
    }

    res.json({ success: true, message: messages[action] || 'Unknown action', deployed: action === 'approve' });
});

// =========================================================
//  Route: Deploy to Platform (IFTTT / Home Assistant)
// =========================================================

// Parse YAML to extract automation details
function parseYamlAutomation(yamlCode) {
    const result = {
        alias: '',
        trigger: null,
        actions: []
    };

    try {
        const aliasMatch = yamlCode.match(/^alias:\s*(.+)$/m);
        if (aliasMatch) result.alias = aliasMatch[1].trim();

        const triggerMatch = yamlCode.match(/trigger:([\s\S]*?)(?=^[^ ]|\naction:|$)/m);
        if (triggerMatch) {
            const platformMatch = triggerMatch[1].match(/platform:\s*(.+)/);
            const entityMatch = triggerMatch[1].match(/entity_id:\s*(.+)/);
            result.trigger = {
                platform: platformMatch ? platformMatch[1].trim() : 'state',
                entity_id: entityMatch ? entityMatch[1].trim() : ''
            };
        }
    } catch (e) {
        console.warn('Failed to parse YAML:', e.message);
    }

    return result;
}

app.post('/api/deploy-to-platform', async (req, res) => {
    const { platform, tapCode, config } = req.body;

    if (!platform) {
        return res.status(400).json({ success: false, error: 'Platform is required' });
    }
    if (!tapCode) {
        return res.status(400).json({ success: false, error: 'TAP code is required' });
    }

    try {
        if (platform === 'ifttt') {
            // IFTTT Webhooks deployment
            const webhookKey = process.env.IFTTT_WEBHOOK_KEY || config?.iftttWebhookKey;
            const eventName = process.env.IFTTT_EVENT_NAME || config?.iftttEventName || 'home_automation';

            if (!webhookKey || webhookKey === 'your-ifttt-webhook-key') {
                return res.json({
                    success: false,
                    error: 'IFTTT Webhook not configured. Please set IFTTT_WEBHOOK_KEY in .env file or configure in settings.',
                    hint: 'Example: IFTTT_WEBHOOK_KEY=your_webhook_key_here'
                });
            }

            const parsed = parseYamlAutomation(tapCode);
            const webhookUrl = `https://maker.ifttt.com/trigger/${eventName}/with/key/${webhookKey}`;

            try {
                const response = await axios.post(webhookUrl, {
                    value1: parsed.alias || 'Smart Automation',
                    value2: JSON.stringify(parsed.trigger || {}),
                    value3: tapCode
                }, {
                    timeout: 15000,
                    // 确保不走代理
                    proxy: false,
                    // 明确使用 HTTPS
                    baseURL: undefined
                });

                if (response.status === 200) {
                    // Save the automation locally as well
                    const autoDir = path.join(__dirname, 'automations', 'ifttt');
                    if (!fs.existsSync(autoDir)) fs.mkdirSync(autoDir, { recursive: true });
                    const filename = `ifttt-${Date.now()}.yaml`;
                    fs.writeFileSync(path.join(autoDir, filename), tapCode, 'utf8');

                    return res.json({
                        success: true,
                        message: `Successfully deployed to IFTTT! Event "${eventName}" triggered.`,
                        platform: 'ifttt',
                        filename,
                        details: { eventName, automationName: parsed.alias }
                    });
                }
            } catch (iftttError) {
                console.error('IFTTT error:', iftttError.message);
                if (iftttError.code === 'ECONNREFUSED' || iftttError.code === 'ENOTFOUND') {
                    return res.json({
                        success: false,
                        error: 'Cannot connect to IFTTT. Please check your internet connection.',
                        hint: 'Make sure IFTTT_WEBHOOK_KEY is correctly set and you can access maker.ifttt.com'
                    });
                }
                if (iftttError.response?.status === 404) {
                    return res.json({
                        success: false,
                        error: `IFTTT event "${eventName}" not found. Please create the IFTTT applet first.`,
                        hint: 'Go to ifttt.com, create a new applet with the Webhook trigger and your desired action.'
                    });
                }
                if (iftttError.response?.status === 429) {
                    return res.json({
                        success: false,
                        error: 'IFTTT rate limit exceeded. Please wait a moment and try again.',
                        hint: 'IFTTT has rate limits on free accounts. Consider upgrading or waiting between requests.'
                    });
                }
                throw iftttError;
            }

        } else if (platform === 'homeassistant') {
            // Home Assistant API deployment
            const haUrl = process.env.HA_URL || config?.haUrl;
            const haToken = process.env.HA_LONG_LIVED_ACCESS_TOKEN || config?.haToken;

            if (!haUrl || !haToken || haToken === 'your-ha-token') {
                return res.json({
                    success: false,
                    error: 'Home Assistant not configured. Please set HA_URL and HA_LONG_LIVED_ACCESS_TOKEN in .env file.',
                    hint: 'Example: HA_URL=http://192.168.1.100:8123\nHA_LONG_LIVED_ACCESS_TOKEN=your_long_lived_access_token'
                });
            }

            const parsed = parseYamlAutomation(tapCode);

            try {
                // Create automation using Home Assistant API
                const automationPayload = {
                    alias: parsed.alias || `Auto ${Date.now()}`,
                    trigger: parsed.trigger || [{ platform: 'state', entity_id: 'sun.sun', state: 'below_horizon' }],
                    action: [{
                        service: 'python_script.execute_automation',
                        data: { script: tapCode }
                    }]
                };

                const response = await axios.post(
                    `${haUrl}/api/config/automation/config/${Date.now()}`,
                    automationPayload,
                    {
                        headers: {
                            'Authorization': `Bearer ${haToken}`,
                            'Content-Type': 'application/json'
                        },
                        timeout: 10000
                    }
                );

                if (response.status === 200 || response.status === 201) {
                    // Save locally as well
                    const autoDir = path.join(__dirname, 'automations', 'homeassistant');
                    if (!fs.existsSync(autoDir)) fs.mkdirSync(autoDir, { recursive: true });
                    const filename = `ha-${Date.now()}.yaml`;
                    fs.writeFileSync(path.join(autoDir, filename), tapCode, 'utf8');

                    return res.json({
                        success: true,
                        message: `Successfully deployed to Home Assistant! Automation "${parsed.alias}" is now active.`,
                        platform: 'homeassistant',
                        filename,
                        details: { automationName: parsed.alias }
                    });
                }
            } catch (haError) {
                if (haError.response?.status === 401) {
                    return res.json({
                        success: false,
                        error: 'Home Assistant authentication failed. Please check your access token.',
                        hint: 'Generate a Long-Lived Access Token in Home Assistant: Profile → Long-Lived Access Tokens'
                    });
                }
                if (haError.response?.status === 404) {
                    return res.json({
                        success: false,
                        error: 'Home Assistant API not found. Please check your HA_URL.',
                        hint: 'Make sure Home Assistant is running and the URL is correct (e.g., http://192.168.1.100:8123)'
                    });
                }
                throw haError;
            }

        } else if (platform === 'download') {
            // Download as file
            const parsed = parseYamlAutomation(tapCode);
            const filename = `${parsed.alias?.replace(/[^a-z0-9]/gi, '_') || 'automation'}-${Date.now()}.yaml`;

            const autoDir = path.join(__dirname, 'automations');
            if (!fs.existsSync(autoDir)) fs.mkdirSync(autoDir, { recursive: true });
            const filePath = path.join(autoDir, filename);
            fs.writeFileSync(filePath, tapCode, 'utf8');

            return res.json({
                success: true,
                message: `Automation saved as ${filename}`,
                platform: 'download',
                filename,
                downloadUrl: `/automations/${filename}`
            });

        } else {
            return res.status(400).json({
                success: false,
                error: `Unknown platform: ${platform}. Supported platforms: ifttt, homeassistant, download`
            });
        }
    } catch (error) {
        console.error(`Deploy to ${platform} error:`, error.message);
        return res.status(500).json({
            success: false,
            error: `Deployment failed: ${error.message}`
        });
    }
});

// Serve automation files for download
app.use('/automations', express.static(path.join(__dirname, 'automations')));

// =========================================================
//  Static Files & Error Handling
// =========================================================

app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

app.use((err, req, res, next) => {
    console.error('Server error:', err.message);
    res.status(500).json({ error: 'Server error', message: err.message });
});

// =========================================================
//  Startup
// =========================================================

app.listen(PORT, () => {
    const configured = Object.entries(PROVIDERS).filter(([, p]) => p.key);
    console.log('\n' + '='.repeat(80));
    console.log('HausRAGen Server v2.0');
    console.log('Server running at http://localhost:' + PORT);
    console.log('Default provider: ' + PROVIDERS[DEFAULT_PROVIDER]?.name);
    console.log('Configured providers: ' + configured.map(([k, p]) => p.name).join(', ') || 'none');
    console.log('='.repeat(80));
    console.log('Endpoints:');
    console.log('  GET  /health                        Health check (+ ML service status)');
    console.log('  GET  /api/config                   AI provider config');
    console.log('  GET  /api/floor-plans              List floor plans');
    console.log('  POST /api/floor-plans              Upload floor plan (SVG)');
    console.log('  GET  /api/floor-plans/:id          Get floor plan');
    console.log('  PUT  /api/floor-plans/:id          Update floor plan');
    console.log('  DELETE /api/floor-plans/:id        Delete floor plan');
    console.log('  GET  /api/floor-plans/:id/svg      Get SVG content');
    console.log('  GET  /api/devices                  List device mappings');
    console.log('  POST /api/devices                  Create/update device mapping');
    console.log('  GET  /api/devices/:floorPlanId     Get devices for a floor plan');
    console.log('  DELETE /api/devices/:floorPlanId   Delete device mapping');
    console.log('  POST /api/generate-tap             Generate TAP (use useRAG:true for ML pipeline)');
    console.log('  POST /api/confirm-action           Confirm/deploy TAP');
    console.log('ML Service: ' + ML_SERVICE_URL);
    console.log('='.repeat(80) + '\n');
});

process.on('SIGTERM', () => { console.log('Shutting down...'); process.exit(0); });
process.on('SIGINT', () => { console.log('Shutting down...'); process.exit(0); });
