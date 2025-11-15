const express = require("express");
const router = express.Router();
const db = require("../../db");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

const JWT_SECRET = "sua_chave_secreta_aqui";

// Rota de login
router.post("/login", async (req, res) => {
  const { email, password } = req.body;

  try {
    // Buscar usuário
    const userResult = await db.query("SELECT * FROM users WHERE email = $1", [
      email,
    ]);
    const user = userResult.rows[0];

    if (!user) {
      return res.status(400).json({ error: "Email ou senha inválidos." });
    }

    // Logs de debug
    console.log("DEBUG → password enviado:", password);
    console.log("DEBUG → password_hash no banco:", user.password_hash);

    // Verificações de segurança
    if (!user.password_hash) {
      console.error(
        "ERRO → Usuário encontrado, mas password_hash está null/undefined"
      );
      return res
        .status(500)
        .json({ error: "Erro interno. Contate o suporte." });
    }

    if (!password) {
      return res.status(400).json({ error: "Senha não enviada." });
    }

    // Comparar senha
    const isMatch = await bcrypt.compare(password, user.password_hash);

    if (!isMatch) {
      return res.status(400).json({ error: "Email ou senha inválidos." });
    }

    // Gerar token
    const token = jwt.sign({ id: user.id }, JWT_SECRET, { expiresIn: "1h" });

    res.json({ token });
  } catch (err) {
    console.error("ERRO NO LOGIN:", err);
    res.status(500).json({ error: "Erro no servidor." });
  }
});

module.exports = router;
