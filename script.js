// Intento de obtener la API key local solo si existe config.js (evita errores 404 si no está en GitHub)
const getLocalApiKey = async () => {
    try {
        const config = await import("./config.js");
        return config.geminiApiKey || "";
    } catch (e) {
        return "";
    }
};

const chatBox = document.getElementById("chat-box");
const userInput = document.getElementById("user-input");
const sendBtn = document.getElementById("send-btn");
const newChatBtn = document.getElementById("new-chat");
const welcomeScreen = document.getElementById("welcome-screen");

// Estado de la conversación en memoria (arreglo de turnos con role 'user' y 'model')
let conversationState = [];

// Ocultar pantalla de bienvenida si hay mensajes
const checkWelcomeScreen = () => {
    if (welcomeScreen && chatBox.querySelectorAll(".message-wrapper").length > 0) {
        welcomeScreen.style.display = "none";
    } else if (welcomeScreen) {
        welcomeScreen.style.display = "flex";
    }
};

// Cargar historial de chat y estado guardado
window.onload = () => {
    const savedChat = localStorage.getItem("chatHistory");
    const savedState = localStorage.getItem("chatState");

    if (savedChat && savedChat.trim() !== "") {
        chatBox.innerHTML = savedChat;
        checkWelcomeScreen();
        chatBox.scrollTop = chatBox.scrollHeight;
    }

    if (savedState) {
        try {
            conversationState = JSON.parse(savedState);
        } catch (e) {
            console.error("Error al cargar estado de la conversación:", e);
            conversationState = [];
        }
    }
};

// Guardar historial en localStorage
const saveChatHistory = () => {
    const clone = chatBox.cloneNode(true);
    const typingIndicator = clone.querySelector(".typing-wrapper");
    if (typingIndicator) typingIndicator.remove();
    localStorage.setItem("chatHistory", clone.innerHTML);
    localStorage.setItem("chatState", JSON.stringify(conversationState));
};

