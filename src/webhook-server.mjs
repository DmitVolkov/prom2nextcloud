import http from 'http';
import https from 'https';
import fs from 'fs';
import { URL } from 'url';

// Конфигурация по умолчанию
const DEFAULT_CONFIG = {
  port: 4040,
  host: '0.0.0.0',
  ssl: {
    enabled: false,
    key: null,
    cert: null,
  },
  webhook: {
    recipientHeader: 'X-Webhook-Recipients',
  },
};

class WebhookServer {
  constructor(userConfig = {}) {
    // Объединяем конфигурацию
    this.config = {
      ...DEFAULT_CONFIG,
      ...userConfig,
      ssl: {
        ...DEFAULT_CONFIG.ssl,
        ...userConfig.ssl,
      },
      webhook: {
        ...DEFAULT_CONFIG.webhook,
        ...userConfig.webhook,
      },
    };
    
    // Хранилище обработчиков
    this.handlers = {
      GET: [],
      POST: [],
      PUT: [],
      DELETE: [],
      PATCH: [],
      default: [],
    };
    
    this.server = null;
    this.isRunning = false;
  }
  
  // Регистрация обработчика для конкретного метода
  addHandler(method, callback) {
    const methodUpper = method.toUpperCase();
    if (this.handlers[methodUpper]) {
      this.handlers[methodUpper].push(callback);
      console.log(`✓ Зарегистрирован обработчик для ${methodUpper} (всего: ${this.handlers[methodUpper].length})`);
    } else {
      this.handlers.default.push(callback);
      console.log(`✓ Зарегистрирован обработчик для default (всего: ${this.handlers.default.length})`);
    }
    return this; // Для цепочки вызовов
  }
  
  // Регистрация обработчика для GET запросов
  get(callback) {
    return this.addHandler('GET', callback);
  }
  
  // Регистрация обработчика для POST запросов
  post(callback) {
    return this.addHandler('POST', callback);
  }
  
  // Регистрация обработчика для PUT запросов
  put(callback) {
    return this.addHandler('PUT', callback);
  }
  
  // Регистрация обработчика для DELETE запросов
  delete(callback) {
    return this.addHandler('DELETE', callback);
  }
  
  // Регистрация обработчика для PATCH запросов
  patch(callback) {
    return this.addHandler('PATCH', callback);
  }
  
  // Регистрация обработчика для всех методов (fallback)
  all(callback) {
    return this.addHandler('default', callback);
  }
  
  // Удаление обработчика
  removeHandler(method, callback) {
    const methodUpper = method.toUpperCase();
    const targetHandlers = this.handlers[methodUpper] || this.handlers.default;
    const index = targetHandlers.indexOf(callback);
    
    if (index !== -1) {
      targetHandlers.splice(index, 1);
      console.log(`✓ Удален обработчик для ${methodUpper}`);
      return true;
    }
    return false;
  }
  
  // Очистка обработчиков
  clearHandlers(method = null) {
    if (method) {
      const methodUpper = method.toUpperCase();
      if (this.handlers[methodUpper]) {
        this.handlers[methodUpper] = [];
        console.log(`✓ Очищены обработчики для ${methodUpper}`);
      }
    } else {
      Object.keys(this.handlers).forEach(key => {
        this.handlers[key] = [];
      });
      console.log('✓ Очищены все обработчики');
    }
    return this;
  }
  
  // Получение списка обработчиков
  getHandlers() {
    const result = {};
    Object.keys(this.handlers).forEach(method => {
      if (this.handlers[method].length > 0) {
        result[method] = this.handlers[method].length;
      }
    });
    return result;
  }
  
