const express = require("express");
const router = express.Router();
const db = require("../db");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const { sendConfirmationEmail } = require("./pix"); // Assumindo que você exportou o sendConfirmationEmail no pix.js

require("dotenv").config();

const SECRET = process.env.JWT_SECRET || "sua_chave_secreta_default"; // Chave secreta JWT

// =========================================================
// 🔒 MIDDLEWARE DE AUTENTICAÇÃO
// =========================================================
const authenticateToken = (req, res, next) => {
  const authHeader = req.headers["authorization"];
  const token = authHeader && authHeader.split(" ")[1];

  if (token == null)
    return res.status(401).json({ error: "Token não fornecido." });

  jwt.verify(token, SECRET, (err, user) => {
    if (err) return res.status(403).json({ error: "Token inválido." });
    req.user = user;
    next();
  });
};

// =========================================================
// 🔍 ROTA: Listar todas as reservas (GET /api/reservations)
// =========================================================
router.get("/reservations", authenticateToken, async (req, res) => {
  const { date } = req.query;
  let query = `
        SELECT 
            r.id,
            TO_CHAR(r.reservation_date, 'YYYY-MM-DD') AS reservation_date,  -- CORREÇÃO: Formato YYYY-MM-DD
            r.start_time,
            r.end_time,
            r.pax AS number_of_guests,
            r.status,
            r.guest_name,
            r.guest_email,
            r.guest_phone,
            r.notes,
            s.name AS space_name,
            g.is_birthday,
            TO_CHAR(g.birthday_date, 'YYYY-MM-DD') AS birthday_date,        -- CORREÇÃO: Formato YYYY-MM-DD
            r.birthday_gift_status,
            TO_CHAR(r.created_at AT TIME ZONE 'UTC' AT TIME ZONE 'America/Sao_Paulo', 'YYYY-MM-DD"T"HH24:MI:SS') AS created_at,
            TO_CHAR(r.updated_at AT TIME ZONE 'UTC' AT TIME ZONE 'America/Sao_Paulo', 'YYYY-MM-DD"T"HH24:MI:SS') AS updated_at
        FROM 
            reservations r
        JOIN 
            spaces s ON r.space_id = s.id
        JOIN 
            guests g ON r.guest_id = g.id
    `;
  const queryParams = [];

  if (date) {
    query += ` WHERE r.reservation_date = $1`;
    queryParams.push(date);
  }

  query += ` ORDER BY r.reservation_date DESC, r.start_time ASC`;

  try {
    const result = await db.query(query, queryParams);
    res.json(result.rows);
  } catch (error) {
    console.error("Erro ao buscar reservas:", error);
    res.status(500).json({ error: "Erro interno do servidor." });
  }
});

// =========================================================
// 🔍 ROTA: Detalhes da reserva (GET /api/reservations/:id)
// =========================================================
router.get("/reservations/:id", authenticateToken, async (req, res) => {
  const { id } = req.params;

  try {
    const result = await db.query(
      `
            SELECT 
                r.id,
                r.guest_id,
                r.space_id,
                TO_CHAR(r.reservation_date, 'YYYY-MM-DD') AS reservation_date,  -- CORREÇÃO: Formato YYYY-MM-DD
                r.start_time,
                r.end_time,
                r.pax AS number_of_guests,
                r.status,
                r.notes,
                r.birthday_gift_status,
                s.name AS space_name,
                g.name AS guest_name,
                g.email AS guest_email,
                g.phone AS guest_phone,
                g.is_birthday,
                TO_CHAR(g.birthday_date, 'YYYY-MM-DD') AS birthday_date,        -- CORREÇÃO: Formato YYYY-MM-DD
                TO_CHAR(r.created_at AT TIME ZONE 'UTC' AT TIME ZONE 'America/Sao_Paulo', 'YYYY-MM-DD"T"HH24:MI:SS') AS created_at,
                TO_CHAR(r.updated_at AT TIME ZONE 'UTC' AT TIME ZONE 'America/Sao_Paulo', 'YYYY-MM-DD"T"HH24:MI:SS') AS updated_at
            FROM 
                reservations r
            JOIN 
                spaces s ON r.space_id = s.id
            JOIN 
                guests g ON r.guest_id = g.id
            WHERE 
                r.id = $1
        `,
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Reserva não encontrada." });
    }

    res.json(result.rows[0]);
  } catch (error) {
    console.error("Erro ao buscar detalhes da reserva:", error);
    res.status(500).json({ error: "Erro interno do servidor." });
  }
});