// Parser liviano para formatear respuestas en Markdown (negritas, código, listas)
const parseMarkdown = (text) => {
    if (!text) return "";
    
    // Escapar HTML básico
    let html = text
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");

    // Bloques de código (```código```)
    html = html.replace(/```(?:[a-z]+)?\n([\s\S]*?)```/g, (match, code) => {
        return `<pre><code>${code.trim()}</code></pre>`;
    });

    // Código en línea (`código`)
    html = html.replace(/`([^`]+)`/g, "<code>$1</code>");

    // Negrita (**texto**)
    html = html.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");

    // Cursiva (*texto*)
    html = html.replace(/\*([^*]+)\*/g, "<em>$1</em>");

    // Saltos de línea (convertir a <br> fuera de etiquetas pre)
    const parts = html.split(/(<pre>[\s\S]*?<\/pre>)/g);
    html = parts.map((part) => {
        if (part.startsWith("<pre>")) return part;
        return part.replace(/\n/g, "<br>");
    }).join("");

    return html;
};

// Agregar mensaje con estructura visual y avatares
const addMessage = (message, sender) => {
    if (welcomeScreen) welcomeScreen.style.display = "none";

    const wrapper = document.createElement("div");
    wrapper.classList.add("message-wrapper", sender === "user" ? "user-wrapper" : "bot-wrapper");

    const avatar = document.createElement("div");
    avatar.classList.add("msg-avatar");
    avatar.textContent = sender === "user" ? "Tú" : "IA";

    const msgDiv = document.createElement("div");
    msgDiv.classList.add("message", sender === "user" ? "user-message" : "bot-message");

    if (sender === "user") {
        msgDiv.textContent = message;
    } else {
        msgDiv.innerHTML = parseMarkdown(message);
    }

    wrapper.appendChild(avatar);
    wrapper.appendChild(msgDiv);

    chatBox.appendChild(wrapper);
    chatBox.scrollTop = chatBox.scrollHeight;

    saveChatHistory();
    return wrapper;
};

// Mostrar indicador animado de puntos rebotando
const showTyping = () => {
    if (welcomeScreen) welcomeScreen.style.display = "none";

    const wrapper = document.createElement("div");
    wrapper.classList.add("message-wrapper", "bot-wrapper", "typing-wrapper");

    const avatar = document.createElement("div");
    avatar.classList.add("msg-avatar");
    avatar.textContent = "IA";

    const typingDiv = document.createElement("div");
    typingDiv.classList.add("message", "bot-message", "typing-indicator");
    typingDiv.innerHTML = `
        <span class="typing-dot"></span>
        <span class="typing-dot"></span>
        <span class="typing-dot"></span>
    `;

    wrapper.appendChild(avatar);
    wrapper.appendChild(typingDiv);
    chatBox.appendChild(wrapper);
    chatBox.scrollTop = chatBox.scrollHeight;

    return wrapper;
};

// Consultar la API enviando el historial completo para mantener memoria de la charla
const getBotReply = async (history) => {
    // 1. Intentar servidor backend de Vercel (/api/chat) enviando todo el historial 'contents'
    try {
        const response = await fetch("/api/chat", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ contents: history })
        });

        if (response.ok) {
            const data = await response.json();
            return data.reply || "No se obtuvo respuesta.";
        }

        // Si Vercel devuelve un error específico
        if (response.status !== 404) {
            const errorData = await response.json().catch(() => ({}));
            if (errorData?.error) {
                return `⚠️ ${errorData.error}`;
            }
        }
    } catch (e) {
        console.log("Servidor /api/chat no disponible, probando conexión directa...");
    }

    // 2. Fallback para pruebas locales en caso de existir config.js
    const localKey = await getLocalApiKey();
    if (!localKey) {
        return "⚠️ No se encontró la clave de API. Asegúrate de configurar GEMINI_API_KEY en las variables de entorno de Vercel.";
    }

    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${localKey}`;

    try {
        const response = await fetch(url, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                contents: history,
                systemInstruction: {
                    parts: [{ text: "Eres un asistente de Inteligencia Artificial profesional, muy atento y amigable." }]
                }
            })
        });

        const data = await response.json();

        if (!response.ok) {
            console.error("Error desde API:", data);
            return data?.error?.message || "Ocurrió un error al comunicarse con la API.";
        }

        return (
            data.candidates?.[0]?.content?.parts?.[0]?.text || "No pude obtener una respuesta."
        );
    } catch (error) {
        console.error("Error de red:", error);
        return "Error de conexión. Revisa tu acceso a internet.";
    }
};

// Enviar mensaje acumulando el contexto
const handleSend = async () => {
    const message = userInput.value.trim();
    if (message === "") return;

    // Deshabilitar entrada mientras responde
    userInput.value = "";
    userInput.disabled = true;
    sendBtn.disabled = true;

    // 1. Agregar mensaje del usuario a la vista
    addMessage(message, "user");

    // 2. Agregar turno del usuario al estado de memoria
    conversationState.push({
        role: "user",
        parts: [{ text: message }]
    });

    const typingWrapper = showTyping();

    try {
        // 3. Consultar la API pasando TODO el historial acumulado
        const botReply = await getBotReply(conversationState);
        typingWrapper.remove();
        
        // 4. Agregar respuesta del bot a la vista
        addMessage(botReply, "bot");

        // 5. Agregar turno de la IA al estado de memoria
        conversationState.push({
            role: "model",
            parts: [{ text: botReply }]
        });

        saveChatHistory();
    } catch (err) {
        console.error("Error al procesar respuesta:", err);
        typingWrapper.remove();
        addMessage("⚠️ Ocurrió un error al enviar tu mensaje.", "bot");
    } finally {
        // Habilitar entrada nuevamente garantizado
        userInput.disabled = false;
        sendBtn.disabled = false;
        userInput.focus();
    }
};

// Eventos
sendBtn.onclick = handleSend;

userInput.addEventListener("keypress", (e) => {
    if (e.key === "Enter") {
        handleSend();
    }
});

newChatBtn.onclick = () => {
    chatBox.innerHTML = "";
    conversationState = [];
    if (welcomeScreen) {
        chatBox.appendChild(welcomeScreen);
        welcomeScreen.style.display = "flex";
    }
    localStorage.removeItem("chatHistory");
    localStorage.removeItem("chatState");
};


