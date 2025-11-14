const { Pool } = require("pg");
require("dotenv").config();

// A variável de ambiente do Render é 'production'. Localmente, é indefinida.
const isProduction = process.env.NODE_ENV === "production";

const pool = new Pool({
  user: process.env.DB_USER,
  host: process.env.DB_HOST,
  database: process.env.DB_NAME,
  password: process.env.DB_PASSWORD,
  port: process.env.DB_PORT,

  // SOLUÇÃO SSL: Usa SSL se estiver em produção OU se o host não for 'localhost' (indicando uma conexão com a nuvem, como o Supabase)
  ssl:
    isProduction || process.env.DB_HOST !== "localhost"
      ? {
          rejectUnauthorized: false,
        }
      : false,
});

// Adiciona o fuso horário para São Paulo em cada conexão (CRUCIAL para evitar o bug de data)
pool.on("connect", (client) => {
  client.query("SET timezone = 'America/Sao_Paulo'");
});

module.exports = pool;
