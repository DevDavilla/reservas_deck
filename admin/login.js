document.addEventListener("DOMContentLoaded", () => {
  const loginForm = document.getElementById("loginForm");
  const emailInput = document.getElementById("email");
  const passwordInput = document.getElementById("password");
  const errorMessage = document.getElementById("errorMessage");

  loginForm.addEventListener("submit", async (event) => {
    event.preventDefault(); // Impede o envio padrão do formulário

    const email = emailInput.value;
    const password = passwordInput.value;

    errorMessage.classList.add("hidden"); // Esconde mensagens de erro anteriores
    errorMessage.textContent = ""; // Limpa o texto da mensagem

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ email, password }),
      });

      const data = await response.json();

      if (response.ok) {
        // Login bem-sucedido: armazena o token e redireciona
        localStorage.setItem("jwtToken", data.token);
        window.location.href = "dashboard.html"; // Redireciona para o dashboard
      } else {
        // Login falhou: exibe mensagem de erro
        errorMessage.textContent =
          data.error || "Erro ao fazer login. Tente novamente.";
        errorMessage.classList.remove("hidden");
      }
    } catch (error) {
      console.error("Erro de rede ou servidor:", error);
      errorMessage.textContent =
        "Não foi possível conectar ao servidor. Tente novamente.";
      errorMessage.classList.remove("hidden");
    }
  });
});
