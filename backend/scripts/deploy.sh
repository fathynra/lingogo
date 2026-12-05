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

# Uji konfigurasi nginx di container sekali pakai sebelum gateway yang berjalan diganti.
# Config yang salah membuat nginx keluar dengan kode 1 dan masuk restart loop: port 80
# kosong, dan Cloudflare balas 502 seolah seluruh sistem mati.
docker run --rm \
  -v "$PWD/gateway/nginx.conf:/etc/nginx/conf.d/default.conf:ro" \
  -v "$PWD/gateway/proxy_params.conf:/etc/nginx/proxy_params.conf:ro" \
  nginx:1.28-alpine nginx -t

docker compose --profile tunnel up -d --build
# Gateway yang dibuat ulang dapat IP baru, sedangkan cloudflared masih memegang IP lama
# -> domain publik balas 502 walau localhost sehat. Restart tunnel supaya resolve ulang.
docker compose restart tunnel
docker compose ps
# phrase-service menyemai 514 kota saat start, dan di STB itu puluhan detik. Menguji
# terlalu cepat memberi 502 dari nginx yang mudah tertukar dengan kerusakan sungguhan,
# jadi tunggu sampai benar-benar siap daripada menebak lamanya.
printf 'menunggu phrase-service'
i=0
until curl -fsS "http://localhost:${GATEWAY_PORT:-80}/api/health/phrase-service" >/dev/null 2>&1; do
  i=$((i + 1))
  [ "$i" -gt 40 ] && { echo " tidak siap setelah 120 detik"; docker compose logs --tail 30 phrase-service; exit 1; }
  printf '.'
  sleep 3
done
echo ' siap'
curl -fsS "http://localhost:${GATEWAY_PORT:-80}/api/health" && echo
curl -fsS https://lingogo.stei.site/api/health && echo
docker compose logs phrase-service 2>&1 | grep '\[seed\]' | tail -3
docker stats --no-stream
free -h
