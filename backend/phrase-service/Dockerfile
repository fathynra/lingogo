FROM python:3.12-slim
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1
WORKDIR /srv
# requirements.lock mengunci versi DAN hash tiap roda, termasuk dependensi turunan.
# --require-hashes menolak berkas yang tidak cocok, --only-binary mencegah pip
# menjalankan setup.py dari sumber yang belum diperiksa.
COPY requirements.txt requirements.lock ./
RUN pip install --no-cache-dir --only-binary :all: --require-hashes -r requirements.lock
COPY app ./app
RUN useradd -r -u 1001 svc && mkdir -p /data && chown svc /data
USER svc
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --retries=3 \
  CMD python -c "import urllib.request;urllib.request.urlopen('http://127.0.0.1:8000/health')" || exit 1
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "1"]
