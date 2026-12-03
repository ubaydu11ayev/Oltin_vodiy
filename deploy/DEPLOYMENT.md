# Ubuntu VPS Deployment Guide (Oltin Vodiy Clinic)

## 1. Server Prerequisites (Ubuntu 22.04 / 24.04)
```bash
sudo apt update && sudo apt upgrade -y
curl -fsSL https://get.docker.com | sh
sudo usermod -aG docker $USER
```

## 2. Configure Environment & TLS Certificates
1. Clone repository and copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```
   Generate strong secrets for `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `ENCRYPTION_KEY` (64 hex chars), and `HASH_HMAC_KEY` (64 hex chars).
2. Place Let's Encrypt SSL certs in `deploy/nginx/certs/` (`fullchain.pem`, `privkey.pem`), or generate self-signed certs for LAN testing:
   ```bash
   mkdir -p deploy/nginx/certs
   openssl req -x509 -nodes -days 365 -newkey rsa:2048 \
     -keyout deploy/nginx/certs/privkey.pem \
     -out deploy/nginx/certs/fullchain.pem \
     -subj "/CN=clinic.local"
   ```

## 3. Launch Services & Seed Database
```bash
docker compose up -d --build
docker exec -it clinic_api npx prisma migrate deploy
docker exec -it clinic_api npm run prisma:seed
```

## 4. Enable Automatic Daily Backups
```bash
chmod +x deploy/scripts/backup.sh deploy/scripts/restore.sh
crontab -e
# Add daily 02:00 AM backup:
0 2 * * * /opt/oltin_vodiyy/deploy/scripts/backup.sh >> /var/log/clinic_backup.log 2>&1
```

