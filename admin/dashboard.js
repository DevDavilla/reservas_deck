const AUTH_TOKEN_KEY = "jwtToken";
const BACKEND_URL = "https://deck-espeto-api.onrender.com";
const reservationsTableBody = document.getElementById("reservationsTableBody");

// Referências aos elementos do formulário de filtro
const filterForm = document.getElementById("filterForm");
const filterDateInput = document.getElementById("filterDate");
const clearFiltersButton = document.getElementById("clearFiltersButton");

// Referências gerais
const noReservationsMessage = document.getElementById("noReservationsMessage");
const logoutButton = document.getElementById("logoutButton");

// Referências ao Modal de Detalhes/Edição
const reservationDetailModal = document.getElementById(
  "reservationDetailModal"
);
const closeDetailModalButton = document.getElementById("closeDetailModal");
const modalTitle = document.getElementById("modalTitle");
const detailForm = document.getElementById("detailForm");

// Detalhes da Reserva (Inputs/Spans)
const detailId = document.getElementById("detailId");
const editReservationId = document.getElementById("editReservationId");
const editGuestId = document.getElementById("editGuestId");
const editSpaceId = document.getElementById("editSpaceId");
const editGuestName = document.getElementById("editGuestName");
const editGuestEmail = document.getElementById("editGuestEmail");
const editGuestPhone = document.getElementById("editGuestPhone");
const editSpaceName = document.getElementById("editSpaceName");
const editReservationDate = document.getElementById("editReservationDate");
const editArrivalTime = document.getElementById("editArrivalTime");
const editGuests = document.getElementById("editGuests");
const editStatus = document.getElementById("editStatus");
const editNotes = document.getElementById("editNotes");
const detailCreatedAt = document.getElementById("detailCreatedAt");
const detailUpdatedAt = document.getElementById("detailUpdatedAt");

// Botões de Ação
const editButton = document.getElementById("editButton");
const saveEditButton = document.getElementById("saveEditButton");
const cancelEditButton = document.getElementById("cancelEditButton");

// Referências de Exclusão
const deleteConfirmationModal = document.getElementById(
  "deleteConfirmationModal"
);
const deleteReservationIdSpan = document.getElementById("deleteReservationId");
const confirmDeleteButton = document.getElementById("confirmDeleteButton");
const cancelDeleteButton = document.getElementById("cancelDeleteButton");

// Referências de Aniversário
const birthdayDetailsContainer = document.getElementById(
  "birthdayDetailsContainer"
);
const isBirthdayDisplay = document.getElementById("isBirthdayDisplay");
const birthdayDateDisplay = document.getElementById("birthdayDateDisplay");
const editBirthdayGiftStatus = document.getElementById(
  "editBirthdayGiftStatus"
);

let currentEditingReservationId = null;

// =========================================================
// 1. FUNÇÕES AUXILIARES DE FORMATAÇÃO E TOAST
// =========================================================

/**
 * CORREÇÃO FUSO HORÁRIO: Garante que o parsing seja feito localmente.
 * O Backend DEVE enviar 'YYYY-MM-DD'.
 */
function formatToLocaleDate(isoDateString) {
  if (!isoDateString) return "N/A";

  // Novo: Cria a data explicitamente na timezone local do cliente, evitando o shift.
  // Isso é essencial quando o backend retorna apenas a data.
  const parts = isoDateString.split("-");
  if (parts.length < 3) return isoDateString; // Retorna a string se não for um formato válido

  // Ano, Mês-1, Dia
  const date = new Date(parts[0], parts[1] - 1, parts[2]);

  if (isNaN(date.getTime())) return "Erro de Data";
  return date.toLocaleDateString("pt-BR");
}

function formatToLocaleDateTime(isoTimestampString) {
  if (!isoTimestampString) return "N/A";
  const date = new Date(isoTimestampString);
  if (isNaN(date.getTime())) return "Erro de Data/Hora";
  return (
    date.toLocaleDateString("pt-BR") + " " + date.toLocaleTimeString("pt-BR")
  );
}

