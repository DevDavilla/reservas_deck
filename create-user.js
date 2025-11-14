const bcrypt = require("bcryptjs");
const db = require("./db");

const createAdminUser = async () => {
  const email = "admin@renata.com";
  const password = "deck2025"; // A senha que você usará para o login
  const salt = await bcrypt.genSalt(10);
  const hashedPassword = await bcrypt.hash(password, salt);

  try {
    await db.query(
      "INSERT INTO users (email, password) VALUES ($1, $2) ON CONFLICT (email) DO UPDATE SET password = EXCLUDED.password",
      [email, hashedPassword]
    );
    console.log("Usuário admin criado ou atualizado com sucesso!");
  } catch (err) {
    console.error("Erro ao criar o usuário:", err);
  } finally {
    // Encerra o processo para não deixar a conexão aberta
    process.exit();
  }
};

createAdminUser();
