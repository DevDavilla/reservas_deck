require("dotenv").config();
const express = require("express");
const cors = require("cors"); // <--- NOVIDADE: Importação do módulo CORS
const app = express();
const port = process.env.PORT || 3000;

// === IMPORTAÇÕES DE ROTAS ===
const reservationsRouter = require("./routes/reservations");
const spacesRouter = require("./routes/spaces");
const authRouter = require("./routes/auth/auth");
const pixRouter = require("./routes/pix");

// === CONFIGURAÇÃO DO CORS ===
// Isso permite que o frontend (rodando em um domínio diferente, como o ngrok)
// acesse o backend. Usamos '*' para permitir qualquer origem em desenvolvimento.
app.use(
  cors({
    origin: "*",
    methods: ["GET", "POST", "PUT", "DELETE"],
    allowedHeaders: ["Content-Type", "Authorization"],
    credentials: true, // Necessário para cookies ou cabeçalhos de autenticação
  })
);

// === MIDDLEWARES GLOBAIS ===
app.use(express.json());
app.use(express.static("public"));

// === ROTAS DA API (ORDEM IMPORTANTE) ===
app.use("/api/pix", pixRouter);
app.use("/api/reservations", reservationsRouter);
app.use("/api/spaces", spacesRouter);
app.use("/api/auth", authRouter);

// === ARQUIVOS ESTÁTICOS ===
// Servir arquivos públicos (frontend do cliente)
app.use(express.static("public"));
// Servir área administrativa
app.use("/admin", express.static("admin"));

// === ROTAS DE PÁGINA PRINCIPAL ===
app.get("/", (req, res) => {
  res.sendFile(__dirname + "/public/index.html");
});

app.get("/admin", (req, res) => {
  res.sendFile(__dirname + "/admin/login.html");
});

// === TESTE DE SAÚDE (opcional, para o Render) ===
app.get("/health", (req, res) => {
  res.status(200).json({ status: "ok", message: "Servidor funcionando 🚀" });
});

// === TRATAMENTO DE ERROS GLOBAIS ===
app.use((err, req, res, next) => {
  console.error("Erro interno:", err);
  res.status(500).json({
    success: false,
    message: "Erro interno do servidor.",
    details: err.message,
  });
});

// === INICIAR SERVIDOR ===
app.listen(port, () => {
  console.log(`✅ Servidor rodando na porta ${port}`);
  console.log(`🌐 Acesse: http://localhost:${port}`);
});