/**
 * Renderiza o status da reserva com cores.
 */
function renderStatus(status) {
  const normalizedStatus = status ? status.toLowerCase() : "aguardando_db"; // CORRIGIDO: Status de fallback
  let colorClass = "bg-gray-600 text-gray-300";
  let text = normalizedStatus.toUpperCase().replace("_", " ");

  if (normalizedStatus === "confirmed") {
    colorClass = "bg-green-600 text-white";
  } else if (normalizedStatus === "pending") {
    colorClass = "bg-yellow-600 text-gray-800";
  } else if (normalizedStatus === "canceled") {
    colorClass = "bg-red-600 text-white";
  } else if (normalizedStatus === "checked_in") {
    colorClass = "bg-indigo-600 text-white";
  } else if (normalizedStatus === "pendente_pix") {
    colorClass = "bg-orange-500 text-white";
    text = "PENDENTE PIX";
  } else if (normalizedStatus === "aguardando_db") {
    colorClass = "bg-gray-600 text-gray-300";
    text = "AGUARDANDO DB";
  }

  return `<span class="px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${colorClass}">${text}</span>`;
}

/**
 * Renderiza o status de aniversário/bônus.
 */
function formatBirthdayStatus(isBirthday, giftStatus) {
  if (!isBirthday) {
    return '<span class="px-2 inline-flex text-xs leading-5 font-semibold rounded-full bg-gray-600 text-gray-300">Não</span>';
  }

  let colorClass = "bg-orange-600 text-white";
  let text = "Bônus Pendente";

  if (giftStatus && giftStatus.includes("delivered")) {
    colorClass = "bg-blue-600 text-white";
    text = "Presente Entregue";
  } else if (giftStatus && giftStatus.includes("consumed")) {
    colorClass = "bg-green-600 text-white";
    text = "Bônus Consumido";
  } else if (giftStatus && giftStatus.includes("not_eligible")) {
    colorClass = "bg-red-600 text-white";
    text = "Não Elegível";
  }

  return `<span class="px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${colorClass}">${text}</span>`;
}

/**
 * Exibe uma mensagem flutuante temporária.
 */
function showToast(message, type = "info") {
  const toastContainer =
    document.getElementById("toastContainer") ||
    (() => {
      const div = document.createElement("div");
      div.id = "toastContainer";
      div.className = "fixed top-5 right-5 z-50 flex flex-col gap-2";
      document.body.appendChild(div);
      return div;
    })();

  const toast = document.createElement("div");
  let bgColor = "#FF8C00";
  let icon = "fa-info-circle";

  if (type === "success") {
    bgColor = "#059669";
    icon = "fa-check-circle";
  } else if (type === "error") {
    bgColor = "#EF4444";
    icon = "fa-times-circle";
  }

  toast.className = `p-4 rounded-lg shadow-xl font-semibold transition-all duration-300 transform translate-x-full opacity-0`;
  toast.style.backgroundColor = bgColor;
  toast.style.color = "white";

  toast.innerHTML = `<i class="fas ${icon} mr-2"></i> ${message}`;
  toastContainer.appendChild(toast);

  setTimeout(() => {
    toast.classList.remove("translate-x-full", "opacity-0");
    toast.classList.add("translate-x-0", "opacity-100");
  }, 100);

  setTimeout(() => {
    toast.classList.remove("translate-x-0", "opacity-100");
    toast.classList.add("translate-x-full", "opacity-0");
    toast.addEventListener("transitionend", () => toast.remove());
  }, 5000);
}

// =========================================================
// 2. FUNÇÕES DE FETCH E RENDERIZAÇÃO
// =========================================================

/**
 * Redireciona para a página de login se não houver token.
 */
function redirectToLogin() {
  localStorage.removeItem(AUTH_TOKEN_KEY);
  window.location.href = "login.html";
}

/**
 * Constrói a URL da API com base nos filtros do formulário.
 */
