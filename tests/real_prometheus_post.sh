#!/bin/bash

curl -X POST http://localhost:4040/webhook \
  -H "Content-Type: application/json" \
  -H "X-Webhook-Recipients: divolkov@vpglaserone.ru" \
  -d @- << 'EOF'
{
  "receiver": "webhook",
  "status": "firing",
  "alerts": [
    {
      "status": "firing",
      "labels": {
        "alertname": "InstanceDown",
        "instance": "localhost:9090",
        "job": "prometheus",
        "severity": "critical"
      },
      "annotations": {
        "description": "Prometheus instance on localhost:9090 has been down for more than 1 minute.",
        "summary": "Instance localhost:9090 down"
      },
      "startsAt": "2024-01-15T10:00:00Z",
      "endsAt": "0001-01-01T00:00:00Z",
      "generatorURL": "http://localhost:9090/graph?g0.expr=up%7Bjob%3D%22prometheus%22%7D&g0.tab=1"
    }
  ],
  "groupLabels": {
    "alertname": "InstanceDown"
  },
  "commonLabels": {
    "alertname": "InstanceDown",
    "job": "prometheus",
    "severity": "critical"
  },
  "commonAnnotations": {
    "description": "Prometheus instance on localhost:9090 has been down for more than 1 minute.",
    "summary": "Instance localhost:9090 down"
  },
  "externalURL": "http://localhost:9093",
  "version": "4",
  "groupKey": "{}:{alertname=\"InstanceDown\"}",
  "truncatedAlerts": 0
}
EOF