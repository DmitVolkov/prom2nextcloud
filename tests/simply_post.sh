#!/bin/bash

curl -X POST http://localhost:4040/webhook \
  -H "Content-Type: application/json" \
  -H "X-Webhook-Recipients: divolkov@vpglaserone.ru" \
  -d '{"test": "Hello World", "status": "ok"}'