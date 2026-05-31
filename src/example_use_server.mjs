// server.mjs
import WebhookServer from './webhook-server.mjs';

// Создаем экземпляр сервера
const server = new WebhookServer({
  port: 4040,
  host: '0.0.0.0',
  webhook: {
    recipientHeader: 'X-Webhook-Recipients',
  },
});

// Настраиваем обработчики ПОСЛЕ инициализации

// 1. Добавляем обработчик для GET /health
server.get(async (req, res, body, url, config) => {
  if (url.pathname === '/health') {
    return {
      statusCode: 200,
      body: {
        status: 'healthy',
        timestamp: new Date().toISOString(),
        uptime: process.uptime(),
        handlers: server.getHandlers(),
      },
    };
  }
  return null;
});

// 2. Добавляем обработчик для GET /info
server.get(async (req, res, body, url, config) => {
  if (url.pathname === '/info') {
    return {
      statusCode: 200,
      body: {
        name: 'Webhook Server',
        version: '1.0.0',
        endpoints: {
          webhook: 'POST /webhook',
          health: 'GET /health',
          info: 'GET /info',
        },
        configuration: config,
        handlers: server.getHandlers(),
      },
    };
  }
  return null;
});

// 3. Создаем и добавляем обработчик для webhook
const webhookProcessor = async (data, recipients, req, config) => {
  console.log(`📨 Получен webhook от ${req.socket.remoteAddress}`);
  console.log(`   ➜ Получатели: ${recipients.join(', ')}`);
  
  // Конвертируем в YAML
  const yamlData = WebhookServer.jsonToYaml(data);
  console.log(`   ➜ YAML:\n${yamlData}`);
  
  // Сохраняем в файл
  const fs = await import('fs');
  fs.writeFileSync(`webhook-${Date.now()}.yaml`, yamlData);
  
  return {
    statusCode: 200,
    body: {
      status: 'success',
      message: 'Webhook processed successfully',
      recipients: recipients,
      timestamp: new Date().toISOString(),
    },
  };
};

const webhookHandler = WebhookServer.createWebhookHandler(webhookProcessor);
server.post(webhookHandler);

// 4. Добавляем простой обработчик для всех GET запросов (fallback)
server.get(async (req, res, body, url, config) => {
  console.log(`GET запрос на ${url.pathname} не обработан специальным обработчиком`);
  return {
    statusCode: 200,
    body: {
      message: 'Default GET handler',
      path: url.pathname,
    },
  };
});

// 5. Запускаем сервер
await server.start();

// 6. Можно добавлять обработчики даже после запуска
setTimeout(() => {
  server.post(async (req, res, body, url, config) => {
    if (url.pathname === '/custom') {
      return {
        statusCode: 200,
        body: { message: 'Custom endpoint added after startup!' },
      };
    }
    return null;
  });
  console.log('✓ Добавлен дополнительный обработчик POST /custom');
}, 5000);

// Graceful shutdown
process.on('SIGINT', async () => {
  console.log('\n🛑 Получен сигнал завершения...');
  await server.stop();
  process.exit(0);
});