function buildApiUrlWithFilters() {
  const filterDateInput = document.getElementById("filterDate");
  const params = new URLSearchParams();
  if (filterDateInput && filterDateInput.value) {
    params.append("date", filterDateInput.value);
  }
  const queryString = params.toString();
  return `${BACKEND_URL}/api/reservations${
    queryString ? `?${queryString}` : ""
  }`;
}

/**
 * Busca e renderiza as reservas.
 */
async function fetchReservations() {
  const token = localStorage.getItem(AUTH_TOKEN_KEY);
  if (!token) return redirectToLogin();

  const noReservationsMessage = document.getElementById(
    "noReservationsMessage"
  );
  const reservationsTableBody = document.getElementById(
    "reservationsTableBody"
  );

  reservationsTableBody.innerHTML = `<tr><td colspan="8" class="px-6 py-4 whitespace-nowrap text-center text-sm">Carregando reservas...</td></tr>`;
  noReservationsMessage.classList.add("hidden");

  try {
    const apiUrl = buildApiUrlWithFilters();
    const response = await fetch(apiUrl, {
      headers: { Authorization: `Bearer ${token}` },
    });

    if (response.status === 401 || response.status === 403)
      return redirectToLogin();
    if (!response.ok) throw new Error("Falha ao buscar dados.");

    const currentReservations = await response.json();
    renderReservationsTable(currentReservations);
  } catch (error) {
    console.error("Erro ao buscar reservas:", error);
    reservationsTableBody.innerHTML =
      '<tr><td colspan="8" class="px-6 py-4 text-red-500 text-center">Erro ao carregar dados do servidor.</td></tr>';
  }
}

/**
 * Renderiza as reservas na tabela (MAPEAMENTO CORRIGIDO).
 */
function renderReservationsTable(reservations) {
  const reservationsTableBody = document.getElementById(
    "reservationsTableBody"
  );
  const noReservationsMessage = document.getElementById(
    "noReservationsMessage"
  );

  reservationsTableBody.innerHTML = "";

  if (reservations.length === 0) {
    noReservationsMessage.classList.remove("hidden");
    return;
  }
  noReservationsMessage.classList.add("hidden");

  reservations.forEach((reservation) => {
    const row = document.createElement("tr");
    row.className = "hover:bg-gray-700 transition duration-150";

    // ORDEM CORRETA: 8 COLUNAS (ID, Cliente, Email, Espaço, Data, Status, Aniversário, Ações)
    row.innerHTML = `
			<td class="table-cell" data-label="ID">${reservation.id}</td>
			<td class="table-cell" data-label="Cliente">${
        reservation.guest_name || "N/A"
      }</td> 
			<td class="table-cell" data-label="Email">${reservation.guest_email}</td>
			<td class="table-cell" data-label="Espaço">${reservation.space_name}</td>
			<td class="table-cell" data-label="Data">${formatToLocaleDate(
        reservation.reservation_date
      )}</td>
			<td class="table-cell" data-label="Status">${renderStatus(
        reservation.status
      )}</td>
			
			<td class="table-cell" data-label="Aniversário">
				${formatBirthdayStatus(
          reservation.is_birthday,
          reservation.birthday_gift_status
        )}
			</td>

			<td class="px-6 py-4 whitespace-nowrap text-sm font-medium action-buttons">
				<button data-id="${reservation.id}" class="view-details-btn">
					<i class="fas fa-eye mr-1"></i> Ver
				</button>
				<button data-id="${reservation.id}" class="delete-btn">
					<i class="fas fa-trash-alt mr-1"></i> Excluir
				</button>
			</td>
		`;

    row.querySelector(".view-details-btn").addEventListener("click", (e) => {
      if (e && e.stopPropagation) e.stopPropagation(); // Previne bolha
      showDetails(reservation.id);
    });

    row.querySelector(".delete-btn").addEventListener("click", (e) => {
      if (e && e.stopPropagation) e.stopPropagation(); // Previne bolha
      openDeleteConfirmationModal(reservation.id);
    });

    reservationsTableBody.appendChild(row);
  });
}

