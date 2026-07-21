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

    const { message } = req.body || {};
    if (!message) {
        return res.status(400).json({ error: 'El mensaje es requerido.' });
    }

    // Obtener la API key desde la variable de entorno de Vercel
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
        return res.status(500).json({ error: 'La variable GEMINI_API_KEY no está configurada en Vercel.' });
    }

    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`;

    try {
        const response = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                contents: [{ parts: [{ text: message }] }]
            })
        });

        const data = await response.json();

        if (!response.ok) {
            console.error('Error desde Gemini API:', data);
            return res.status(response.status).json({ error: data?.error?.message || 'Error en Gemini API' });
        }

        const reply = data.candidates?.[0]?.content?.parts?.[0]?.text || 'No se obtuvo respuesta.';
        return res.status(200).json({ reply });
    } catch (error) {
        console.error('Error interno:', error);
        return res.status(500).json({ error: 'Error interno del servidor.' });
    }
}
