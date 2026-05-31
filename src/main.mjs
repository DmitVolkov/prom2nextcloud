import os from 'os';
import config from './config_app.mjs';
import shutdownHandler from './shutdown_handler.mjs';
import WebhookServer from './webhook-server.mjs';
import NextcloudNotifications from './nextcloud-notifications.mjs';

let server = null;
let nextcloud = null;

// Функция для форматирования сообщения из webhook
function formatWebhookMessage(webhookData, sourceIp) {
  const hostname = os.hostname();
  let message = '';

  // Статус алерта
  if (webhookData.status) {
    const statusIcon = webhookData.status === 'firing' ? '🚨' : '✅';
    message += `${statusIcon} Статус: ${webhookData.status.toUpperCase()}\n\n`;
  }

  // Информация о сервере и времени
  message += `💻 Сервер: ${hostname}\n`;
  message += `📡 Источник: ${sourceIp}\n`;
  message += `⏰ Время: ${new Date().toLocaleString('ru-RU')}\n\n`;

  // Информация об алертах
  if (webhookData.alerts && Array.isArray(webhookData.alerts)) {
    message += `⚠️ Алерты (${webhookData.alerts.length} шт.):\n`;
    message += '─'.repeat(40) + '\n\n';

    webhookData.alerts.forEach((alert, index) => {
      message += `📌 Алерт ${index + 1}:\n`;

      if (alert.labels) {
        if (alert.labels.alertname) message += `   Название: ${alert.labels.alertname}\n`;
        if (alert.labels.severity) message += `   Важность: ${alert.labels.severity}\n`;
        if (alert.labels.instance) message += `   Инстанс: ${alert.labels.instance}\n`;
        if (alert.labels.job) message += `   Job: ${alert.labels.job}\n`;
      }

      if (alert.annotations) {
        if (alert.annotations.summary) message += `   Кратко: ${alert.annotations.summary}\n`;
        if (alert.annotations.description) message += `   Описание: ${alert.annotations.description}\n`;
      }

      if (alert.startsAt) {
        message += `   Начало: ${new Date(alert.startsAt).toLocaleString('ru-RU')}\n`;
      }

      if (alert.endsAt && alert.endsAt !== '0001-01-01T00:00:00Z') {
        message += `   Конец: ${new Date(alert.endsAt).toLocaleString('ru-RU')}\n`;
      }

      message += '\n';
    });
  } else {
    message += `📦 Данные:\n${JSON.stringify(webhookData, null, 2)}\n`;
  }

  return message;
}

