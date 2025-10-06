# Troubleshooting

## Fixing sign invalid
- TUYA_REGION must be one of: us, eu, cn, in
- System clock must be synced
  - Raspberry Pi: `sudo timedatectl set-ntp true`
- Token request:
  - stringToSign = client_id + timestamp
- Authed request:
  - stringToSign = client_id + access_token + timestamp
- HMAC-SHA256 with Access Secret, uppercase hex
- Headers:
  - Before token: client_id, t (millis), sign_method: HMAC-SHA256, sign
  - After token: add access_token
- IoT Core subscription active; device linked and controllable
- If still failing, regenerate Access Secret and update config.env

## CLI fallback issues
- Uses `npx @tuyapi/cli` via exec to handle special characters
- First run may download; subsequent calls ~5s
- Output normalization converts single quotes to double quotes

## Port 3000 in use (EADDRINUSE)
- Ensure only one server instance is running
- Windows PowerShell:
```
Get-Process node | Stop-Process -Force
```

## Diagnostics
- Server logs show Cloud vs CLI source and latency in logs/
- Frontend console logs action latency when DEBUG_LATENCY is true

