// routes/pix.js
const express = require("express");
const router = express.Router();
const axios = require("axios");
const { MercadoPagoConfig, Payment } = require("mercadopago");
const db = require("../db");
const { Resend } = require("resend");
const cron = require("node-cron");
require("dotenv").config();

// =========================================================
// 🔷 CONFIGURAÇÃO DO MERCADO PAGO
// =========================================================
const client = new MercadoPagoConfig({
  accessToken: process.env.MP_ACCESS_TOKEN,
});
const payment = new Payment(client);

// =========================================================
// 📧 CONFIGURAÇÃO DO RESEND (envio de e-mails)
// =========================================================
const resend = new Resend(process.env.RESEND_API_KEY);
const getFromAddress = () =>
  process.env.EMAIL_FROM || "Reservas DECK <reservas@resend.dev>";

// =========================================================
// 📩 Função de envio de e-mail de confirmação
// =========================================================
async function sendConfirmationEmail(
  booking,
  guest_name,
  guest_email,
  spaceName
) {
  const formattedDate = booking?.reservation_date
    ? new Date(booking.reservation_date).toLocaleDateString("pt-BR", {
        timeZone: "America/Sao_Paulo",
      })
    : "N/A";
  const formattedDeadline =
    typeof booking?.arrival_deadline === "string"
      ? booking.arrival_deadline.substring(0, 5)
      : booking?.arrival_deadline || "22:00";

  const html = `
  <div style="font-family: Arial, sans-serif; background: linear-gradient(135deg, #ce6224ff, #ff6600ff); padding: 40px; text-align: center;">
   <div style="background: #ffffff; border-radius: 16px; padding: 30px; max-width: 600px; margin: auto; box-shadow: 0px 8px 20px rgba(0,0,0,0.2);">
    <h2 style="color: #ff5e00ff; font-size: 20px; margin-bottom: 20px;">DECK ESPETO BAR</h2>
    <h1 style="color: #ff5e00ff; font-size: 26px;">🎉 Sua Reserva foi Confirmada!</h1>
    <p style="color: #333;">Olá, <b>${guest_name}</b>.</p>
    <div style="margin: 20px auto; padding: 20px; border: 2px solid #ff9100ff; border-radius: 12px; background: #f8faff;">
      <ul style="list-style: none; padding: 0; color: #333;">
        <li><b>📅 Data:</b> ${formattedDate}</li>
        <li><b>📍 Espaço:</b> ${spaceName}</li>
        <li><b>⏰ Chegar até:</b> ${formattedDeadline}</li>
        <li><b>👥 Número de Pessoas:</b> ${
          booking.number_of_guests || "N/A"
        }</li>
        <li><b>✅ Status:</b> ${booking.status || "confirmed"}</li>
      </ul>
    </div>
    <p style="color: #333;">Agradecemos a sua reserva e esperamos por você! 🧡</p>
   </div>
  </div>`;

  try {
    await resend.emails.send({
      from: getFromAddress(),
      to: guest_email,
      subject: "Confirmação de Reserva no DECK ESPETO BAR",
      html,
    });
    console.log(`✅ E-mail de confirmação enviado para ${guest_email}`);
  } catch (error) {
    console.error("❌ Erro ao enviar e-mail de confirmação:", error);
  }
}

// =========================================================
// 📩 Função de envio de e-mail de expiração (PIX expirado)
// =========================================================
async function sendExpirationEmail(
  booking,
  guest_name,
  guest_email,
  spaceName
) {
  const formattedDate = booking?.reservation_date
    ? new Date(booking.reservation_date).toLocaleDateString("pt-BR", {
        timeZone: "America/Sao_Paulo",
      })
    : "N/A";

  const html = `
  <div style="font-family: Arial, sans-serif; background: linear-gradient(135deg, #1f1f1f, #3b3b3b); padding: 40px; text-align: center;">
   <div style="background: #ffffff; border-radius: 16px; padding: 30px; max-width: 600px; margin: auto; box-shadow: 0px 8px 20px rgba(0,0,0,0.2);">
    <h2 style="color: #d9534f; font-size: 20px; margin-bottom: 20px;">DECK ESPETO BAR</h2>
    <h1 style="color: #d9534f; font-size: 22px;">⚠️ Seu Pagamento Expirou</h1>
    <p style="color: #333;">Olá, <b>${guest_name}</b>.</p>
    <div style="margin: 20px auto; padding: 20px; border: 2px solid #ffdede; border-radius: 12px; background: #fff6f6;">
      <p style="color:#333;">Notamos que o pagamento da sua reserva no dia <b>${formattedDate}</b> não foi confirmado dentro do prazo de 15 minutos. A reserva foi automaticamente cancelada.</p>
      <ul style="list-style: none; padding: 0; color: #333;">
        <li><b>📍 Espaço:</b> ${spaceName}</li>
        <li><b>📌 Reserva:</b> #${booking.id}</li>
        <li><b>🕒 Status:</b> Cancelada por expiração do Pix</li>
      </ul>
    </div>
    <p style="color: #333;">Se quiser, você pode refazer a reserva no nosso site. Obrigado!</p>
   </div>
  </div>`;

  try {
    await resend.emails.send({
      from: getFromAddress(),
      to: guest_email,
      subject: "Reserva Cancelada — Pix Expirado",
      html,
    });
    console.log(`✉️ E-mail de expiração enviado para ${guest_email}`);
  } catch (error) {
    console.error("❌ Erro ao enviar e-mail de expiração:", error);
  }
}