async function initializeWebServer() {
  server = new WebhookServer({
    port: config.port || config.server_config?.port || 4040,
    host: config.host || config.server_config?.host || '0.0.0.0',
    ssl: config.server_config?.ssl || { enabled: false },
  });

  // Обработчик для вебхуков Prometheus
  server.post(async (req, res, body, url, config) => {
    if (url.pathname !== '/webhook') {
      return null;
    }

    console.log(`\n📨 Получен webhook от ${req.socket.remoteAddress}`);
    console.log(`⏰ Время: ${new Date().toLocaleString()}`);

    // 1. Проверяем заголовок с получателями
    const recipientHeaderName = config.webhook.recipientHeader;
    const headerKey = recipientHeaderName.toLowerCase();

    if (!req.headers[headerKey]) {
      console.error(`❌ Заголовок "${recipientHeaderName}" отсутствует`);
      return {
        statusCode: 417,
        body: {
          status: 'Expectation Failed',
          error: `Missing header: ${recipientHeaderName}`,
          timestamp: new Date().toISOString(),
        },
      };
    }

    // Получаем список получателей
    let recipients = req.headers[headerKey];
    const recipientList = recipients
      .split(',')
      .map((r) => r.trim())
      .filter((r) => r);

    if (recipientList.length === 0) {
      console.error(`❌ Список получателей пуст`);
      return {
        statusCode: 417,
        body: {
          status: 'Expectation Failed',
          error: 'No recipients specified',
          timestamp: new Date().toISOString(),
        },
      };
    }

    console.log(`📋 Получатели (${recipientList.length}): ${recipientList.join(', ')}`);

    // 2. Проверяем Nextcloud
    if (nextcloud === null) {
      console.error(`❌ Nextcloud клиент не инициализирован`);
      return {
        statusCode: 500,
        body: {
          status: 'Internal Error',
          error: 'Nextcloud client not initialized',
          timestamp: new Date().toISOString(),
        },
      };
    }

    // 3. Парсим и форматируем сообщение
    let webhookData;
    let formattedMessage = '';

    try {
      webhookData = JSON.parse(body);
      console.log(`✅ JSON успешно распарсен`);
      formattedMessage = formatWebhookMessage(webhookData, req.socket.remoteAddress);
    } catch (parseError) {
      console.error(`❌ Ошибка парсинга JSON: ${parseError.message}`);
      formattedMessage = `Получены сырые данные:\n\`\`\`\n${body}\n\`\`\``;
    }

    // 4. Отправляем персональные сообщения каждому получателю
    console.log(`\n🚀 Начинаем отправку персональных сообщений ${recipientList.length} получателям...`);
    const startTime = Date.now();

    const subject = `📊 Webhook от ${req.socket.remoteAddress}`;

    // Отправляем каждому получателю персональное сообщение
    const results = [];
    for (const recipient of recipientList) {
      const recipientStartTime = Date.now();
      console.log(`\n📤 [${recipient}] Отправка персонального сообщения...`);

      try {
        // Отправляем DIRECT сообщение конкретному пользователю
        const result = await nextcloud.sendDirectMessage(recipient, subject, formattedMessage);

        const duration = Date.now() - recipientStartTime;

        if (result && result.success) {
          console.log(`✅ [${recipient}] Успешно отправлено (${duration}ms)`);
          console.log(`   📍 Комната: ${result.roomToken}`);
          if (result.isFallback) {
            console.log(`   ⚠️ Внимание: Использован запасной режим (сообщение в общей комнате)`);
          } else if (result.isNewRoom) {
            console.log(`   ✨ Создана новая комната`);
          } else {
            console.log(`   📝 Использована существующая комната`);
          }

          results.push({
            recipient,
            success: true,
            error: null,
            duration: duration,
            roomToken: result.roomToken,
            isNewRoom: result.isNewRoom,
            isFallback: result.isFallback,
          });
        } else {
          console.error(`❌ [${recipient}] Ошибка отправки: ${result?.error || 'Unknown error'} (${duration}ms)`);
          results.push({
            recipient,
            success: false,
            error: result?.error || 'Unknown error',
            duration: duration,
          });
        }
      } catch (error) {
        const duration = Date.now() - recipientStartTime;
        console.error(`❌ [${recipient}] Исключение: ${error.message} (${duration}ms)`);
        results.push({
          recipient,
          success: false,
          error: error.message,
          duration: duration,
        });
      }

      // Задержка между отправками чтобы не перегружать сервер
      if (recipientList.length > 1) {
        await new Promise((resolve) => setTimeout(resolve, 500));
      }
    }

    const totalDuration = Date.now() - startTime;
    const successCount = results.filter((r) => r.success).length;
    const failedCount = results.filter((r) => !r.success).length;

    console.log(`\n${'═'.repeat(60)}`);
    console.log(`📊 ИТОГОВЫЙ РЕЗУЛЬТАТ:`);
    console.log(`${'═'.repeat(60)}`);
    console.log(`   👥 Получателей: ${recipientList.length}`);
    console.log(`   ✅ Успешно: ${successCount}`);
    console.log(`   ❌ Ошибок: ${failedCount}`);
    console.log(`   ⏱️  Общее время: ${totalDuration}ms`);

    if (successCount > 0) {
      console.log(`   📊 Среднее время: ${Math.round(totalDuration / recipientList.length)}ms на получателя`);
    }

    console.log(`\n📋 ДЕТАЛИ ПО КАЖДОМУ ПОЛУЧАТЕЛЮ:`);
    results.forEach((result) => {
      const statusIcon = result.success ? '✅' : '❌';
      let details = `${statusIcon} ${result.recipient}`;
      if (result.success) {
        details += ` → успешно`;
        if (result.roomToken) {
          details += ` [комната: ${result.roomToken}]`;
        }
        if (result.isFallback) {
          details += ` [FALLBACK]`;
        }
      } else {
        details += ` → ошибка: ${result.error}`;
      }
      details += ` (${result.duration}ms)`;
      console.log(`   ${details}`);
    });
    console.log(`${'═'.repeat(60)}`);

    // Формируем ответ
    if (successCount === 0) {
      return {
        statusCode: 503,
        body: {
          status: 'Service Unavailable',
          message: 'Failed to send all notifications',
          stats: {
            total: recipientList.length,
            successful: successCount,
            failed: failedCount,
            total_duration_ms: totalDuration,
          },
          results: results,
          timestamp: new Date().toISOString(),
        },
      };
    } else if (failedCount > 0) {
      return {
        statusCode: 207,
        body: {
          status: 'Partial Success',
          message: `Sent to ${successCount} of ${recipientList.length} recipients`,
          stats: {
            total: recipientList.length,
            successful: successCount,
            failed: failedCount,
            total_duration_ms: totalDuration,
          },
          results: results,
          timestamp: new Date().toISOString(),
        },
      };
    } else {
      return {
        statusCode: 200,
        body: {
          status: 'ok',
          message: `Successfully sent to all ${successCount} recipients`,
          stats: {
            total: recipientList.length,
            successful: successCount,
            failed: failedCount,
            total_duration_ms: totalDuration,
            average_duration_ms: Math.round(totalDuration / recipientList.length),
          },
          results: results,
          timestamp: new Date().toISOString(),
        },
      };
    }
  });

  await server.start();
}

