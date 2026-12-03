FROM php:8.4-apache-bookworm

RUN apt-get update \
    && apt-get install -y --no-install-recommends libonig-dev libsqlite3-dev libjpeg62-turbo-dev libpng-dev libwebp-dev \
    && docker-php-ext-configure gd --with-jpeg --with-webp \
    && docker-php-ext-install -j"$(nproc)" mbstring pdo_sqlite gd opcache \
    && a2dismod -f mpm_event mpm_worker \
    && a2enmod mpm_prefork rewrite \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY router.php index.html brand.html app.js accounts.js theme.js style.css ./
COPY assets ./assets
COPY server ./server
COPY deploy/apache.conf /etc/apache2/sites-available/000-default.conf
COPY deploy/php.ini /usr/local/etc/php/conf.d/haiku.ini
COPY deploy/start.sh /usr/local/bin/haiku-start
RUN printf 'Listen ${PORT}\n' > /etc/apache2/ports.conf \
    && printf '<?php require "/app/router.php";\n' > /var/www/html/index.php \
    && chmod +x /usr/local/bin/haiku-start

ENV PORT=8080 HAIKU_DATA_DIR=/data HAIKU_SECURE_COOKIES=1
EXPOSE 8080
CMD ["haiku-start"]
