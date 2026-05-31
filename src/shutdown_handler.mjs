// shutdown-handler.mjs

class ShutdownHandler {
  constructor(options = {}) {
    this.handlers = [];
    this.isShuttingDown = false;
    this.timeout = options.timeout || 10000; // Таймаут принудительного завершения (10 секунд)
    this.logErrors = options.logErrors !== false; // Логировать ошибки по умолчанию
    this.verbose = options.verbose || false; // Подробное логирование

    this.setupSignalHandlers();
    this.setupErrorHandlers();
  }

  setupSignalHandlers() {
    // Основные сигналы завершения
    process.on('SIGINT', () => this.shutdown('SIGINT (Ctrl+C)'));
    process.on('SIGTERM', () => this.shutdown('SIGTERM'));
    process.on('SIGQUIT', () => this.shutdown('SIGQUIT'));

    // Дополнительные сигналы (для Linux)
    process.on('SIGHUP', () => {
      if (this.verbose) console.log('📞 Received SIGHUP, ignoring...');
    });

    process.on('SIGUSR1', () => {
      if (this.verbose) console.log('📞 Received SIGUSR1, ignoring...');
    });

    process.on('SIGUSR2', () => {
      if (this.verbose) console.log('📞 Received SIGUSR2, ignoring...');
    });
  }

  setupErrorHandlers() {
    // Обработка непредвиденных ошибок
    process.on('uncaughtException', (error) => {
      this.handleUnexpectedError(error, 'uncaughtException');
    });

    process.on('unhandledRejection', (reason, promise) => {
      this.handleUnexpectedError(reason, 'unhandledRejection', promise);
    });

    // Обработка beforeExit
    process.on('beforeExit', (code) => {
      if (this.verbose) console.log(`📤 beforeExit with code: ${code}`);
    });

    // Обработка exit
    process.on('exit', (code) => {
      if (this.verbose) console.log(`👋 Exit with code: ${code}`);
    });
  }

  // Регистрация обработчика
  register(name, handler) {
    if (typeof name === 'function') {
      handler = name;
      name = handler.name || `handler_${this.handlers.length}`;
    }

    this.handlers.push({
      name,
      handler,
      executed: false,
    });

    if (this.verbose) {
      console.log(`📝 Registered shutdown handler: ${name}`);
    }

    return this; // Для chaining
  }

  // Удаление обработчика
  unregister(name) {
    const index = this.handlers.findIndex((h) => h.name === name);
    if (index !== -1) {
      this.handlers.splice(index, 1);
      if (this.verbose) console.log(`🗑️ Unregistered shutdown handler: ${name}`);
    }
    return this;
  }

  // Обработка непредвиденных ошибок
  async handleUnexpectedError(error, context, promise = null) {
    console.error(`\n❌ Непредвиденная ошибка в ${context}:`);
    console.error(`   ${error.message || error}`);

    if (error.stack && this.verbose) {
      console.error('Stack trace:');
      console.error(error.stack);
    }

    if (promise) {
      console.error('Promise:', promise);
    }

    // Завершаем работу с ошибкой
    await this.shutdown(`${context} error`);
  }

  // Основной метод завершения
  async shutdown(signal) {
    if (this.isShuttingDown) {
      console.log('⚠️ Shutdown already in progress, waiting...');
      return;
    }

    this.isShuttingDown = true;
    console.log(`\n⚠️ Received ${signal}, starting graceful shutdown...`);

    // Устанавливаем таймаут принудительного завершения
    const forceExitTimeout = setTimeout(() => {
      console.error('❌ Shutdown timeout, forcing exit...');
      process.exit(1);
    }, this.timeout);

    try {
      // Выполняем все зарегистрированные обработчики
      for (const item of this.handlers) {
        if (item.executed) continue;

        try {
          if (this.verbose) {
            console.log(`🔄 Executing shutdown handler: ${item.name}...`);
          }

          const result = item.handler();

          // Если обработчик возвращает Promise - ждем его
          if (result && typeof result.then === 'function') {
            await result;
          }

          item.executed = true;

          if (this.verbose) {
            console.log(`✅ Shutdown handler completed: ${item.name}`);
          }
        } catch (error) {
          if (this.logErrors) {
            console.error(`❌ Error in shutdown handler ${item.name}:`, error.message || error);
          }
        }
      }

      // Дополнительные действия при завершении
      await this.afterShutdown();

      console.log('✅ Graceful shutdown completed successfully');
      clearTimeout(forceExitTimeout);
      process.exit(0);
    } catch (error) {
      console.error('❌ Error during graceful shutdown:', error);
      clearTimeout(forceExitTimeout);
      process.exit(1);
    }
  }

  // Дополнительные действия после всех обработчиков
  async afterShutdown() {
    // Очистка чувствительных данных
    if (global.config && typeof global.config.clearSensitiveData === 'function') {
      console.log('🧹 Clearing sensitive data...');
      global.config.clearSensitiveData();
    }

    // Закрытие открытых файловых дескрипторов (если нужно)
    // Закрытие соединений с базой данных (если есть)

    if (this.verbose) {
      console.log('📊 Shutdown statistics:');
      console.log(`   Total handlers: ${this.handlers.length}`);
      console.log(`   Executed: ${this.handlers.filter((h) => h.executed).length}`);
    }
  }

  // Метод для проверки статуса
  getStatus() {
    return {
      isShuttingDown: this.isShuttingDown,
      handlersCount: this.handlers.length,
      handlers: this.handlers.map((h) => ({
        name: h.name,
        executed: h.executed,
      })),
    };
  }

  // Метод для сброса состояния (для тестирования)
  reset() {
    this.isShuttingDown = false;
    this.handlers.forEach((h) => (h.executed = false));
  }
}

// Создаем и экспортируем синглтон
const shutdownHandler = new ShutdownHandler({ verbose: true });

// Экспортируем класс и экземпляр
export { ShutdownHandler, shutdownHandler };
export default shutdownHandler;
