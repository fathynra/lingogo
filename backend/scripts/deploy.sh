#!/bin/sh
# Jalankan di STB, dari folder backend/:  sh scripts/deploy.sh
set -e
git pull --ff-only          # menarik backend/ DAN database/ (CSV)
docker compose --profile tunnel up -d --build
# Gateway yang dibuat ulang dapat IP baru, sedangkan cloudflared masih memegang IP lama
# -> domain publik balas 502 walau localhost sehat. Restart tunnel supaya resolve ulang.
docker compose restart tunnel
docker compose ps
sleep 15                    # phrase-service menyemai 514 kota dulu; jangan uji terlalu cepat
curl -fsS "http://localhost:${GATEWAY_PORT:-8080}/api/health" && echo
curl -fsS https://lingogo.stei.site/api/health && echo
docker compose logs phrase-service 2>&1 | grep '\[seed\]' | tail -3
docker stats --no-stream
free -h
