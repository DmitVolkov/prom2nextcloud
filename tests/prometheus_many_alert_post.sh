#!/bin/bash

curl -X POST http://localhost:4040/webhook \
  -H "Content-Type: application/json" \
  -H "X-Webhook-Recipients: divolkov@vpglaserone.ru" \
  -d '{
    "status": "firing",
    "alerts": [
      {
        "labels": {
          "alertname": "Disk Space Low",
          "instance": "server01",
          "severity": "warning"
        },
        "annotations": {
          "description": "Disk space is only 15% free"
        },
        "startsAt": "2024-01-15T10:00:00Z"
      },
      {
        "labels": {
          "alertname": "Memory High",
          "instance": "server02",
          "severity": "critical"
        },
        "annotations": {
          "description": "Memory usage is 95%"
        },
        "startsAt": "2024-01-15T10:05:00Z"
      }
    ]
  }'