async function initializeClientNextcloud() {
  try {
    console.log('🔧 Инициализация клиента Nextcloud...');

    nextcloud = new NextcloudNotifications(
      config.nextcloudUrl || config.nextcloud_config?.url,
      config.nextcloudLogin || config.nextcloud_config?.login,
      config.nextcloudPassword || config.nextcloud_config?.password_token,
    );

    console.log('🔍 Проверка подключения к Nextcloud...');
    const connectionCheck = await nextcloud.checkConnection();

    if (!connectionCheck.success) {
      throw new Error(connectionCheck.error || 'Неизвестная ошибка подключения');
    }

    console.log(`✅ Подключено к Nextcloud v${connectionCheck.version}`);

    // Диагностика API (опционально, можно закомментировать)
    await nextcloud.diagnoseTalkAPI();

    console.log('💬 Получение списка Talk комнат...');
    const talkRooms = await nextcloud.getTalkRooms();

    if (talkRooms && talkRooms.success) {
      console.log(`✅ Найдено комнат Talk: ${talkRooms.rooms?.length || 0}`);

      if (talkRooms.rooms && talkRooms.rooms.length > 0) {
        console.log('📋 Список доступных комнат:');
        talkRooms.rooms.slice(0, 5).forEach((room, index) => {
          const roomType = room.type === 1 ? '🔒 Direct' : room.type === 2 ? '👥 Group' : '📢 Public';
          console.log(
            `   ${index + 1}. ${roomType} ${room.name || room.displayName || 'Без названия'} (${room.token || room.id})`,
          );
        });
        if (talkRooms.rooms.length > 5) {
          console.log(`   ... и еще ${talkRooms.rooms.length - 5} комнат`);
        }
      } else {
        console.log('⚠️ Нет доступных Talk комнат');
      }

      return talkRooms;
    } else {
      console.warn(`⚠️ Не удалось получить комнаты Talk: ${talkRooms?.error || 'Неизвестная ошибка'}`);
      return {
        success: false,
        error: talkRooms?.error || 'Не удалось получить комнаты',
        rooms: [],
      };
    }
  } catch (error) {
    console.error('❌ Ошибка при инициализации Nextcloud клиента:');
    console.error(`   ${error.message}`);

    if (error.stack && process.env.DEBUG === 'true') {
      console.error('   Stack trace:', error.stack);
    }

    return {
      success: false,
      error: error.message,
      rooms: [],
    };
  }
}

async function main() {
  console.log('═'.repeat(60));
  console.log('🚀 Запуск Prometheus Webhook to Nextcloud Bridge');
  console.log('═'.repeat(60));

  if (!config.validateConfig()) {
    console.error('❌ Invalid configuration. Exiting...');
    process.exit(1);
  }

  config.printAll();

  await initializeWebServer();

  const nextcloudResult = await initializeClientNextcloud();

  if (!nextcloudResult.success) {
    console.warn('⚠️ Nextcloud клиент инициализирован с ошибками');
    console.warn(`   Ошибка: ${nextcloudResult.error}`);
    console.warn('   Webhook сервер будет запущен, но уведомления могут не работать');
  } else {
    console.log('✅ Nextcloud клиент готов к работе');
  }

  console.log('\n✨ Сервер успешно запущен и готов к работе!');
  console.log('📝 Нажмите Ctrl+C для остановки сервера\n');
}

// Регистрация обработчиков graceful shutdown
shutdownHandler.register('stop-webhook-server', async () => {
  if (server && server.isRunning) {
    console.log('🛑 Останавливаем webhook сервер...');
    await server.stop();
    console.log('✅ Webhook сервер остановлен');
  }
});

shutdownHandler.register('clear-config-data', () => {
  if (config && typeof config.clearSensitiveData === 'function') {
    console.log('🧹 Очищаем чувствительные данные...');
    config.clearSensitiveData();
  }
});

// Запуск основной логики
main().catch((error) => {
  console.error('❌ Необработанная ошибка:', error);
  if (error.stack && process.env.DEBUG === 'true') {
    console.error('Stack trace:', error.stack);
  }
  process.exit(1);
});
