const express = require("express");
const router = express.Router();
const db = require("../../db");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

// A chave secreta para assinar e verificar o token.
// Use uma variável de ambiente em produção!
const JWT_SECRET = "sua_chave_secreta_aqui";

// Rota de login
router.post("/login", async (req, res) => {
  const { email, password } = req.body;

  try {
    // 1. Encontrar o usuário pelo email
    const userResult = await db.query("SELECT * FROM users WHERE email = $1", [
      email,
    ]);
    const user = userResult.rows[0];

    if (!user) {
      return res.status(400).json({ error: "Email ou senha inválidos." });
    }

    // 2. Comparar a senha fornecida com a senha criptografada
    const isMatch = await bcrypt.compare(password, user.password);

    if (!isMatch) {
      return res.status(400).json({ error: "Email ou senha inválidos." });
    }

    // 3. Gerar o token JWT
    const token = jwt.sign({ id: user.id }, JWT_SECRET, { expiresIn: "1h" });

    res.json({ token });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Erro no servidor." });
  }
});

module.exports = router;
