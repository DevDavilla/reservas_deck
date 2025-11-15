const bcrypt = require("bcryptjs");
const db = require("./db");

const createAdminUser = async () => {
  const email = "admin@renata.com";
  const username = "admin";
  const password = "deck2025";

  const salt = await bcrypt.genSalt(10);
  const hashedPassword = await bcrypt.hash(password, salt);

  try {
    await db.query(
      `INSERT INTO users (username, email, password_hash)
       VALUES ($1, $2, $3)
       ON CONFLICT (email) DO UPDATE SET
         username = EXCLUDED.username,
         password_hash = EXCLUDED.password_hash`,
      [username, email, hashedPassword]
    );

    console.log("Usuário admin criado ou atualizado com sucesso!");
  } catch (err) {
    console.error("Erro ao criar o usuário:", err);
  } finally {
    process.exit();
  }
};

createAdminUser();
