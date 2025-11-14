// public/script.js

// === CONSTANTES GLOBAIS ===
const SPACE_PRICES = {
  mesa: 150.0,
  bistro: 100.0,
};
const BACKEND_URL = "https://deck-espeto-api.onrender.com"; // URL do seu backend (Node/Express)

// === REFERÊNCIAS AOS ELEMENTOS HTML ===
const reservationDateInput = document.getElementById("reservationDate");
const baladaMap = document.getElementById("baladaMap");
const mapMessage = document.getElementById("mapMessage");
const mapSection = document.querySelector(".map-section");
const bookingForm = document.getElementById("bookingForm");
const selectedSpaceName = document.getElementById("selectedSpaceName");
const selectedSpaceId = document.getElementById("selectedSpaceId");
const selectedSpaceCapacity = document.getElementById("selectedSpaceCapacity");
const guestNameInput = document.getElementById("guestName");
const guestPhoneInput = document.getElementById("guestPhone");
const guestEmailInput = document.getElementById("guestEmail");
const numberOfGuestsInput = document.getElementById("numberOfGuests");
const notesInput = document.getElementById("notes");

// Referências para Aniversário (ambas páginas, se aplicável)
const isBirthdayCheckbox = document.getElementById("isBirthdayReservation");
const birthdayDateInput = document.getElementById("birthdayDate");
const birthdayDateContainer = document.getElementById("birthdayDateContainer");
const birthdaySection = document.getElementById("birthdaySection");

// === VARIÁVEIS DE ESTADO ===
let availableSpaces = [];
let selectedSpace = null;

// =================================================================
// FUNÇÕES AUXILIARES E VISUAIS
// =================================================================