// =========================================================
// 💰 GERA QR CODE PIX
// =========================================================
router.post("/generate-pix", async (req, res) => {
  const { reservationId } = req.body;

  const getPriceBySpaceName = (name = "") => {
    const nameLower = String(name).toLowerCase();
    if (nameLower.includes("mesa")) return 150.0;
    if (nameLower.includes("bistrô") || nameLower.includes("bistro"))
      return 100.0;
    return 0;
  };

  if (!reservationId)
    return res.status(400).json({ error: "reservationId é obrigatório." });

  try {
    const reservationQuery = await db.query(
      `SELECT r.id, r.space_id, s.name AS space_name, g.email
       FROM reservations r
       JOIN spaces s ON r.space_id = s.id
       JOIN guests g ON r.guest_id = g.id
       WHERE r.id = $1`,
      [reservationId]
    );

    if (reservationQuery.rows.length === 0)
      return res.status(404).json({ error: "Reserva não encontrada." });

    const reservation = reservationQuery.rows[0];
    const amount = Number(getPriceBySpaceName(reservation.space_name));

    if (!amount || amount <= 0)
      return res.status(400).json({
        error: `Valor inválido para o espaço: ${reservation.space_name}.`,
      });

    // cria pagamento no Mercado Pago
    const response = await payment.create({
      body: {
        transaction_amount: amount,
        description: `Reserva Deck #${reservationId}`,
        payment_method_id: "pix",
        payer: { email: reservation.email },
        notification_url: `${
          process.env.PUBLIC_APP_URL || "http://localhost:3000"
        }/api/pix/webhook`,
      },
    });

    const qrData = response.point_of_interaction?.transaction_data;

    if (response.status === "pending" && qrData) {
      // tenta gravar payment_created_at se a coluna existir; se não, grava só status
      try {
        await db.query(
          "UPDATE reservations SET status = 'pending', payment_created_at = NOW() WHERE id = $1",
          [reservationId]
        );
      } catch (err) {
        if (err && err.code === "42703") {
          console.warn(
            "Coluna payment_created_at não existe — gravando apenas status."
          );
          await db.query(
            "UPDATE reservations SET status = 'pending' WHERE id = $1",
            [reservationId]
          );
        } else {
          throw err;
        }
      }

      return res.status(200).json({
        success: true,
        amount,
        pixCode: qrData.qr_code,
        qrCodeImage: qrData.qr_code_base64,
        paymentId: response.id,
        message: "Pix gerado com sucesso via Mercado Pago.",
      });
    } else {
      return res.status(400).json({
        success: false,
        error: "Erro ao gerar Pix no Mercado Pago (Status não é pendente).",
      });
    }
  } catch (error) {
    console.error(
      "❌ Erro ao gerar Pix:",
      error.response?.data || error.message || error
    );
    return res.status(500).json({
      success: false,
      error: "Erro interno ao gerar Pix.",
      details: error.response?.data || error.message,
    });
  }
});

