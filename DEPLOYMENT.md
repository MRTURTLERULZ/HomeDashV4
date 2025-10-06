## Raspberry Pi 5 Deployment

1) Install Node.js LTS and git
```
sudo apt update
sudo apt install -y curl git
curl -fsSL https://deb.nodesource.com/setup_lts.x | sudo -E bash -
sudo apt install -y nodejs
node -v && npm -v
```

2) Sync time (required for Tuya signing)
```
sudo timedatectl set-ntp true
timedatectl
```

3) Clone and configure
```
git clone <your repo> smart-home-dashboard
cd smart-home-dashboard
cp config.env.example config.env
vi config.env  # fill values
npm ci
```

4) PM2 setup
```
sudo npm i -g pm2
pm2 start ecosystem.config.js
pm2 save
pm2 startup  # follow the printed instructions
```

5) Verify
- Ensure `config.env` values are correct.
- Visit `http://<pi-ip>:3000/`.
- Check `logs/` for rotating logs.