/**
 * FUNÇÃO showToast CORRIGIDA: Usa cores HEX para garantir que o background seja exibido.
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

  let bgColor = "#FF8C00"; // Info (Laranja Principal)
  let icon = "fa-info-circle";

  if (type === "success") {
    bgColor = "#059669"; // Verde (Sucesso)
    icon = "fa-check-circle";
  } else if (type === "error") {
    bgColor = "#EF4444"; // Vermelho (Perigo)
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

function setMinDate() {
  const today = new Date();
  const formattedDate =
    today.getFullYear() +
    "-" +
    String(today.getMonth() + 1).padStart(2, "0") +
    "-" +
    String(today.getDate()).padStart(2, "0");
  if (reservationDateInput) reservationDateInput.min = formattedDate;
}

function getSpaceIcon(name) {
  if (name.toLowerCase().includes("mesa"))
    return '<i class="fas fa-chair icon"></i>';
  if (
    name.toLowerCase().includes("bistrô") ||
    name.toLowerCase().includes("bistro")
  )
    return '<i class="fas fa-cocktail icon"></i>';
  return '<i class="fas fa-cube icon"></i>';
}

function formatarData(dataString) {
  const data = new Date(dataString);
  if (isNaN(data.getTime())) return dataString;
  const dia = String(data.getDate()).padStart(2, "0");
  const mes = String(data.getMonth() + 1).padStart(2, "0");
  const ano = data.getFullYear();
  return `${dia}/${mes}/${ano}`;
}

// =================================================================
// LÓGICA DA PÁGINA DE RESERVA
// =================================================================

async function fetchAvailableSpaces(date) {
  if (mapMessage) mapMessage.textContent = "Buscando espaços disponíveis...";
  if (baladaMap) baladaMap.innerHTML = "";
  if (mapSection) mapSection.classList.remove("active");
  if (bookingForm) bookingForm.classList.add("hidden", "opacity-0");
  selectedSpace = null;

  try {
    const response = await fetch(
      `${BACKEND_URL}/api/spaces/available?date=${date}`
    );
    if (!response.ok) throw new Error("Falha ao buscar espaços.");
    availableSpaces = await response.json();
    renderBaladaMap();

    checkBirthdayEligibility(date);
  } catch (error) {
    console.error(error);
    if (mapMessage) mapMessage.textContent = "Erro ao carregar espaços.";
    showToast("Erro ao carregar espaços.", "error");
  }
}

function renderBaladaMap() {
  if (!baladaMap || !mapSection) return;

  baladaMap.innerHTML = "";
  mapMessage.textContent = "";

  if (availableSpaces.length === 0) {
    mapMessage.textContent =
      "Nenhum espaço disponível nesta data. Por favor, escolha outra.";
    mapSection.classList.remove("active");
    return;
  }

  mapSection.classList.add("active");

  availableSpaces
    .sort((a, b) => {
      const numA = parseInt(a.name.match(/\d+/)?.[0] || 0);
      const numB = parseInt(b.name.match(/\d+/)?.[0] || 0);

      const typeA = a.name.includes("Mesa") ? 0 : 1;
      const typeB = b.name.includes("Mesa") ? 0 : 1;

      if (typeA !== typeB) return typeA - typeB;
      return numA - numB;
    })
    .forEach((space) => {
      const spaceItem = document.createElement("div");
      spaceItem.className =
        "space-item flex flex-col items-center justify-center p-4 rounded-lg cursor-pointer transition-all duration-300 ease-in-out";
      spaceItem.dataset.id = space.id;
      spaceItem.dataset.name = space.name;
      spaceItem.dataset.capacity = space.capacity;
      spaceItem.dataset.type = space.name.includes("Mesa") ? "mesa" : "bistro";

      spaceItem.innerHTML = `
				${getSpaceIcon(space.name)}
				<span class="font-bold mt-2">${space.name.replace("Mesa ", "M")}</span>
				<small class="text-sm">Capacidade: ${space.capacity}</small>
			`;

      spaceItem.addEventListener("click", () => selectSpace(space, spaceItem));

      baladaMap.appendChild(spaceItem);
    });

  baladaMap.classList.add("opacity-100");
  mapSection.scrollIntoView({ behavior: "smooth", block: "start" });
}

function selectSpace(space, spaceElement) {
  document.querySelectorAll(".space-item.selected").forEach((item) => {
    item.classList.remove("selected");
  });

  spaceElement.classList.add("selected");

  selectedSpace = space;
  selectedSpaceName.textContent = space.name;
  selectedSpaceId.value = space.id;
  selectedSpaceCapacity.value = space.capacity;

  numberOfGuestsInput.min = 1;
  if (space.capacity) {
    numberOfGuestsInput.max = space.capacity;
    if (
      parseInt(numberOfGuestsInput.value) > space.capacity ||
      parseInt(numberOfGuestsInput.value) === 0
    ) {
      numberOfGuestsInput.value = 1;
    }
  } else {
    numberOfGuestsInput.removeAttribute("max");
  }

  bookingForm.classList.remove("hidden");
  setTimeout(() => {
    bookingForm.classList.add("opacity-100");
    bookingForm.scrollIntoView({ behavior: "smooth", block: "start" });
  }, 10);

  showToast(`Espaço "${space.name}" selecionado.`, "info");
}

function checkBirthdayEligibility(selectedDate) {
  if (!isBirthdayCheckbox || !selectedDate) return;

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const reservationDate = new Date(selectedDate + "T00:00:00");

  const diffTime = reservationDate.getTime() - today.getTime();
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

  const isEligible = diffDays > 0;

  if (!isEligible) {
    isBirthdayCheckbox.checked = false;
    isBirthdayCheckbox.disabled = true;
    updateBirthdayFieldsDisplay();
    showToast(
      "Reservas de aniversário devem ser feitas com 1 dia de antecedência.",
      "error"
    );
  } else {
    isBirthdayCheckbox.disabled = false;
  }
}

function updateBirthdayFieldsDisplay() {
  if (
    !isBirthdayCheckbox ||
    !birthdayDateContainer ||
    !birthdaySection ||
    !birthdayDateInput
  )
    return;

  if (isBirthdayCheckbox.checked) {
    birthdayDateContainer.classList.remove("hidden");
    birthdayDateInput.setAttribute("required", "required");
    birthdaySection.style.borderColor = "var(--cor-acento-principal)";
  } else {
    birthdayDateContainer.classList.add("hidden");
    birthdayDateInput.removeAttribute("required");
    birthdaySection.style.borderColor = "var(--cor-borda-input)";
  }
}

async function handleBookingSubmit(event) {
  event.preventDefault();
  if (!selectedSpace) {
    showToast("Por favor, selecione um espaço.", "error");
    return;
  }

  const selectedDate = reservationDateInput.value;
  const isBirthday = isBirthdayCheckbox.checked;
  let birthdayDate = null;

  if (isBirthday) {
    birthdayDate = birthdayDateInput.value;
    if (!birthdayDate) {
      showToast(
        "A data de nascimento é obrigatória para a reserva de aniversário.",
        "error"
      );
      return;
    }

    const today = new Date();
    const reservationDate = new Date(selectedDate + "T00:00:00");
    const dateOnlyToday = new Date(
      today.getFullYear(),
      today.getMonth(),
      today.getDate()
    ).getTime();
    const reservationStartOfDay = reservationDate.getTime();

    if (dateOnlyToday >= reservationStartOfDay) {
      showToast(
        "Reservas de aniversário devem ser feitas com pelo menos 1 dia de antecedência.",
        "error"
      );
      return;
    }
  }

  // 1. Coleta e Valida Dados
  const guestPhoneClean = guestPhoneInput.value.replace(/\D/g, "");
  const guestEmailPlaceholder = guestEmailInput.value || "placeholder@deck.com";

  const bookingData = {
    guest_name: guestNameInput.value,
    guest_phone: guestPhoneClean,
    guest_email: guestEmailPlaceholder,
    space_id: parseInt(selectedSpaceId.value),
    reservation_date: selectedDate,
    arrival_deadline: "22:00:00",
    number_of_guests: parseInt(numberOfGuestsInput.value),
    notes: notesInput.value,

    is_birthday_reservation: isBirthday,
    birthday_date: birthdayDate,
  };

  if (bookingData.number_of_guests < 1) {
    showToast("O número de pessoas deve ser pelo menos 1.", "error");
    return;
  }

  if (
    selectedSpaceCapacity.value &&
    bookingData.number_of_guests > parseInt(selectedSpaceCapacity.value)
  ) {
    showToast(
      `Este espaço comporta no máximo ${selectedSpaceCapacity.value} pessoas.`,
      "error"
    );
    return;
  }

  showToast("Criando reserva e prosseguindo para o checkout...", "info");

  try {
    // 2. Envio para a API do Backend (Cria a reserva)
    const response = await fetch(`${BACKEND_URL}/api/reservations/client`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(bookingData),
    });

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(errorData.error || "Erro ao processar sua reserva.");
    }

    const responseData = await response.json();

    // 3. FLUXO CHECKOUT: Redireciona para a página de checkout (pagamento)
    showToast("Reserva salva! Redirecionando para o Checkout...", "success");

    const checkoutUrl = `checkout.html?reservationId=${responseData.id}`;

    setTimeout(() => {
      window.location.href = checkoutUrl;
    }, 1500);
  } catch (error) {
    console.error(error);
    showToast(error.message || "Erro inesperado ao salvar a reserva.", "error");
  }
}

// =================================================================
// LÓGICA DA PÁGINA DE CHECKOUT
// =================================================================

function getReservationIdFromUrl() {
  const params = new URLSearchParams(window.location.search);
  return params.get("reservationId");
}

async function loadCheckoutData() {
  const reservationId = getReservationIdFromUrl();
  const qrCodeImage = document.getElementById("qrCodeImage");
  const pixAmountSpan = document.getElementById("pixAmount");
  const pixCodeInput = document.getElementById("pixCodeInput");
  const copyPixCodeBtn = document.getElementById("copyPixCodeBtn");

  if (!reservationId || !qrCodeImage) {
    showToast(
      "ID da reserva não encontrado. Retorne à página inicial.",
      "error"
    );
    return;
  }

  showToast(
    `Buscando dados de pagamento para a Reserva #${reservationId}...`,
    "info"
  );

  try {
    // Chamada para a rota de geração de Pix (usada na sua aplicação)
    const response = await fetch(`${BACKEND_URL}/api/pix/generate-pix`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reservationId }),
    });

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(
        errorData.error || "Falha ao gerar QR Code Mercado Pago."
      );
    }

    const data = await response.json();

    // 1. Preenche a imagem do QR Code (Base64)
    qrCodeImage.src = `data:image/jpeg;base64,${data.qrCodeImage}`;

    // 2. Preenche o valor
    pixAmountSpan.textContent = data.amount.toFixed(2).replace(".", ",");

    // 3. Preenche o código copia e cola
    pixCodeInput.value = data.pixCode;

    showToast(
      "QR Code Pix gerado com sucesso! Aguardando pagamento.",
      "success"
    );

    // 4. Configura o botão Copia e Cola
    if (copyPixCodeBtn) {
      copyPixCodeBtn.addEventListener("click", () => {
        navigator.clipboard.writeText(data.pixCode);
        showToast("Código Pix copiado!", "info");
      });
    }
  } catch (error) {
    console.error("Erro no Checkout:", error);
    qrCodeImage.alt = "Erro ao carregar QR Code";
    qrCodeImage.style.opacity = 0.1;
    showToast(
      error.message || "Não foi possível carregar os dados de pagamento.",
      "error"
    );
  }
}

// =================================================================
// INICIALIZAÇÃO E DETECÇÃO DE PÁGINA
// =================================================================

document.addEventListener("DOMContentLoaded", () => {
  const isCheckoutPage = window.location.pathname.includes("checkout.html");

  if (isCheckoutPage) {
    // --- INICIALIZAÇÃO DA PÁGINA DE CHECKOUT ---
    loadCheckoutData();
  } else {
    // --- INICIALIZAÇÃO DA PÁGINA DE RESERVA ---
    setMinDate();

    if (reservationDateInput) {
      reservationDateInput.addEventListener("change", (e) => {
        const selectedDate = e.target.value;
        if (selectedDate) {
          fetchAvailableSpaces(selectedDate);
        } else {
          baladaMap.innerHTML = "";
          mapMessage.textContent = "Selecione uma data para ver os espaços.";
          mapSection.classList.remove("active");
          bookingForm.classList.add("hidden", "opacity-0");
        }
      });
    }

    if (isBirthdayCheckbox) {
      isBirthdayCheckbox.addEventListener(
        "change",
        updateBirthdayFieldsDisplay
      );
      reservationDateInput.addEventListener("change", () => {
        if (reservationDateInput.value) {
          checkBirthdayEligibility(reservationDateInput.value);
        }
      });
      updateBirthdayFieldsDisplay();
    }

    if (bookingForm)
      bookingForm.addEventListener("submit", handleBookingSubmit);

    const newBookingButton = document.getElementById("newBookingButton");
    if (newBookingButton) {
      newBookingButton.addEventListener("click", () => {
        window.location.reload();
      });
    }
  }
});
