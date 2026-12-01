#!/bin/sh
# Jalankan di STB, dari folder backend/:  sh scripts/deploy.sh
set -e

# cloudflared di host meneruskan ke localhost:80. Kalau gateway terikat ke port lain,
# domain publik balas 502 walau semua container sehat - gejala yang menyesatkan, jadi
# lebih baik berhenti di sini daripada mengejarnya nanti.
PORT=$(grep -E '^GATEWAY_PORT=' .env 2>/dev/null | cut -d= -f2 | tr -d ' ')
if [ -n "$PORT" ] && [ "$PORT" != "80" ]; then
  echo "GATEWAY_PORT=$PORT di .env. Di STB nilainya harus 80." >&2
  echo "Perbaiki dulu: sed -i 's/^GATEWAY_PORT=.*/GATEWAY_PORT=80/' .env" >&2
  exit 1
fi

git pull --ff-only          # menarik backend/ DAN database/ (CSV)
docker compose --profile tunnel up -d --build
# Gateway yang dibuat ulang dapat IP baru, sedangkan cloudflared masih memegang IP lama
# -> domain publik balas 502 walau localhost sehat. Restart tunnel supaya resolve ulang.
docker compose restart tunnel
docker compose ps
sleep 15                    # phrase-service menyemai 514 kota dulu; jangan uji terlalu cepat
curl -fsS "http://localhost:${GATEWAY_PORT:-80}/api/health" && echo
curl -fsS https://lingogo.stei.site/api/health && echo
docker compose logs phrase-service 2>&1 | grep '\[seed\]' | tail -3
docker stats --no-stream
free -h
