import path from 'path';
import { fileURLToPath } from 'url';
import * as helper from './helper.mjs';
import { dirname } from 'path';

// Определяем путь к корню проекта
let __filename, __dirname, rootPath;

if (typeof process !== 'undefined' && process.pkg) {
  // Для собранного бинарника
  __dirname = path.dirname(process.execPath);
  __filename = process.execPath;
  rootPath = __dirname;
} else {
  // Для обычного Node.js
  const filename = fileURLToPath(import.meta.url);
  const dirnamePath = dirname(filename);
  __filename = filename;
  __dirname = dirnamePath;
  rootPath = path.join(__dirname, '..');
}

class ConfigApp {
  // Приватные поля
  #nextcloud_config;
  #server_config;

  constructor() {
    // Инициализация с значениями по умолчанию
    this.#nextcloud_config = {
      url: '',
      login: '',
      password_token: '',
    };

    this.#server_config = {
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

    // Автоматическая инициализация при создании экземпляра
    this.#readArguments();
    this.#readAndResetEnv();
  }

  // Приватные методы
  #readAndResetEnv() {
    console.log('📖 Reading environment variables...');

    // Читаем значения
    this.#nextcloud_config.url = process.env.NEXTCLOUD_URL || '';
    this.#nextcloud_config.login = process.env.NEXTCLOUD_USER || '';
    this.#nextcloud_config.password_token = process.env.NEXTCLOUD_PASSWORD || '';

    this.#server_config.host = process.env.HOST || this.#server_config.host;
    this.#server_config.port = parseInt(process.env.PORT) || this.#server_config.port;
    this.#server_config.ssl.enabled = process.env.SSL_ENABLED === 'true' || false;
    this.#server_config.ssl.key = process.env.SSL_KEY || null;
    this.#server_config.ssl.cert = process.env.SSL_CERT || null;
    this.#server_config.webhook.recipientHeader =
      process.env.RECIPIENT_HEADER || this.#server_config.webhook.recipientHeader;

    // Очищаем чувствительные данные
    const sensitiveVars = ['NEXTCLOUD_URL', 'NEXTCLOUD_USER', 'NEXTCLOUD_PASSWORD', 'SSL_KEY', 'SSL_CERT'];

    sensitiveVars.forEach((key) => {
      delete process.env[key];
    });

    console.log('🔒 Environment variables cleared');
  }

  #readArguments() {
    const args = process.argv.slice(2);

    // Проверка на help
    if (args.includes('-h') || args.includes('--help') || args.includes('-?')) {
      helper.printHelper();
      process.exit(0);
    }

    // Флаг SSL
    this.#server_config.ssl.enabled = args.includes('--ssl');

    // Парсинг аргументов
    for (let i = 0; i < args.length; i++) {
      let arg = args[i];
      let value = null;

      // Поддержка формата --key=value
      if (arg.includes('=')) {
        const [key, val] = arg.split('=');
        arg = key;
        value = val;
      } else {
        value = args[i + 1];
      }

      // Nextcloud
      if (arg === '--url' || arg === '-u') {
        this.#nextcloud_config.url = value;
        if (!arg.includes('=')) i++;
      } else if (arg === '--login' || arg === '-l') {
        this.#nextcloud_config.login = value;
        if (!arg.includes('=')) i++;
      } else if (arg === '--token' || arg === '-t') {
        this.#nextcloud_config.password_token = value;
        if (!arg.includes('=')) i++;
      }

      // Server
      else if (arg === '--port' || arg === '-p') {
        this.#server_config.port = parseInt(value);
        if (!arg.includes('=')) i++;
      } else if (arg === '--host' || arg === '-i') {
        this.#server_config.host = value;
        if (!arg.includes('=')) i++;
      } else if (arg === '--ssl-key') {
        this.#server_config.ssl.key = value;
        if (!arg.includes('=')) i++;
      } else if (arg === '--ssl-cert') {
        this.#server_config.ssl.cert = value;
        if (!arg.includes('=')) i++;
      }
    }
  }

  // Геттеры для доступа к конфигурации (только чтение)
  get nextcloud() {
    return { ...this.#nextcloud_config };
  }

  get server() {
    return { ...this.#server_config };
  }

  get nextcloudUrl() {
    return this.#nextcloud_config.url;
  }

  get nextcloudLogin() {
    return this.#nextcloud_config.login;
  }

  get nextcloudPassword() {
    return this.#nextcloud_config.password_token;
  }

  get port() {
    return this.#server_config.port;
  }

  get host() {
    return this.#server_config.host;
  }

  get sslEnabled() {
    return this.#server_config.ssl.enabled;
  }

  get sslKey() {
    return this.#server_config.ssl.key;
  }

  get sslCert() {
    return this.#server_config.ssl.cert;
  }

  get recipientHeader() {
    return this.#server_config.webhook.recipientHeader;
  }

  // Публичные методы
  printConfigNextcloud() {
    console.log('======================================');
    console.log('Config Nextcloud:');
    console.log('======================================');
    console.log(`URL: ${this.#nextcloud_config.url || 'not set'}`);
    console.log(`Login: ${this.#nextcloud_config.login || 'not set'}`);
    console.log('Password:', this.#nextcloud_config.password_token ? '***hidden***' : 'not set');
    console.log('======================================');
  }

  printConfigServer() {
    console.log('======================================');
    console.log('Config Server:');
    console.log('======================================');
    console.log(`Port: ${this.#server_config.port}`);
    console.log(`Host: ${this.#server_config.host}`);
    console.log(`SSL Enabled: ${this.#server_config.ssl.enabled}`);
    if (this.#server_config.ssl.enabled) {
      console.log(`SSL Key: ${this.#server_config.ssl.key ? '***provided***' : 'not set'}`);
      console.log(`SSL Cert: ${this.#server_config.ssl.cert ? '***provided***' : 'not set'}`);
    }
    console.log(`Recipient Header: ${this.#server_config.webhook.recipientHeader}`);
    console.log('======================================');
  }

  printAll() {
    this.printConfigNextcloud();
    this.printConfigServer();
  }

  hasRequiredNextcloudConfig() {
    return !!(this.#nextcloud_config.url && this.#nextcloud_config.login && this.#nextcloud_config.password_token);
  }

  hasRequiredServerConfig() {
    return !!(this.#server_config.port && this.#server_config.host);
  }

  hasRequiredSSLConfig() {
    if (!this.#server_config.ssl.enabled) {
      return true;
    }
    return !!(this.#server_config.ssl.key && this.#server_config.ssl.cert);
  }

  hasRequiredConfig() {
    return this.hasRequiredNextcloudConfig() && this.hasRequiredServerConfig() && this.hasRequiredSSLConfig();
  }

  validateConfig() {
    const errors = [];

    if (!this.hasRequiredNextcloudConfig()) {
      errors.push('❌ Nextcloud: missing URL, login or password');
    }

    if (!this.hasRequiredServerConfig()) {
      errors.push('❌ Server: missing port or host');
    }

    if (!this.hasRequiredSSLConfig()) {
      errors.push('❌ SSL: enabled but missing key or cert');
    }

    if (errors.length === 0) {
      console.log('✅ Configuration is valid');
      return true;
    } else {
      console.error('❌ Configuration errors:');
      errors.forEach((err) => console.error(`   ${err}`));
      return false;
    }
  }

  // Метод для безопасного использования пароля
  usePassword(callback) {
    const password = this.#nextcloud_config.password_token;
    try {
      return callback(password);
    } finally {
      this.#clearSensitiveData();
    }
  }

  #clearSensitiveData() {
    this.#nextcloud_config.password_token = '';
    this.#server_config.ssl.key = null;
    this.#server_config.ssl.cert = null;
  }

  // Статический метод для создания экземпляра
  static async create() {
    const instance = new ConfigApp();
    if (!instance.validateConfig()) {
      throw new Error('Invalid configuration');
    }
    return instance;
  }
}

// Создаем и экспортируем единственный экземпляр (синглтон)
const config = new ConfigApp();
export default config;
