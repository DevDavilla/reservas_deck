const { Pool } = require("pg");
require("dotenv").config();

// A variável de ambiente do Render é 'production'. Localmente, é indefinida.
const isProduction = process.env.NODE_ENV === "production";

// Lógica de Configuração:
// 1. Se a variável DATABASE_URL (fornecida pelo Render) existir, usamos ela.
// 2. Se não existir (ambiente local), usamos as variáveis separadas do .env.
const connectionConfig = process.env.DATABASE_URL
  ? {
      connectionString: process.env.DATABASE_URL,
      // Render exige SSL: Esta configuração é NECESSÁRIA quando usamos a connectionString
      ssl: {
        rejectUnauthorized: false,
      },
    }
  : {
      user: process.env.DB_USER,
      host: process.env.DB_HOST,
      database: process.env.DB_NAME,
      password: process.env.DB_PASSWORD,
      port: process.env.DB_PORT,
      // Configuração SSL para ambiente local (usando as variáveis separadas)
      ssl:
        isProduction ||
        (process.env.DB_HOST && process.env.DB_HOST !== "localhost")
          ? {
              rejectUnauthorized: false,
            }
          : false,
    };

const pool = new Pool(connectionConfig);

// Adiciona o fuso horário para São Paulo em cada conexão (CRUCIAL para evitar o bug de data)
pool.on("connect", (client) => {
  client.query("SET timezone = 'America/Sao_Paulo'");
});

// Teste de conexão (opcional, mas útil)
pool
  .connect()
  .then(() => console.log("✅ Conexão bem-sucedida com o PostgreSQL!"))
  .catch((err) => {
    console.error("❌ ERRO CRÍTICO AO CONECTAR AO DB:", err.message);
    // O erro ECONNREFUSED deve sumir após esta correção
  });

module.exports = pool;