// =========================================================
// 3. MODAL DE DETALHES E EDIÇÃO (SHOW DETAILS)
// =========================================================

/**
 * Exibe os detalhes e prepara o modal.
 */
async function showDetails(reservationId) {
  const token = localStorage.getItem(AUTH_TOKEN_KEY);
  const modalContent = document.querySelector("#reservationDetailModal > div");

  try {
    const response = await fetch(
      `${BACKEND_URL}/api/reservations/${reservationId}`,
      {
        headers: { Authorization: `Bearer ${token}` },
      }
    );
    if (!response.ok) throw new Error("Reserva não encontrada.");
    const data = await response.json();

    currentEditingReservationId = reservationId;

    // 1. Preenchimento dos campos básicos
    detailId.textContent = data.id;
    editReservationId.value = data.id;
    editGuestId.value = data.guest_id;
    editSpaceId.value = data.space_id;
    editGuestName.value = data.guest_name || "";
    editGuestEmail.value = data.guest_email || "";
    editGuestPhone.value = data.guest_phone || "";
    editSpaceName.value = data.space_name || "";

    // CORREÇÃO: Usa a função formatada para preencher o input de data
    editReservationDate.value = formatToLocaleDate(data.reservation_date, true)
      ? data.reservation_date.split("T")[0]
      : "";

    editArrivalTime.value = data.arrival_deadline_formatted || "22:00";
    editGuests.value = data.number_of_guests || 1;

    const statusValue = data.status ? data.status.toLowerCase() : "pending";
    editStatus.value = statusValue;

    editNotes.value = data.notes || "";
    detailCreatedAt.textContent = formatToLocaleDateTime(data.created_at);
    detailUpdatedAt.textContent = formatToLocaleDateTime(data.updated_at);

    // 2. Preenchimento dos DETALHES DE ANIVERSÁRIO
    if (data.is_birthday) {
      birthdayDetailsContainer.style.display = "block";
      isBirthdayDisplay.innerHTML = `<strong>Aniversário:</strong> <i class="fas fa-check-circle text-green-500"></i> Sim (Bônus R$100)`;
      birthdayDateDisplay.innerHTML = `<strong>Data Nasc.:</strong> ${formatToLocaleDate(
        data.birthday_date
      )}`;

      editBirthdayGiftStatus.value =
        data.birthday_gift_status || "pending_gift_R100";
      editBirthdayGiftStatus.setAttribute("disabled", "disabled");
    } else {
      birthdayDetailsContainer.style.display = "none";
      editBirthdayGiftStatus.setAttribute("disabled", "disabled");
    }

    // 3. Configurar para modo de visualização
    setFormFieldsReadonly(true);
    editButton.classList.remove("hidden");
    saveEditButton.classList.add("hidden");
    cancelEditButton.classList.add("hidden");

    // 4. Exibir o modal
    reservationDetailModal.classList.remove("hidden");
    setTimeout(() => {
      reservationDetailModal.classList.add("opacity-100");
      modalContent.classList.remove("scale-95", "opacity-0");
      modalContent.classList.add("scale-100", "opacity-100");
    }, 10);
  } catch (error) {
    console.error("LOG: Erro ao mostrar detalhes:", error);
    showToast(
      error.message || "Falha ao carregar detalhes da reserva.",
      "error"
    );
  }
}

/**
 * Define se os campos do formulário de detalhes/edição são somente leitura.
 */
