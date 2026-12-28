# Der Filter im Container. Gebaut und gestartet wird er am einfachsten mit compose.yaml, dort steht auch, was sich einstellen lässt.
FROM python:3.14-alpine
RUN adduser -D -u 8377 -h /data filter && chmod 700 /data
COPY LICENSE config.example.ini config.example.en.ini /app/
COPY bin /app/bin
COPY spamdizzle /app/spamdizzle
COPY deploy/container.sh /app/deploy/
RUN chmod -R a+rX /app && chmod 755 /app/bin/spamdizzle /app/deploy/container.sh && \
    ln -s /app/bin/spamdizzle /usr/local/bin/spamdizzle && python3 -m compileall -q /app/spamdizzle
USER filter
# Einstellungen und Gelerntes liegen hier, alles andere ist nach einem Update neu
ENV HOME=/data PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1
VOLUME /data
EXPOSE 8377
STOPSIGNAL SIGTERM
HEALTHCHECK --interval=60s --timeout=10s --start-period=60s \
  CMD ["python3", "-c", "import urllib.request as u; u.urlopen('http://127.0.0.1:8377/', timeout=8).read(1)"]
ENTRYPOINT ["/app/deploy/container.sh"]
CMD ["run"]