// =========================================================
// 📝 ROTA: Atualizar reserva (PUT /api/reservations/:id)
// =========================================================
router.put("/reservations/:id", authenticateToken, async (req, res) => {
  const { id } = req.params;
  const { status, birthday_gift_status } = req.body;

  if (!status && !birthday_gift_status) {
    return res
      .status(400)
      .json({ error: "Status ou status de presente são obrigatórios." });
  }

  let updateClauses = [];
  const updateParams = [id]; // Parâmetro $1 é o ID

  if (status) {
    updateClauses.push(`status = $${updateParams.length + 1}`);
    updateParams.push(status);
  }
  if (birthday_gift_status) {
    updateClauses.push(`birthday_gift_status = $${updateParams.length + 1}`);
    updateParams.push(birthday_gift_status);
  }

  updateClauses.push(`updated_at = NOW()`);

  if (updateClauses.length === 0) {
    return res.status(400).json({ error: "Nenhum campo para atualizar." });
  }

  const query = `
        UPDATE reservations
        SET ${updateClauses.join(", ")}
        WHERE id = $1
        RETURNING *;
    `;

  try {
    const result = await db.query(query, updateParams);

    // Se o status for atualizado para 'confirmed', você pode opcionalmente reenviar o e-mail
    if (status === "confirmed" && result.rows.length > 0) {
      // Busca dados completos para o e-mail (necessário JOINs)
      const bookingResult = await db.query(
        `SELECT r.*, g.name AS guest_name, g.email AS guest_email, s.name AS space_name
                 FROM reservations r
                 JOIN guests g ON r.guest_id = g.id
                 JOIN spaces s ON r.space_id = s.id
                 WHERE r.id = $1`,
        [id]
      );

      if (bookingResult.rows.length > 0) {
        const booking = bookingResult.rows[0];
        await sendConfirmationEmail(
          booking,
          booking.guest_name,
          booking.guest_email,
          booking.space_name
        );
      }
    }

    res.json({
      success: true,
      reservation: result.rows[0],
    });
  } catch (error) {
    console.error("Erro ao atualizar reserva:", error);
    res.status(500).json({ error: "Erro interno do servidor." });
  }
});

// =========================================================
// 🗑️ ROTA: Deletar reserva (DELETE /api/reservations/:id)
// =========================================================
router.delete("/reservations/:id", authenticateToken, async (req, res) => {
  const { id } = req.params;

  try {
    const result = await db.query(
      "DELETE FROM reservations WHERE id = $1 RETURNING *",
      [id]
    );
    if (result.rowCount === 0) {
      return res.status(404).json({ error: "Reserva não encontrada." });
    }
    res.json({ success: true, message: "Reserva deletada com sucesso." });
  } catch (error) {
    console.error("Erro ao deletar reserva:", error);
    res.status(500).json({ error: "Erro interno do servidor." });
  }
});

// =========================================================
// 🔓 ROTA: Login de Admin (POST /api/login)
// =========================================================
router.post("/login", async (req, res) => {
  const { username, password } = req.body;

  if (!username || !password) {
    return res.status(400).json({ error: "Usuário e senha são obrigatórios." });
  }

  try {
    const userQuery = await db.query(
      "SELECT id, username, password_hash FROM users WHERE username = $1",
      [username]
    );

    if (userQuery.rows.length === 0) {
      return res.status(401).json({ error: "Usuário ou senha inválidos." });
    }

    const user = userQuery.rows[0];
    // Verificar a senha (a senha padrão 'admin123' é hashada no create-user.js)
    const match = await bcrypt.compare(password, user.password_hash);

    if (!match) {
      return res.status(401).json({ error: "Usuário ou senha inválidos." });
    }

    // Cria o token JWT
    const token = jwt.sign({ id: user.id, username: user.username }, SECRET, {
      expiresIn: "8h",
    });

    res.json({ success: true, token });
  } catch (error) {
    console.error("Erro no login:", error);
    res.status(500).json({ error: "Erro interno do servidor." });
  }
});

