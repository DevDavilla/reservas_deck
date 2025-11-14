const jwt = require("jsonwebtoken");

const JWT_SECRET = "sua_chave_secreta_aqui"; // A mesma chave do auth.js

const authenticateToken = (req, res, next) => {
  const authHeader = req.headers["authorization"];
  const token = authHeader && authHeader.split(" ")[1];

  if (token == null) {
    return res
      .status(401)
      .json({ error: "Acesso negado. Token não fornecido." });
  }

  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) {
      return res.status(403).json({ error: "Token inválido." });
    }
    req.user = user;
    next();
  });
};

module.exports = authenticateToken;