function setFormFieldsReadonly(readonly) {
  // Apenas Status e Presente são editáveis. O restante é sempre readOnly no Dashboard.

  // Configura todos os campos como somente leitura (estado padrão)
  const allInputFields = document.querySelectorAll(
    "#detailForm input, #detailForm textarea, #detailForm select"
  );
  allInputFields.forEach((input) => (input.readOnly = true));

  // Habilita os campos editáveis
  editStatus.disabled = readonly;

  if (birthdayDetailsContainer.style.display === "block") {
    editBirthdayGiftStatus.disabled = readonly;
  } else {
    editBirthdayGiftStatus.disabled = true; // Sempre desabilitado se não for aniversário
  }

  // Aplica classes visuais (simplificado)
  const editableFields = [editStatus, editBirthdayGiftStatus];
  editableFields.forEach((input) => {
    if (readonly) {
      input.style.cursor = "default";
    } else {
      input.style.cursor = "pointer";
    }
  });
}

/**
 * Função para abrir o modal em modo de edição.
 * @param {number} reservationId - O ID da reserva.
 */
function openEditModal(reservationId) {
  // CORREÇÃO: Não chamar showDetails aqui, apenas faz a transição de modo.

  // Timeout para dar tempo de carregar os dados antes de mudar para o modo edição
  setTimeout(() => {
    setFormFieldsReadonly(false);
    editButton.classList.add("hidden");
    saveEditButton.classList.remove("hidden");
    cancelEditButton.classList.remove("hidden");
  }, 100);
}

/**
 * Fecha o modal de detalhes/edição.
 */
function closeReservationModal() {
  const modalContent = document.querySelector("#reservationDetailModal > div");
  reservationDetailModal.classList.remove("opacity-100");
  modalContent.classList.remove("scale-100", "opacity-100");
  modalContent.classList.add("scale-95", "opacity-0");
  setTimeout(() => {
    reservationDetailModal.classList.add("hidden");
  }, 300);
  currentEditingReservationId = null;
}

/**
 * Abre o modal de confirmação de exclusão.
 */
function openDeleteConfirmationModal(reservationId) {
  currentEditingReservationId = reservationId;
  deleteReservationIdSpan.textContent = reservationId;
  deleteConfirmationModal.classList.remove("hidden");
  setTimeout(() => {
    deleteConfirmationModal.classList.add("opacity-100");
    deleteConfirmationModal
      .querySelector("div")
      .classList.remove("scale-95", "opacity-0");
    deleteConfirmationModal
      .querySelector("div")
      .classList.add("scale-100", "opacity-100");
  }, 10);
}

/**
 * Fecha o modal de confirmação de exclusão.
 */
function closeDeleteConfirmationModal() {
  const modal = document.getElementById("deleteConfirmationModal");
  if (modal) {
    modal.classList.remove("opacity-100");
    modal.querySelector("div").classList.remove("scale-100", "opacity-100");
    modal.querySelector("div").classList.add("scale-95", "opacity-0");
    setTimeout(() => modal.classList.add("hidden"), 300);
  }
}

/**
 * Lida com o salvamento da edição.
 * Adicionamos 'e' para prevenir a submissão do formulário.
 */
async function handleSaveEdit(e) {
  // 1. CORREÇÃO CRÍTICA: IMPEDE O COMPORTAMENTO PADRÃO DO FORMULÁRIO
  if (e && e.preventDefault) {
    e.preventDefault();
    console.log("LOG: e.preventDefault() executado, impedindo recarga.");
  } else {
    console.warn(
      "LOG: e.preventDefault() não foi executado. O evento pode não ter sido passado."
    );
  }

  const token = localStorage.getItem(AUTH_TOKEN_KEY);
  if (!token || !currentEditingReservationId) {
    console.error("LOG: Falha na autenticação ou ID de reserva ausente.");
    showToast("Erro de autenticação ou ID ausente.", "error");
    return;
  }

  const updateData = {
    // Status da reserva (Confirmado/Pendente/etc.)
    status: editStatus.value,
    // Status do presente de aniversário
    birthday_gift_status: editBirthdayGiftStatus.disabled
      ? undefined
      : editBirthdayGiftStatus.value,
  };

  console.log("LOG: Dados de PUT a serem enviados:", updateData);

  try {
    const response = await fetch(
      `${BACKEND_URL}/api/reservations/${currentEditingReservationId}`,
      {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(updateData),
      }
    );

    console.log(`LOG: Resposta do Servidor. Status: ${response.status}`);

    // 2. VERIFICAÇÃO FINAL: O MODAL PODE ESTAR FECHANDO AQUI SE HOUVER UM ERRO NA API (400 ou 500)
    if (!response.ok) {
      const errorBody = await response
        .json()
        .catch(() => ({ message: "Erro desconhecido da API." }));
      throw new Error(
        errorBody.message ||
          `Falha ao salvar a reserva. Status: ${response.status}`
      );
    }

    showDetails(currentEditingReservationId);
    fetchReservations();
    showToast("Reserva atualizada com sucesso!", "success");
    closeReservationModal(); // Fecha o modal após o sucesso
  } catch (error) {
    showToast(error.message || "Erro ao salvar alterações.", "error");
    console.error("LOG: Erro ao salvar:", error);
  }
}

