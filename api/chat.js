export default async function handler(req, res) {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

    if (req.method === 'OPTIONS') {
        return res.status(200).end();
    }

    if (req.method !== 'POST') {
        return res.status(405).json({ error: 'Método no permitido. Usa POST.' });
    }

    // Parsear el cuerpo de la solicitud en caso de ser un string
    let body = req.body;
    if (typeof body === 'string') {
        try {
            body = JSON.parse(body);
        } catch (e) {
            console.error('Error al parsear body:', e);
        }
    }

    const { message, contents } = body || {};

    // Construir la estructura de mensajes para la API de Gemini (multi-turno)
    let payloadContents = [];
    if (Array.isArray(contents) && contents.length > 0) {
        payloadContents = contents;
    } else if (message) {
        payloadContents = [{ role: 'user', parts: [{ text: message }] }];
    } else {
        return res.status(400).json({ error: 'El mensaje o el historial de conversación es requerido.' });
    }

    // Obtener la API key desde la variable de entorno de Vercel
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
        return res.status(500).json({ 
            error: 'La variable GEMINI_API_KEY no está configurada en Vercel. Asegúrate de hacer un "Redeploy" en Vercel después de agregar la variable.' 
        });
    }

    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`;

    // System Instruction para darle personalidad profesional
    const payload = {
        contents: payloadContents,
        systemInstruction: {
            parts: [{ 
                text: "Eres un asistente de Inteligencia Artificial profesional, muy atento, claro y amigable. Responde siempre de forma coherente con el contexto de la conversación previa y utiliza un excelente formato Markdown para el código y el texto." 
            }]
        }
    };

    try {
        const response = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        const data = await response.json();

        if (!response.ok) {
            console.error('Error desde Gemini API:', data);
            return res.status(response.status).json({ error: data?.error?.message || 'Error en Gemini API' });
        }

        const reply = data.candidates?.[0]?.content?.parts?.[0]?.text || 'No se obtuvo respuesta de Gemini.';
        return res.status(200).json({ reply });
    } catch (error) {
        console.error('Error interno:', error);
        return res.status(500).json({ error: 'Error interno del servidor en Vercel.' });
    }
}


