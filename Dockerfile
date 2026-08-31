FROM php:8.4-apache

WORKDIR /var/www/html

COPY . /var/www/html/
COPY docker/apache-render.conf /etc/apache2/conf-available/cronograma-render.conf
COPY docker/render-entrypoint.sh /usr/local/bin/render-entrypoint

RUN a2enconf cronograma-render \
    && chmod +x /usr/local/bin/render-entrypoint \
    && mkdir -p /var/www/html/dados \
    && chown -R www-data:www-data /var/www/html

EXPOSE 10000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD php -r 'exit(@file_get_contents("http://127.0.0.1:" . (getenv("PORT") ?: "10000") . "/") === false ? 1 : 0);'

CMD ["render-entrypoint"]