  // Внутренний обработчик запросов
  #createRequestHandler() {
    return async (req, res) => {
      const url = new URL(req.url, `http://${req.headers.host}`);
      const method = req.method;
      const pathname = url.pathname;
      
      console.log(`${new Date().toISOString()} - ${method} ${pathname}`);
      
      // CORS заголовки
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, PATCH, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Webhook-Recipients, *');
      
      // Обработка OPTIONS (preflight)
      if (method === 'OPTIONS') {
        res.writeHead(204);
        res.end();
        return;
      }
      
      // Собираем тело запроса
      let body = '';
      req.on('data', chunk => {
        body += chunk.toString();
      });
      
      req.on('end', async () => {
        try {
          // Получаем обработчики для данного метода
          const methodHandlers = this.handlers[method] || this.handlers.default;
          
          let responseSent = false;
          
          // Если нет обработчиков для метода, возвращаем 404
          if (methodHandlers.length === 0) {
            res.writeHead(404, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({
              error: 'Not Found',
              path: pathname,
              method: method,
              message: 'No handlers registered for this method',
              timestamp: new Date().toISOString(),
            }));
            return;
          }
          
          // Вызываем все зарегистрированные обработчики
          for (const handler of methodHandlers) {
            try {
              const result = await handler(req, res, body, url, this.config);
              
              // Если обработчик вернул ответ, помечаем что ответ уже отправлен
              if (result && result.handled === true) {
                responseSent = true;
                break;
              }
              
              // Если обработчик вернул объект ответа, отправляем его
              if (result && result.statusCode) {
                if (!responseSent) {
                  res.writeHead(result.statusCode, { 'Content-Type': 'application/json' });
                  res.end(JSON.stringify(result.body));
                  responseSent = true;
                  break;
                }
              }
            } catch (handlerError) {
              console.error(`❌ Ошибка в обработчике:`, handlerError);
              // Продолжаем выполнение следующих обработчиков
            }
          }
          
          // Если ни один обработчик не отправил ответ
          if (!responseSent) {
            res.writeHead(404, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({
              error: 'Not Found',
              path: pathname,
              method: method,
              message: 'No handler processed this request',
              timestamp: new Date().toISOString(),
            }));
          }
          
        } catch (error) {
          console.error('❌ Ошибка обработки запроса:', error);
          if (!res.headersSent) {
            res.writeHead(500, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({
              error: 'Internal Server Error',
              message: error.message,
              timestamp: new Date().toISOString(),
            }));
          }
        }
      });
    };
  }
  
  // Запуск сервера
  async start() {
    if (this.isRunning) {
      console.log('⚠️ Сервер уже запущен');
      return this;
    }
    
    const requestHandler = this.#createRequestHandler();
    
    // Создаем сервер
    if (this.config.ssl.enabled && this.config.ssl.key && this.config.ssl.cert) {
      let key, cert;
      try {
        key = fs.readFileSync(this.config.ssl.key);
        cert = fs.readFileSync(this.config.ssl.cert);
      } catch (error) {
        throw new Error(`Failed to read SSL certificates: ${error.message}`);
      }
      
      this.server = https.createServer({ key, cert }, requestHandler);
      console.log('🔒 HTTPS сервер');
    } else {
      this.server = http.createServer(requestHandler);
      console.log('🌐 HTTP сервер');
    }
    
    return new Promise((resolve, reject) => {
      this.server.listen(this.config.port, this.config.host, () => {
        this.isRunning = true;
        console.log(`\n🚀 Webhook сервер запущен:`);
        console.log(`   ➜ Адрес: ${this.config.ssl.enabled ? 'https' : 'http'}://${this.config.host}:${this.config.port}`);
        console.log(`   ➜ Заголовок получателей: ${this.config.webhook.recipientHeader}`);
        console.log(`   ➜ Зарегистрированные обработчики:`);
        
        Object.keys(this.handlers).forEach(method => {
          if (this.handlers[method].length > 0) {
            console.log(`      - ${method}: ${this.handlers[method].length} обработчик(ов)`);
          }
        });
        
        console.log(`\n✓ Сервер готов к приему запросов\n`);
        resolve(this);
      });
      
      this.server.on('error', (error) => {
        console.error('❌ Ошибка сервера:', error);
        reject(error);
      });
    });
  }
  
  // Остановка сервера
  async stop() {
    if (!this.server || !this.isRunning) {
      console.log('⚠️ Сервер не запущен');
      return this;
    }
    
    return new Promise((resolve, reject) => {
      this.server.close((error) => {
        if (error) {
          reject(error);
        } else {
          this.isRunning = false;
          console.log('🛑 Сервер остановлен');
          resolve(this);
        }
      });
    });
  }
  
  // Преобразование JSON в YAML (утилита)
  static jsonToYaml(obj, indent = 0) {
    const spaces = ' '.repeat(indent);
    let yaml = '';
    
    for (const [key, value] of Object.entries(obj)) {
      if (value === null) {
        yaml += `${spaces}${key}: null\n`;
      } else if (typeof value === 'object' && !Array.isArray(value)) {
        yaml += `${spaces}${key}:\n${WebhookServer.jsonToYaml(value, indent + 2)}`;
      } else if (Array.isArray(value)) {
        yaml += `${spaces}${key}:\n`;
        value.forEach(item => {
          if (typeof item === 'object') {
            yaml += `${spaces}  - \n${WebhookServer.jsonToYaml(item, indent + 4)}`;
          } else {
            yaml += `${spaces}  - ${item}\n`;
          }
        });
      } else {
        const stringValue = String(value);
        if (stringValue.includes(':') || stringValue.includes('#') || stringValue.includes('\n')) {
          yaml += `${spaces}${key}: |\n${spaces}  ${stringValue.replace(/\n/g, `\n${spaces}  `)}\n`;
        } else {
          yaml += `${spaces}${key}: ${stringValue}\n`;
        }
      }
    }
    
    return yaml;
  }
  
  // Создание стандартного обработчика для webhook
  static createWebhookHandler(processFunction) {
    return async (req, res, body, url, config) => {
      if (url.pathname === '/webhook' && req.method === 'POST') {
        try {
          // Парсим JSON
          let webhookData;
          try {
            webhookData = JSON.parse(body);
          } catch (parseError) {
            return {
              statusCode: 400,
              body: {
                error: 'Invalid JSON',
                message: parseError.message,
              },
            };
          }
          
          // Получаем получателей из заголовка
          let recipients = req.headers[config.webhook.recipientHeader.toLowerCase()];
          
          if (!recipients) {
            return {
              statusCode: 400,
              body: {
                error: 'Missing recipient header',
                message: `Header "${config.webhook.recipientHeader}" is required`,
              },
            };
          }
          
          // Разбираем получателей
          const recipientList = Array.isArray(recipients) 
            ? recipients 
            : recipients.split(',').map(r => r.trim()).filter(r => r);
          
          // Вызываем пользовательскую функцию обработки
          const result = await processFunction(webhookData, recipientList, req, config);
          
          return {
            statusCode: result.statusCode || 200,
            body: result.body,
          };
          
        } catch (error) {
          console.error('❌ Ошибка обработки webhook:', error);
          return {
            statusCode: 500,
            body: {
              error: 'Internal server error',
              message: error.message,
            },
          };
        }
      }
      
      return null; // Не обрабатываем этот запрос
    };
  }
}

// Экспорт класса
export default WebhookServer;