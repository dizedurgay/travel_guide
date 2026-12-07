# OSM içe aktarma araçları: osmium (ayıklama/dışa aktarma), aria2 + curl (indirme), psql (yükleme)
FROM debian:bookworm-slim
RUN apt-get update \
 && apt-get install -y --no-install-recommends osmium-tool aria2 curl ca-certificates postgresql-client \
 && rm -rf /var/lib/apt/lists/*
WORKDIR /data
