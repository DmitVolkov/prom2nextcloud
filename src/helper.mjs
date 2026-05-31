export function printHelper() {
  console.log(`
+===============================================================================+
|                    Prometheus Webhook to Nextcloud Bridge                     |
+===============================================================================+

ENVIRONMENT VARIABLES (.env file):
--------------------------------------------------------------------------------
  NEXTCLOUD_URL      URL address of Nextcloud server
  NEXTCLOUD_USER     Login (user) for Nextcloud
  NEXTCLOUD_PASSWORD Password or token for Nextcloud user
  HOST               Host for webhook server (default: 0.0.0.0)
  PORT               Port for webhook server (default: 4040)
  SSL_ENABLED        Enable SSL (true/false, default: false)
  SSL_KEY            Path to SSL key file (required if SSL_ENABLED=true)
  SSL_CERT           Path to SSL certificate file (required if SSL_ENABLED=true)
  RECIPIENT_HEADER   Header for recipients (default: X-Webhook-Recipients)

WARNING: Environment variables are cleared after application reads them!

--------------------------------------------------------------------------------

COMMAND LINE ARGUMENTS:
--------------------------------------------------------------------------------
  --help, -h, -?     Show this help message
  --port, -p <port>  Webhook server port (default: 4040)
  --host, -i <host>  Host to listen on (default: 0.0.0.0)
  --url, -u <url>    Nextcloud server URL address
  --login, -l <login> Nextcloud user login
  --token, -t <token> Nextcloud user token/password
  --ssl              Enable SSL (requires --ssl-key and --ssl-cert)
  --ssl-key <path>   Path to SSL key file
  --ssl-cert <path>  Path to SSL certificate file

--------------------------------------------------------------------------------

USAGE EXAMPLES:
--------------------------------------------------------------------------------
  # Run with environment variables from .env file
  npm start

  # Run with command line arguments
  node src/main.mjs --url https://cloud.test.ru --login admin --token secret123

  # Run with all parameters
  node src/main.mjs -p 8080 -i 127.0.0.1 -u https://cloud.test.ru -l admin -t secret123

  # Run with SSL
  node src/main.mjs --ssl --ssl-key ./key.pem --ssl-cert ./cert.pem

  # Show help
  node src/main.mjs --help

--------------------------------------------------------------------------------

LINKS:
--------------------------------------------------------------------------------
  Documentation: https://github.com/your-repo/prom2nextcloud
  Report issue: https://github.com/your-repo/prom2nextcloud/issues

`);
}
export function printHelperShort() {
  console.log(`
===============================================================================
  Prometheus Webhook to Nextcloud Bridge
===============================================================================

[ENVIRONMENT VARIABLES (.env file)]
------------------------------------------------------------------------------
  NEXTCLOUD_URL      URL address of Nextcloud server
  NEXTCLOUD_USER     Login (user) for Nextcloud
  NEXTCLOUD_PASSWORD Password or token for Nextcloud user
  HOST               Host for webhook server (default: 0.0.0.0)
  PORT               Port for webhook server (default: 4040)
  SSL_ENABLED        Enable SSL (true/false, default: false)
  SSL_KEY            Path to SSL key file (required if SSL_ENABLED=true)
  SSL_CERT           Path to SSL certificate file (required if SSL_ENABLED=true)
  RECIPIENT_HEADER   Header for recipients (default: X-Webhook-Recipients)

  WARNING: Environment variables are cleared after application reads them!

[COMMAND LINE ARGUMENTS]
------------------------------------------------------------------------------
  --help, -h, -?     Show this help message
  --port, -p <port>  Webhook server port (default: 4040)
  --host, -i <host>  Host to listen on (default: 0.0.0.0)
  --url, -u <url>    Nextcloud server URL address
  --login, -l <login> Nextcloud user login
  --token, -t <token> Nextcloud user token/password
  --ssl              Enable SSL (requires --ssl-key and --ssl-cert)
  --ssl-key <path>   Path to SSL key file
  --ssl-cert <path>  Path to SSL certificate file

[EXAMPLES]
------------------------------------------------------------------------------
  npm start
  node src/main.mjs --url https://cloud.test.ru --login admin --token secret123
  node src/main.mjs --help

===============================================================================
`);
}
