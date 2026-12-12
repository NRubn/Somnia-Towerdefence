FROM php:8.3-apache

# Document Root auf public/ setzen, damit app/ und data/ nicht ausgeliefert werden
ENV APACHE_DOCUMENT_ROOT=/var/www/html/public
RUN sed -ri -e 's!/var/www/html!${APACHE_DOCUMENT_ROOT}!g' /etc/apache2/sites-available/*.conf \
 && sed -ri -e 's!/var/www/!${APACHE_DOCUMENT_ROOT}!g' /etc/apache2/apache2.conf /etc/apache2/conf-available/*.conf \
 && a2enmod rewrite headers \
 && printf '<Directory ${APACHE_DOCUMENT_ROOT}>\n    AllowOverride All\n</Directory>\n' > /etc/apache2/conf-available/somnia.conf \
 && a2enconf somnia

COPY . /var/www/html/
RUN chmod +x /var/www/html/docker/entrypoint.sh \
 && mkdir -p /var/www/html/data

# Datenbank (SQLite) liegt zur Laufzeit im gemounteten Ordner data/ (siehe docker-compose.yml)
VOLUME ["/var/www/html/data"]

ENTRYPOINT ["/var/www/html/docker/entrypoint.sh"]
CMD ["apache2-foreground"]
