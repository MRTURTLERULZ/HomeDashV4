# 🏠 HomeDashV4 - Smart Home Dashboard

A Node.js/Express dashboard to control Tuya smart lights with fast Cloud API and reliable CLI fallback, designed for Raspberry Pi deployment.

## ✨ Features

- **Fast Tuya Cloud API** with correct signing (300-400ms response)
- **CLI Fallback** via `@tuyapi/cli` (~5s) when Cloud fails
- **Optimistic UI** with real-time reconciliation
- **Rainbow Mode** with error recovery and timeout protection
- **Winston Logging** to console + rotating files
- **PM2 Support** for Raspberry Pi deployment
- **Network Access** from any device on your network
- **HTTP/HTTPS Support** with proper security headers

## 🚀 Quick Start

### 1. Clone & Install
```bash
git clone <your-repo-url>
cd HomeDashV4
npm install
```

### 2. Configure Environment
```bash
cp config.env.example config.env
# Edit config.env with your Tuya credentials
```

### 3. Run Development
```bash
npm run dev
# Open http://localhost:3000
```

### 4. Deploy to Raspberry Pi
```bash
# On your Pi:
git clone <your-repo-url>
cd HomeDashV4
npm install
npm start
```

## ⚙️ Environment Variables

```env
# Tuya Cloud API (expires Oct 31, 2024)
TUYA_ACCESS_ID=your_access_id
TUYA_ACCESS_SECRET=your_access_secret
TUYA_REGION=us

# Device Configuration
DEVICE_1_ID=ebaf611b179fb716e0wgxx
DEVICE_1_NAME=Mahdi's bedroom light
DEVICE_1_KEY=your_device_key

# Server Configuration
PORT=3000
HOST=0.0.0.0
NODE_ENV=production
LOG_DIR=./logs
MOCK_MODE=false
CLI_ONLY_MODE=false
```

## 🔌 REST API Endpoints

| Method | Endpoint | Description | Body |
|--------|----------|-------------|------|
| `GET` | `/api/devices` | List all devices | - |
| `GET` | `/api/devices/:id/status` | Get device status | - |
| `POST` | `/api/devices/:id/power` | Turn on/off | `{ power: boolean }` |
| `POST` | `/api/devices/:id/brightness` | Set brightness | `{ value: 0..1000 }` |
| `POST` | `/api/devices/:id/color` | Set color | `{ hex: "#RRGGBB" }` |
| `POST` | `/api/devices/:id/color-temp` | Set color temp | `{ value: 0..1000 }` |
| `POST` | `/api/devices/:id/mode` | Set work mode | `{ workMode: "white|colour" }` |
| `GET` | `/api/devices/refresh` | Refresh all devices | - |
| `GET` | `/healthz` | Health check | - |
| `GET` | `/debug` | Debug info | - |

## 🎨 Frontend Features

- **Real-time Control** - Instant feedback with optimistic UI
- **Rainbow Mode** - Smooth color cycling with error recovery
- **Color Presets** - Quick access to favorite colors
- **Brightness Control** - Smooth slider adjustment
- **Status Display** - Real-time device status and response times
- **Network Access** - Control from any device on your network

## 🛠️ Development

### Available Scripts
```bash
npm run dev      # Development with nodemon
npm start        # Production start
npm run test:token # Test Tuya token
npm run network  # Show network access URLs
```

### Project Structure
```
HomeDashV4/
├── lib/
│   ├── deviceManager.js  # Device state management
│   ├── tuyaCloud.js      # Tuya Cloud API
│   ├── tuyaCLI.js        # CLI fallback
│   └── logger.js         # Winston logging
├── public/
│   ├── index.html        # Main dashboard
│   ├── script.js         # Frontend logic
│   └── test.html         # HTTP test page
├── scripts/
│   └── network-info.js   # Network utilities
├── server.js             # Express server
└── package.json
```

## 🔄 Migration to Local Control

**⚠️ Important**: Tuya Cloud API expires October 31, 2024. This project includes:

- **CLI Fallback** - Works after Oct 31 (slower but reliable)
- **LocalTuya Integration** - Fast local control (in development)
- **Home Assistant Support** - Advanced automation (optional)

## 📱 Network Access

The server automatically displays network access URLs:
- **Local**: `http://localhost:3000`
- **Network**: `http://192.168.1.XXX:3000`

Access from any device on your WiFi network!

## 🐛 Troubleshooting

### SSL Protocol Errors
- Use `http://` not `https://`
- Clear browser cache
- Try the test page: `http://your-ip:3000/test.html`

### Rainbow Mode Issues
- Rainbow mode includes error recovery
- Stops after 5 consecutive failures
- Check network connectivity

### Device Not Responding
- Check device is online in Tuya app
- Verify device ID and key in config
- Try CLI fallback mode

## 📝 License

MIT License - Feel free to use and modify!

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Test thoroughly
5. Submit a pull request

---

**Built with ❤️ for smart home enthusiasts**


