const express = require("express");
const router = express.Router();
const db = require("../db");

// Rota para buscar espaços disponíveis em uma data
router.get("/available", async (req, res) => {
  const { date } = req.query;

  if (!date) {
    return res.status(400).json({ error: "A data é obrigatória." });
  }

  try {
    const query = `
      SELECT s.*
      FROM spaces s
      LEFT JOIN reservations r ON s.id = r.space_id AND r.reservation_date = $1
      WHERE r.id IS NULL;
    `;
    const result = await db.query(query, [date]);

    res.status(200).json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Erro ao buscar espaços disponíveis." });
  }
});

module.exports = router;
