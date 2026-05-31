import fetch from 'node-fetch';
import os from 'os';
import https from 'https';

class NextcloudNotifications {
  constructor(baseUrl, username, passwordOrToken) {
    this.baseUrl = baseUrl.replace(/\/$/, '');
    this.username = username;
    this.password = passwordOrToken;
    this.hostname = os.hostname();

    this.agent = new https.Agent({
      rejectUnauthorized: false,
    });
  }

  createHeaders() {
    const auth = Buffer.from(`${this.username}:${this.password}`).toString('base64');

    return {
      'OCS-APIRequest': 'true',
      'Content-Type': 'application/json',
      Accept: 'application/json',
      Authorization: `Basic ${auth}`,
    };
  }

  async makeRequest(url, options = {}) {
    const defaultOptions = {
      agent: this.agent,
      timeout: 30000,
      headers: this.createHeaders(),
      ...options,
    };

    const response = await fetch(url, defaultOptions);
    return response;
  }

  async checkConnection() {
    try {
      const response = await this.makeRequest(`${this.baseUrl}/status.php`, {
        method: 'GET',
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const data = await response.json();
      return {
        success: true,
        version: data.version,
        server: data,
      };
    } catch (error) {
      return {
        success: false,
        error: error.message,
      };
    }
  }

  async getTalkRooms() {
    try {
      const response = await this.makeRequest(`${this.baseUrl}/ocs/v2.php/apps/spreed/api/v4/room`, {
        method: 'GET',
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const data = await response.json();
      return {
        success: true,
        rooms: data.ocs.data,
      };
    } catch (error) {
      console.error(`❌ Ошибка получения списка комнат Talk: ${error.message}`);
      return {
        success: false,
        error: error.message,
      };
    }
  }

  // НОВЫЙ МЕТОД: Создание прямой комнаты через правильный API
  async createDirectRoom(userId) {
    try {
      console.log(`🔨 Создание прямой комнаты для ${userId}...`);

      // Извлекаем имя пользователя без домена
      const username = userId.split('@')[0];

      // Пробуем разные варианты создания комнаты
      const createUrl = `${this.baseUrl}/ocs/v2.php/apps/spreed/api/v4/room`;

      // Вариант 1: Используем правильный формат для Nextcloud 33
      let response = await this.makeRequest(createUrl, {
        method: 'POST',
        headers: {
          ...this.createHeaders(),
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
          roomType: '1',
          invite: username,
        }).toString(),
      });

      // Вариант 2: Пробуем с полным email
      if (!response.ok) {
        console.log(`   Пробуем с полным email...`);
        response = await this.makeRequest(createUrl, {
          method: 'POST',
          headers: {
            ...this.createHeaders(),
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: new URLSearchParams({
            roomType: '1',
            invite: userId,
          }).toString(),
        });
      }

      // Вариант 3: Пробуем JSON формат
      if (!response.ok) {
        console.log(`   Пробуем JSON формат...`);
        response = await this.makeRequest(createUrl, {
          method: 'POST',
          body: JSON.stringify({
            roomType: 1,
            invite: username,
          }),
        });
      }

      if (response.ok) {
        const data = await response.json();
        const newToken = data.ocs.data.token;
        console.log(`✅ Создана новая комната: ${newToken}`);

        // Небольшая задержка, чтобы комната успела создаться
        await new Promise((resolve) => setTimeout(resolve, 1000));

        return {
          success: true,
          token: newToken,
        };
      } else {
        const errorText = await response.text();
        console.error(`❌ Ошибка создания комнаты: ${response.status} - ${errorText}`);
        return {
          success: false,
          error: `HTTP ${response.status}: ${errorText}`,
        };
      }
    } catch (error) {
      console.error(`❌ Исключение при создании комнаты: ${error.message}`);
      return {
        success: false,
        error: error.message,
      };
    }
  }

  // НОВЫЙ МЕТОД: Поиск комнаты по имени пользователя
  async findRoomByUser(userId) {
    try {
      const roomsResponse = await this.getTalkRooms();
      if (!roomsResponse.success) {
        return null;
      }

      const rooms = roomsResponse.rooms;
      const username = userId.split('@')[0].toLowerCase();

      // Ищем прямую комнату (type === 1)
      for (const room of rooms) {
        if (room.type === 1) {
          const roomName = (room.name || room.displayName || '').toLowerCase();

          // Проверяем по имени комнаты
          if (roomName === username || roomName.includes(username)) {
            console.log(`✅ Найдена комната по имени: ${room.token} (${room.displayName})`);
            return {
              success: true,
              token: room.token,
              existing: true,
            };
          }

          // Проверяем участников комнаты
          try {
            const participantsResponse = await this.makeRequest(
              `${this.baseUrl}/ocs/v2.php/apps/spreed/api/v4/room/${room.token}/participants`,
              { method: 'GET' },
            );

            if (participantsResponse.ok) {
              const participantsData = await participantsResponse.json();
              const participants = participantsData.ocs.data;

              const found = participants.find(
                (p) =>
                  p.userId === userId ||
                  p.userId === username ||
                  (p.displayName && p.displayName.toLowerCase() === username),
              );

              if (found) {
                console.log(`✅ Найдена комната по участнику: ${room.token} (${room.displayName})`);
                return {
                  success: true,
                  token: room.token,
                  existing: true,
                };
              }
            }
          } catch (error) {
            continue;
          }
        }
      }

      return null;
    } catch (error) {
      console.error(`❌ Ошибка поиска комнаты: ${error.message}`);
      return null;
    }
  }

  // ОСНОВНОЙ МЕТОД: Получение или создание комнаты (улучшенная версия)
  async getOrCreateDirectRoom(userId) {
    try {
      // 1. Сначала ищем существующую комнату
      console.log(`🔍 Поиск комнаты для ${userId}...`);
      const existingRoom = await this.findRoomByUser(userId);

      if (existingRoom) {
        return existingRoom;
      }

      // 2. Если комната не найдена, создаем новую
      console.log(`🆕 Комната не найдена, создаем новую для ${userId}...`);
      const newRoom = await this.createDirectRoom(userId);

      if (newRoom.success) {
        return {
          success: true,
          token: newRoom.token,
          existing: false,
        };
      }

      // 3. Если создать не удалось, показываем диагностику
      console.error(`❌ Не удалось создать комнату для ${userId}`);

      // Показываем список доступных комнат для диагностики
      const roomsResponse = await this.getTalkRooms();
      if (roomsResponse.success) {
        console.log(`\n📋 Доступные комнаты (${roomsResponse.rooms.length}):`);
        roomsResponse.rooms.forEach((room) => {
          const roomType = room.type === 1 ? '🔒 Direct' : room.type === 2 ? '👥 Group' : '📢 Public';
          console.log(`   ${roomType}: ${room.displayName} (${room.token})`);
        });
      }

      return {
        success: false,
        error: `Cannot find or create room for ${userId}`,
      };
    } catch (error) {
      console.error(`❌ Ошибка: ${error.message}`);
      return {
        success: false,
        error: error.message,
      };
    }
  }

  // Упрощенная версия для тестирования (создает комнату если нужно)
  async getOrCreateDirectRoomSimple(userId) {
    try {
      const roomsResponse = await this.getTalkRooms();
      if (!roomsResponse.success) {
        throw new Error('Не удалось получить список комнат');
      }

      const rooms = roomsResponse.rooms;
      const username = userId.split('@')[0];

      // Ищем существующую комнату
      for (const room of rooms) {
        if (room.type === 1) {
          const roomName = (room.name || room.displayName || '').toLowerCase();
          if (roomName === username.toLowerCase() || roomName.includes(username.toLowerCase())) {
            console.log(`✅ Используем существующую комнату: ${room.token}`);
            return {
              success: true,
              token: room.token,
              existing: true,
            };
          }
        }
      }

      // Создаем новую комнату через веб-интерфейс (API не работает)
      console.log(`⚠️ Комната для ${username} не найдена.`);
      console.log(`💡 Пожалуйста, создайте комнату вручную через веб-интерфейс Nextcloud Talk:`);
      console.log(`   1. Откройте Nextcloud`);
      console.log(`   2. Перейдите в приложение Talk`);
      console.log(`   3. Нажмите "Новая беседа" -> "Прямое сообщение"`);
      console.log(`   4. Введите пользователя: ${userId}`);
      console.log(`   5. Создайте беседу`);

      return {
        success: false,
        error: `Room not found for ${userId}. Please create it manually.`,
      };
    } catch (error) {
      return {
        success: false,
        error: error.message,
      };
    }
  }

  async sendTalkMessage(roomToken, message) {
    try {
      const payload = {
        message: message,
        actorDisplayName: `Система (${this.hostname})`,
      };

      const response = await this.makeRequest(`${this.baseUrl}/ocs/v2.php/apps/spreed/api/v1/chat/${roomToken}`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`HTTP ${response.status}: ${response.statusText}. Response: ${errorText}`);
      }

      const data = await response.json();
      return {
        success: true,
        data: data,
      };
    } catch (error) {
      console.error(`❌ Ошибка отправки сообщения:`, error.message);
      return {
        success: false,
        error: error.message,
      };
    }
  }

  // ОСНОВНОЙ МЕТОД для отправки личного сообщения
  async sendDirectMessage(userId, subject, message) {
    try {
      console.log(`📨 Отправка личного сообщения пользователю ${userId}...`);

      const roomResult = await this.getOrCreateDirectRoom(userId);

      if (!roomResult.success) {
        console.error(`❌ Не удалось получить комнату для ${userId}`);
        return {
          success: false,
          error: roomResult.error,
        };
      }

      const fullMessage = `**${subject}**\n\n${message}`;
      const sendResult = await this.sendTalkMessage(roomResult.token, fullMessage);

      if (!sendResult.success) {
        return {
          success: false,
          error: sendResult.error,
        };
      }

      console.log(`✅ Сообщение отправлено в комнату ${roomResult.token} для ${userId}`);

      return {
        success: true,
        roomToken: roomResult.token,
        isNewRoom: !roomResult.existing,
        isFallback: false,
      };
    } catch (error) {
      console.error(`❌ Ошибка:`, error.message);
      return {
        success: false,
        error: error.message,
      };
    }
  }

  async testTalkConnection() {
    try {
      console.log('🔧 Тестирование подключения к Nextcloud Talk...');
      const roomsResponse = await this.getTalkRooms();

      if (!roomsResponse.success) {
        throw new Error('Не удалось получить список комнат');
      }

      console.log(`✅ Доступно комнат Talk: ${roomsResponse.rooms.length}`);

      roomsResponse.rooms.slice(0, 5).forEach((room) => {
        const roomType = room.type === 1 ? 'Direct' : room.type === 2 ? 'Group' : 'Public';
        console.log(`   📌 ${room.displayName} (${roomType}) - ${room.token}`);
      });

      return {
        success: true,
        roomCount: roomsResponse.rooms.length,
      };
    } catch (error) {
      console.error('❌ Ошибка тестирования Talk:', error.message);
      return {
        success: false,
        error: error.message,
      };
    }
  }

  async diagnoseTalkAPI() {
    console.log('\n🔍 ДИАГНОСТИКА TALK API');
    console.log('═'.repeat(40));

    const endpoints = [
      '/ocs/v2.php/apps/spreed/api/v4/room',
      '/ocs/v2.php/apps/spreed/api/v1/room',
      '/index.php/apps/spreed/api/v4/room',
    ];

    for (const endpoint of endpoints) {
      try {
        const url = `${this.baseUrl}${endpoint}`;
        console.log(`\n📡 Проверка: ${endpoint}`);

        const response = await this.makeRequest(url, { method: 'GET' });
        console.log(`   Статус: ${response.status}`);

        if (response.ok) {
          const data = await response.json();
          console.log(`   ✅ Работает! Найдено комнат: ${data.ocs?.data?.length || 0}`);
        } else {
          const text = await response.text();
          console.log(`   ❌ Ошибка: ${text.substring(0, 100)}`);
        }
      } catch (error) {
        console.log(`   ❌ Исключение: ${error.message}`);
      }
    }

    console.log('\n💡 Версия Nextcloud:');
    try {
      const statusResp = await this.makeRequest(`${this.baseUrl}/status.php`, { method: 'GET' });
      const status = await statusResp.json();
      console.log(`   Version: ${status.version}`);
      console.log(`   Edition: ${status.edition}`);
    } catch (error) {
      console.log(`   Ошибка: ${error.message}`);
    }
  }
}

export default NextcloudNotifications;
