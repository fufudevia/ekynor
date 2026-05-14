"""
Configuration Celery — broker Redis, backend Redis.
Changer REDIS_URL dans l'env pour pointer vers un Redis distant.
"""

import os
from celery import Celery

REDIS_URL = os.getenv("REDIS_URL", "redis://localhost:6379/0")
REDIS_BACKEND = os.getenv("REDIS_BACKEND", "redis://localhost:6379/1")

celery_app = Celery(
    "ekynor",
    broker=REDIS_URL,
    backend=REDIS_BACKEND,
    include=["workers.tasks"],
)

celery_app.conf.update(
    task_serializer="json",
    accept_content=["json"],
    result_serializer="json",
    timezone="UTC",
    enable_utc=True,
    task_track_started=True,
    task_acks_late=True,
    worker_prefetch_multiplier=1,
    result_expires=3600 * 24,
    # Fail fast si Redis est inaccessible (évite de bloquer l'event loop)
    broker_transport_options={
        "socket_timeout": 5,
        "socket_connect_timeout": 5,
        "socket_keepalive": True,
        "retry_on_timeout": False,
    },
    broker_connection_retry_on_startup=False,
    broker_connection_max_retries=1,
)
