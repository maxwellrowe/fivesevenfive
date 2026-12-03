#!/bin/sh
set -eu
container="haiku-check-$$"
trap 'docker rm -fv "$container" >/dev/null 2>&1 || true' EXIT
docker run -d --name "$container" -p 127.0.0.1:8082:8080 \
    -e HAIKU_ORIGIN=http://localhost:8082 -e HAIKU_SECURE_COOKIES=0 \
    -v /data haiku
for attempt in $(seq 1 30); do
    if curl -fsS http://localhost:8082/healthz; then break; fi
    sleep 1
done
curl -fsS http://localhost:8082/healthz
curl -fsS http://localhost:8082/api/bootstrap >/dev/null
for path in / /style.css /assets/bootstrap.min.css; do
    test "$(curl -s -o /dev/null -w '%{http_code}' "http://localhost:8082$path")" = 200
done
for path in /server/bootstrap.php /.data/haiku.sqlite /Dockerfile /router.php /index.php; do
    test "$(curl -s -o /dev/null -w '%{http_code}' "http://localhost:8082$path")" = 404
done
docker exec "$container" sh -c 'test -s /data/haiku.sqlite && test -d /data/sessions'
echo 'PASS: production routing, private paths, health, and persistent data location.'
