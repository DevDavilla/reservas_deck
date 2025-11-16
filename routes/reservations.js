const express = require("express");
const router = express.Router();
const db = require("../db");
const authenticateToken = require("../middleware/auth"); // MANTIDO: Seu middleware original
const nodemailer = require("nodemailer"); // MANTIDO: Sua importação original
require("dotenv").config();

// MANTIDO: Configuração do Nodemailer (não usada, mas estava no seu original)
const transporter = nodemailer.createTransport({
  host: "smtp.gmail.com",
  port: 465,
  secure: true,
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
});

// =========================================================
// ROTAS DO CLIENTE FINAL (SEM AUTENTICAÇÃO)
// =========================================================

// Rota para o cliente criar uma nova reserva
router.post("/client", async (req, res) => {
  const {
    guest_name,
    guest_phone,
    guest_email,
    space_id,
    reservation_date,
    is_birthday_reservation,
    birthday_date,
    notes, // Coletamos 'notes' do corpo da requisição (formulário)
  } = req.body; // Validação básica

  if (!guest_name || !guest_phone || !space_id || !reservation_date) {
    return res
      .status(400)
      .json({ error: "Dados básicos da reserva são obrigatórios." });
  } // Dados Padrão:

  const arrival_deadline = "22:00:00"; // Horário limite de chegada (22:00)
  const final_notes = notes || ""; // Usa a observação real do cliente, ou "" se vazia // Define o email de fallback

  const final_guest_email = guest_email || "placeholder@reservasdeck.com"; // Novos campos de Aniversário para o DB

  let is_birthday = is_birthday_reservation || false;
  let gift_status = "pending";

  try {
    // 1. Obter detalhes do espaço para definir a capacidade E o NOME
    const spaceDetailsResult = await db.query(
      "SELECT name, capacity FROM spaces WHERE id = $1",
      [space_id]
    );
    if (spaceDetailsResult.rows.length === 0) {
      return res
        .status(404)
        .json({ error: "Espaço selecionado não encontrado." });
    }
    const { capacity: spaceCapacity, name: spaceName } =
      spaceDetailsResult.rows[0]; // ========================================================= // ✨ LÓGICA DE VALIDAÇÃO DE ANIVERSÁRIO E ATRIBUIÇÃO DE BÔNUS // REGRA UNIVERSAL: SE É ANIVERSÁRIO, O PRESENTE É R$ 150,00. // =========================================================

    if (is_birthday) {
      if (!birthday_date) {
        return res.status(400).json({
          error:
            "Data de nascimento é obrigatória para reserva de aniversário.",
        });
      }

      const today = new Date();
      const resDate = new Date(reservation_date + "T00:00:00");
      const birthDate = new Date(birthday_date + "T00:00:00"); // 1. Validação de Antecedência

      const dateOnlyToday = new Date(
        today.getFullYear(),
        today.getMonth(),
        today.getDate()
      ).getTime();
      const reservationStartOfDay = resDate.getTime();

      if (dateOnlyToday >= reservationStartOfDay) {
        return res.status(400).json({
          error:
            "Reservas de aniversário devem ser feitas com pelo menos 1 dia de antecedência.",
        });
      } // 2. Validação da Janela de Aniversário

      const resMonthDay = `${resDate.getMonth()}-${resDate.getDate()}`;
      const birthMonthDay = `${birthDate.getMonth()}-${birthDate.getDate()}`;
      let nextDay = new Date(birthDate);
      nextDay.setDate(birthDate.getDate() + 1);
      const nextDayMonthDay = `${nextDay.getMonth()}-${nextDay.getDate()}`;

      if (resMonthDay !== birthMonthDay && resMonthDay !== nextDayMonthDay) {
        return res.status(400).json({
          error:
            "A reserva de aniversário deve ser para o dia do aniversário ou para o dia seguinte.",
        });
      } // 3. ATRIBUIÇÃO DO BÔNUS FIXO DE R$150,00 // Removemos a verificação do Bistrô (BISTRO, MESA, etc.)

      gift_status = "pending_gift_R150";
    } // ========================================================= // 2. Criar ou Atualizar Cliente (Baseado no Telefone)
    let guestId;
    const existingGuest = await db.query(
      "SELECT id FROM guests WHERE phone = $1",
      [guest_phone]
    );

    if (existingGuest.rows.length > 0) {
      guestId = existingGuest.rows[0].id;

      let guestUpdateQuery = "UPDATE guests SET name = $1, email = $2";
      let guestUpdateParams = [guest_name, final_guest_email];
      let updateIndex = 3;

      if (is_birthday && birthday_date) {
        guestUpdateQuery += `, birthday_date = $${updateIndex}`;
        guestUpdateParams.push(birthday_date);
        updateIndex++;
      }

      guestUpdateQuery += ` WHERE id = $${updateIndex}`;
      guestUpdateParams.push(guestId);

      await db.query(guestUpdateQuery, guestUpdateParams);
    } else {
      const guestResult = await db.query(
        `INSERT INTO guests (name, phone, email, birthday_date)
   VALUES ($1, $2, $3,
     CASE
       WHEN $4::text IS NULL OR $4 = '' THEN NULL
       ELSE $4::date
     END
   )
   RETURNING id`,
        [
          guest_name,
          guest_phone,
          final_guest_email,
          is_birthday ? birthday_date : null,
        ]
      );
      guestId = guestResult.rows[0].id;
    } // 3. A reserva é criada como PENDENTE

    const reservationResult = await db.query(
      "INSERT INTO reservations (guest_id, space_id, reservation_date, arrival_deadline, number_of_guests, notes, status, is_birthday, birthday_date, birthday_gift_status) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING *",
      [
        guestId,
        space_id,
        reservation_date,
        arrival_deadline,
        spaceCapacity,
        final_notes,
        "pending",
        is_birthday,
        is_birthday ? birthday_date : null,
        gift_status, // gift_status é "pending_gift_R150" se for aniversário
      ]
    );

    const newReservation = reservationResult.rows[0];

    res.status(201).json({
      ...newReservation,
      guest_name,
      guest_email: final_guest_email,
      guest_phone: guest_phone.replace(/\D/g, ""),
      space_name: spaceName,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Erro ao criar a pré-reserva." });
  }
});

// =========================================================
// ROTAS DE GERENCIAMENTO (Mantidas as versões que buscam os dados de aniversário)
// =========================================================

// Rota para listar todas as reservas (PROTEGIDA COM FILTROS)
router.get("/", authenticateToken, async (req, res) => {
  try {
    const { date } = req.query;

    let query = `
      SELECT
        r.id,
        g.name AS guest_name,
        g.email AS guest_email,
        g.phone AS guest_phone,
        s.name AS space_name,
        TO_CHAR(r.reservation_date, 'YYYY-MM-DD') AS reservation_date, /* CORREÇÃO FUSO HORÁRIO AQUI */
        TO_CHAR(r.arrival_deadline, 'HH24:MI') AS arrival_deadline_formatted,
        r.number_of_guests,
        r.status,
                r.is_birthday,              
                TO_CHAR(r.birthday_date, 'YYYY-MM-DD') AS birthday_date,   /* CORREÇÃO FUSO HORÁRIO AQUI */
                r.birthday_gift_status,     
        r.notes,
        TO_CHAR(r.created_at AT TIME ZONE 'UTC' AT TIME ZONE 'America/Sao_Paulo', 'YYYY-MM-DD"T"HH24:MI:SS') AS created_at, /* CORREÇÃO FULL TIME */
        TO_CHAR(r.updated_at AT TIME ZONE 'UTC' AT TIME ZONE 'America/Sao_Paulo', 'YYYY-MM-DD"T"HH24:MI:SS') AS updated_at, /* CORREÇÃO FULL TIME */
        r.guest_id,
        r.space_id
      FROM reservations r
      JOIN guests g ON r.guest_id = g.id
      JOIN spaces s ON r.space_id = s.id
      WHERE 1 = 1
    `;
    const queryParams = [];
    let paramIndex = 1;

    if (date) {
      query += ` AND r.reservation_date = $${paramIndex}`;
      queryParams.push(date);
      paramIndex++;
    }

    query += ` ORDER BY r.reservation_date DESC, r.arrival_deadline DESC`;

    const result = await db.query(query, queryParams);
    res.status(200).json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Erro ao buscar as reservas." });
  }
});

// Rota para buscar uma reserva específica por ID (PROTEGIDA)
router.get("/:id", authenticateToken, async (req, res) => {
  const { id } = req.params;
  try {
    const result = await db.query(
      `
      SELECT
        r.id,
        g.name AS guest_name,
        g.email AS guest_email,
        g.phone AS guest_phone,
        s.name AS space_name,
        TO_CHAR(r.reservation_date, 'YYYY-MM-DD') AS reservation_date, /* CORREÇÃO FUSO HORÁRIO AQUI */
        TO_CHAR(r.arrival_deadline, 'HH24:MI') AS arrival_deadline_formatted,
        r.number_of_guests,
        r.status,
                r.is_birthday,              
                TO_CHAR(r.birthday_date, 'YYYY-MM-DD') AS birthday_date,   /* CORREÇÃO FUSO HORÁRIO AQUI */
                r.birthday_gift_status,     
        r.notes,
        TO_CHAR(r.created_at AT TIME ZONE 'UTC' AT TIME ZONE 'America/Sao_Paulo', 'YYYY-MM-DD"T"HH24:MI:SS') AS created_at, /* CORREÇÃO FULL TIME */
        TO_CHAR(r.updated_at AT TIME ZONE 'UTC' AT TIME ZONE 'America/Sao_Paulo', 'YYYY-MM-DD"T"HH24:MI:SS') AS updated_at, /* CORREÇÃO FULL TIME */
        r.guest_id,
        r.space_id
      FROM reservations r
      JOIN guests g ON r.guest_id = g.id
      JOIN spaces s ON r.space_id = s.id
      WHERE r.id = $1
    `,
      [id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Reserva não encontrada." });
    }
    res.status(200).json(result.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Erro ao buscar a reserva." });
  }
});

// Rota para atualizar uma reserva (PROTEGIDA)
router.put("/:id", authenticateToken, async (req, res) => {
  const { id } = req.params;
  const { status, birthday_gift_status } = req.body;

  const updateFields = [];
  const updateValues = [];
  let paramIndex = 1;

  if (status !== undefined) {
    updateFields.push(`status = $${paramIndex}`);
    updateValues.push(status);
    paramIndex++;
  }

  if (birthday_gift_status !== undefined) {
    updateFields.push(`birthday_gift_status = $${paramIndex}`);
    updateValues.push(birthday_gift_status);
    paramIndex++;
  }

  if (updateFields.length === 0) {
    return res
      .status(400)
      .json({ error: "Nenhum campo fornecido para atualização." });
  }

  const setClauses = updateFields.join(", ");

  try {
    const result = await db.query(
      `UPDATE reservations SET ${setClauses}, updated_at = NOW() WHERE id = $${paramIndex} RETURNING *`,
      [...updateValues, id]
    );

    if (result.rows.length === 0) {
      return res
        .status(404)
        .json({ error: "Reserva não encontrada para atualização." });
    }

    res.status(200).json(result.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Erro ao atualizar a reserva." });
  }
});

// Rota para deletar uma reserva por ID (PROTEGIDA)
router.delete("/:id", authenticateToken, async (req, res) => {
  const { id } = req.params;

  try {
    const result = await db.query(
      "DELETE FROM reservations WHERE id = $1 RETURNING *",
      [id]
    );

    if (result.rowCount === 0) {
      return res
        .status(404)
        .json({ error: "Reserva não encontrada para exclusão." });
    }

    res.status(200).json({
      message: "Reserva excluída com sucesso.",
      deletedReservation: result.rows[0],
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Erro ao excluir a reserva." });
  }
});

module.exports = router;