document.addEventListener("DOMContentLoaded", () => {
  // 1. Carrega dados na inicialização
  fetchReservations();

  // --- Filtros e Logout ---
  document.getElementById("filterForm").addEventListener("submit", (e) => {
    e.preventDefault();
    fetchReservations();
  });

  document
    .getElementById("clearFiltersButton")
    .addEventListener("click", () => {
      const filterDateInput = document.getElementById("filterDate");
      if (filterDateInput) filterDateInput.value = "";
      fetchReservations();
    });

  document
    .getElementById("logoutButton")
    .addEventListener("click", redirectToLogin);

  // --- Modals e Edição ---
  document
    .getElementById("closeDetailModal")
    .addEventListener("click", closeReservationModal);

  // Lógica de Reabrir/Cancelar Edição (Volta para o modo de visualização)
  document.getElementById("cancelEditButton").addEventListener("click", () => {
    // Recarrega os dados para reverter as alterações não salvas
    showDetails(currentEditingReservationId);
  });

  // Habilita o modo de edição
  // CORREÇÃO: Adiciona (e) para evitar ReferenceError e stopPropagation
  editButton.addEventListener("click", (e) => {
    if (e && e.stopPropagation) e.stopPropagation();
    // openEditModal faz a transição de visualização para edição.
    openEditModal(currentEditingReservationId);
  });

  // 4. Salvar Alterações (PUT)
  document
    .getElementById("saveEditButton")
    .addEventListener("click", handleSaveEdit); // Listener de clique

  // 5. Exclusão (DELETE)
  confirmDeleteButton.addEventListener("click", async () => {
    const token = localStorage.getItem(AUTH_TOKEN_KEY);
    const reservationId = currentEditingReservationId;

    if (!reservationId) return;

    showToast("Excluindo reserva...", "info");

    try {
      const response = await fetch(
        `${BACKEND_URL}/api/reservations/${reservationId}`,
        {
          method: "DELETE",
          headers: { Authorization: `Bearer ${token}` },
        }
      );

      if (!response.ok) throw new Error("Falha ao excluir reserva.");

      showToast("Reserva excluída com sucesso!", "success");
      closeDeleteConfirmationModal();
      fetchReservations();
    } catch (error) {
      console.error("Erro ao excluir reserva:", error);
      showToast(
        error.message || "Erro ao excluir reserva. Tente novamente.",
        "error"
      );
    }
  });

  // 6. Fechamento de Modals
  // Listener para fechar ao clicar no overlay do modal principal
  reservationDetailModal.addEventListener("click", (event) => {
    if (event.target === reservationDetailModal) closeReservationModal();
  });

  // Fecha o modal de exclusão ao clicar fora
  deleteConfirmationModal.addEventListener("click", (event) => {
    if (event.target === deleteConfirmationModal)
      document.getElementById("cancelDeleteButton").click();
  });

  // Listener do botão Cancelar do modal de exclusão
  document
    .getElementById("cancelDeleteButton")
    .addEventListener("click", () => {
      closeDeleteConfirmationModal();
    });
});
