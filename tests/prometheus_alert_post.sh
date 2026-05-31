#!/bin/bash

curl -X POST http://localhost:4040/webhook \
  -H "Content-Type: application/json" \
  -H "X-Webhook-Recipients: divolkov@vpglaserone.ru, vavdonkin@vpglaserone.ru" \
  -d '{
    "status": "firing",
    "alerts": [
      {
        "labels": {
          "alertname": "High CPU Usage",
          "instance": "server01",
          "job": "node_exporter",
          "severity": "critical"
        },
        "annotations": {
          "summary": "CPU usage is above 90%",
          "description": "CPU usage on server01 has been above 90% for 5 minutes"
        },
        "startsAt": "2024-01-15T10:00:00Z",
        "endsAt": "0001-01-01T00:00:00Z",
        "generatorURL": "http://prometheus.example.com/graph"
      }
    ],
    "groupLabels": {
      "alertname": "High CPU Usage"
    },
    "commonLabels": {
      "severity": "critical"
    },
    "commonAnnotations": {
      "summary": "High CPU Usage Alert"
    }
  }'