// =========================================================
// 🔁 WEBHOOK PIX — Suporte a testes locais com FAKE_ID
// =========================================================
router.post("/webhook", async (req, res) => {
  try {
    console.log("📩 Webhook recebido:", JSON.stringify(req.body, null, 2));
    const paymentId =
      req.body?.data?.id ||
      (req.body.resource && String(req.body.resource).split("/").pop());

    if (!paymentId) {
      console.warn("Webhook recebido sem payment id.");
      return res.status(400).json({ error: "ID do pagamento não encontrado." });
    }

    let paymentDetails;

    // Se for FAKE_, simulamos (útil para Thunder Client)
    if (String(paymentId).startsWith("FAKE_")) {
      console.log(
        "🧪 Simulando pagamento FAKE para desenvolvimento:",
        paymentId
      );

      // buscar a primeira reserva pendente (para teste local)
      const pending = await db.query(
        "SELECT id FROM reservations WHERE status = 'pending' LIMIT 1"
      );
      if (pending.rows.length === 0) {
        console.warn("⚠️ Nenhuma reserva pendente encontrada para simulação.");
        return res.status(200).json({
          success: true,
          warning: "Nenhuma reserva pendente para simulação",
        });
      }

      const reservaId = pending.rows[0].id;

      // marcaremos como confirmed
      await db.query(
        "UPDATE reservations SET status = 'confirmed' WHERE id = $1",
        [reservaId]
      );
      console.log(
        `🔄 Reserva ${reservaId} atualizada para: confirmed (simulação)`
      );

      // buscar dados completos para enviar o e-mail
      const result = await db.query(
        `SELECT r.*, g.name AS guest_name, g.email AS guest_email, s.name AS space_name
         FROM reservations r
         JOIN guests g ON r.guest_id = g.id
         JOIN spaces s ON r.space_id = s.id
         WHERE r.id = $1`,
        [reservaId]
      );

      if (result.rows.length > 0) {
        const booking = result.rows[0];
        try {
          await sendConfirmationEmail(
            booking,
            booking.guest_name,
            booking.guest_email,
            booking.space_name
          );
        } catch (err) {
          console.error(
            "Erro enviando e-mail de confirmação (simulação):",
            err
          );
        }
      }

      return res.status(200).json({
        success: true,
        message: "Pagamento fake processado",
        reservationId: reservaId,
      });
    }

    // =======================================
    // Se não for FAKE_, busca na API Mercado Pago
    // =======================================
    try {
      console.log("🔍 Buscando detalhes do pagamento real:", paymentId);
      const resp = await axios.get(
        `https://api.mercadopago.com/v1/payments/${paymentId}`,
        {
          headers: { Authorization: `Bearer ${process.env.MP_ACCESS_TOKEN}` },
        }
      );
      paymentDetails = resp.data;
    } catch (err) {
      console.error(
        "❌ Erro ao buscar pagamento no Mercado Pago:",
        err.response?.data || err.message || err
      );
      // Respondemos 200 ao webhook para evitar reenvios repetidos; logs guardam o problema
      return res.status(200).json({
        success: false,
        warning:
          "Pagamento não encontrado ou erro na API Mercado Pago (ver logs).",
      });
    }

    const { status, description } = paymentDetails;
    const reservationIdMatch = description?.match(/#(\d+)/);
    const reservationId = reservationIdMatch ? reservationIdMatch[1] : null;

    if (!reservationId) {
      console.warn(
        "⚠️ reservationId não encontrado na descrição do pagamento:",
        description
      );
      return res.status(200).json({
        success: true,
        warning: "reservationId não encontrado na descrição.",
      });
    }

    const statusMap = {
      approved: "confirmed",
      rejected: "cancelled",
      pending: "pending",
    };
    const newStatus = statusMap[String(status)] || "pending";

    await db.query("UPDATE reservations SET status = $1 WHERE id = $2", [
      newStatus,
      reservationId,
    ]);
    console.log(`🔄 Reserva ${reservationId} atualizada para: ${newStatus}`);

    if (newStatus === "confirmed") {
      const result = await db.query(
        `SELECT r.*, g.name AS guest_name, g.email AS guest_email, s.name AS space_name
         FROM reservations r
         JOIN guests g ON r.guest_id = g.id
         JOIN spaces s ON r.space_id = s.id
         WHERE r.id = $1`,
        [reservationId]
      );
      if (result.rows.length > 0) {
        const booking = result.rows[0];
        try {
          await sendConfirmationEmail(
            booking,
            booking.guest_name,
            booking.guest_email,
            booking.space_name
          );
        } catch (err) {
          console.error("Erro enviando e-mail de confirmação:", err);
        }
      }
    }

    if (newStatus === "cancelled") {
      try {
        const result = await db.query(
          `SELECT r.*, g.name AS guest_name, g.email AS guest_email, s.name AS space_name
           FROM reservations r
           JOIN guests g ON r.guest_id = g.id
           JOIN spaces s ON r.space_id = s.id
           WHERE r.id = $1`,
          [reservationId]
        );
        if (result.rows.length > 0) {
          const booking = result.rows[0];
          try {
            await sendExpirationEmail(
              booking,
              booking.guest_name,
              booking.guest_email,
              booking.space_name
            );
          } catch (err) {
            console.error(
              "Erro enviando e-mail de expiração (webhook cancel):",
              err
            );
          }
        }
      } catch (err) {
        console.warn(
          "Erro ao buscar dados para e-mail de cancelamento (silencioso):",
          err
        );
      }
    }

    return res.status(200).json({ success: true });
  } catch (error) {
    console.error(
      "❌ Erro no webhook PIX:",
      error.response?.data || error.message || error
    );
    return res.status(500).json({ error: "Erro ao processar webhook PIX" });
  }
});

// =========================================================
// 🔧 ENDPOINTS DE TESTE (sem pagamento real) e CRON-RUN
// =========================================================
router.post("/webhook-test", async (req, res) => {
  const { reservationId, status } = req.body;
  if (!reservationId || !status)
    return res
      .status(400)
      .json({ error: "reservationId e status são obrigatórios." });

  const statusMap = {
    approved: "confirmed",
    rejected: "cancelled",
    pending: "pending",
  };
  const newStatus = statusMap[status] || "pending";

  try {
    await db.query("UPDATE reservations SET status = $1 WHERE id = $2", [
      newStatus,
      reservationId,
    ]);

    if (newStatus === "confirmed") {
      const result = await db.query(
        `SELECT r.*, g.name AS guest_name, g.email AS guest_email, s.name AS space_name
         FROM reservations r
         JOIN guests g ON r.guest_id = g.id
         JOIN spaces s ON r.space_id = s.id
         WHERE r.id = $1`,
        [reservationId]
      );
      if (result.rows.length > 0) {
        const booking = result.rows[0];
        await sendConfirmationEmail(
          booking,
          booking.guest_name,
          booking.guest_email,
          booking.space_name
        );
      }
    }

    if (newStatus === "cancelled") {
      const result = await db.query(
        `SELECT r.*, g.name AS guest_name, g.email AS guest_email, s.name AS space_name
         FROM reservations r
         JOIN guests g ON r.guest_id = g.id
         JOIN spaces s ON r.space_id = s.id
         WHERE r.id = $1`,
        [reservationId]
      );
      if (result.rows.length > 0) {
        const booking = result.rows[0];
        await sendExpirationEmail(
          booking,
          booking.guest_name,
          booking.guest_email,
          booking.space_name
        );
      }
    }

    return res.json({ success: true, reservationId, newStatus });
  } catch (err) {
    console.error("Erro no webhook-test:", err);
    return res.status(500).json({ error: "Erro no webhook-test" });
  }
});

router.post("/cron-run", async (req, res) => {
  try {
    const result = await db.query(
      `UPDATE reservations
       SET status = 'cancelled'
       WHERE status = 'pending'
         AND (payment_created_at IS NULL OR NOW() - payment_created_at > INTERVAL '15 minutes')
       RETURNING id;`
    );

    if (result.rowCount > 0) {
      const ids = result.rows.map((r) => r.id);
      const rows = await db.query(
        `SELECT r.*, g.name AS guest_name, g.email AS guest_email, s.name AS space_name
         FROM reservations r
         JOIN guests g ON r.guest_id = g.id
         JOIN spaces s ON r.space_id = s.id
         WHERE r.id = ANY($1::int[])`,
        [ids]
      );

      for (const booking of rows.rows) {
        try {
          await sendExpirationEmail(
            booking,
            booking.guest_name,
            booking.guest_email,
            booking.space_name
          );
        } catch (err) {
          console.error("Erro enviando e-mail de expiração:", err);
        }
      }
    }

    return res.json({
      success: true,
      cancelledCount: result.rowCount,
      cancelledIds: result.rows.map((r) => r.id),
    });
  } catch (err) {
    console.error("Erro no cron-run:", err);
    return res.status(500).json({ error: "Erro ao executar cron-run" });
  }
});

// =========================================================
// ⏰ CRONJOB AUTOMÁTICO — 1 vez por minuto
// =========================================================
cron.schedule("*/1 * * * *", async () => {
  try {
    console.log("⏱️ Verificando reservas pendentes expiradas...");
    const result = await db.query(
      `UPDATE reservations
       SET status = 'cancelled'
       WHERE status = 'pending'
         AND (payment_created_at IS NULL OR NOW() - payment_created_at > INTERVAL '15 minutes')
       RETURNING id;`
    );

    if (result.rowCount > 0) {
      console.log(
        `🚫 ${result.rowCount} reserva(s) cancelada(s) por expiração.`
      );
      const ids = result.rows.map((r) => r.id);
      const rows = await db.query(
        `SELECT r.*, g.name AS guest_name, g.email AS guest_email, s.name AS space_name
         FROM reservations r
         JOIN guests g ON r.guest_id = g.id
         JOIN spaces s ON r.space_id = s.id
         WHERE r.id = ANY($1::int[])`,
        [ids]
      );
      for (const booking of rows.rows) {
        try {
          await sendExpirationEmail(
            booking,
            booking.guest_name,
            booking.guest_email,
            booking.space_name
          );
        } catch (err) {
          console.error(
            "Erro enviando e-mail de expiração para",
            booking.id,
            err
          );
        }
      }
    }
  } catch (err) {
    console.error("Erro no cronjob de expiração:", err);
  }
});

module.exports = router;