// =========================================================
// 📅 ROTA: Disponibilidade de Espaços (GET /api/spaces/available)
// =========================================================
router.get("/spaces/available", async (req, res) => {
  const { date, time } = req.query;

  if (!date || !time) {
    // Se não tiver data/hora, retorna todos os espaços
    try {
      const allSpaces = await db.query(
        "SELECT id, name, capacity FROM spaces ORDER BY id"
      );
      return res.json({ spaces: allSpaces.rows });
    } catch (error) {
      console.error("Erro ao buscar todos os espaços:", error);
      return res.status(500).json({ error: "Falha ao buscar espaços." });
    }
  }

  try {
    // 1. Encontrar IDs de espaços já reservados para o horário específico
    const reservedSpacesQuery = await db.query(
      `
            SELECT 
                s.id
            FROM 
                reservations r
            JOIN 
                spaces s ON r.space_id = s.id
            WHERE
                r.reservation_date = $1
                AND r.status IN ('confirmed', 'pending', 'pendente_pix', 'checked_in')
                AND r.start_time <= $2 AND r.end_time >= $2
        `,
      [date, time]
    );

    const reservedIds = reservedSpacesQuery.rows.map((row) => row.id);

    // 2. Buscar todos os espaços que NÃO estão na lista de reservados
    const availableSpacesQuery = await db.query(
      `
            SELECT 
                id, name, capacity 
            FROM 
                spaces 
            WHERE 
                id != ALL($1::int[])
            ORDER BY
                name ASC
        `,
      [reservedIds]
    );

    res.json({ spaces: availableSpacesQuery.rows });
  } catch (error) {
    console.error("Erro ao buscar disponibilidade de espaços:", error);
    res.status(500).json({ error: "Falha ao buscar espaços." });
  }
});

// =========================================================
// 📥 ROTA: Criar nova reserva (POST /api/reservations)
// =========================================================
router.post("/reservations", async (req, res) => {
  const {
    guest_name,
    guest_phone,
    guest_email,
    reservation_date,
    start_time,
    end_time,
    space_id,
    pax,
    notes,
    is_birthday,
    birthday_date,
  } = req.body;

  const requiredFields = [
    guest_name,
    guest_email,
    reservation_date,
    start_time,
    space_id,
    pax,
  ];
  if (requiredFields.some((field) => !field)) {
    return res
      .status(400)
      .json({ error: "Campos obrigatórios faltando na reserva." });
  }

  try {
    // 1. Verificar disponibilidade novamente
    const conflictQuery = await db.query(
      `
            SELECT 
                id 
            FROM 
                reservations
            WHERE 
                reservation_date = $1 AND space_id = $2 AND status != 'cancelled' AND 
                (start_time <= $3 AND end_time >= $3)
            LIMIT 1
        `,
      [reservation_date, space_id, start_time]
    );

    if (conflictQuery.rows.length > 0) {
      return res
        .status(409)
        .json({ error: "Espaço já reservado para este horário." });
    }

    // 2. Normalizar e buscar ou criar Guest
    const final_guest_email = guest_email.toLowerCase();
    let guestId;
    const existingGuest = await db.query(
      "SELECT id, is_birthday FROM guests WHERE email = $1",
      [final_guest_email]
    );

    if (existingGuest.rows.length > 0) {
      guestId = existingGuest.rows[0].id;
      // Atualiza status de aniversário, se necessário (Lógica de aniversário opcional)
      if (is_birthday && !existingGuest.rows[0].is_birthday) {
        await db.query("UPDATE guests SET is_birthday = TRUE WHERE id = $1", [
          guestId,
        ]);
      }
    } else {
      // Prepara valores para inserção (garante que birthday_date seja NULL se não for fornecido)
      const birthdayDateValue =
        is_birthday && birthday_date ? birthday_date : null;

      // Insere novo Guest. Nota: o campo 'is_birthday' é opcional aqui e pode ser TRUE ou FALSE
      const guestResult = await db.query(
        "INSERT INTO guests (name, phone, email, birthday_date) VALUES ($1, $2, $3, $4::date) RETURNING id",
        [guest_name, guest_phone, final_guest_email, birthdayDateValue]
      );
      guestId = guestResult.rows[0].id;
    }

    // 3. Criar Reserva
    const reservationResult = await db.query(
      `
            INSERT INTO reservations (
                guest_id, space_id, reservation_date, start_time, end_time, pax, status, notes
            ) VALUES ($1, $2, $3, $4, $5, $6, 'pendente_pix', $7)
            RETURNING id;
        `,
      [
        guestId,
        space_id,
        reservation_date,
        start_time,
        end_time || "22:00:00",
        pax,
        notes,
      ]
    );

    const reservationId = reservationResult.rows[0].id;

    res.status(201).json({
      success: true,
      message: "Reserva criada com sucesso, aguardando pagamento Pix.",
      reservationId,
    });
  } catch (error) {
    console.error("Erro ao criar reserva:", error);
    res.status(500).json({ error: "Erro interno ao criar reserva." });
  }
});

module.exports = router;
