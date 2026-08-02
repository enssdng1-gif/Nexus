const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const nodemailer = require('nodemailer');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
require('dotenv').config();

const GROQ_API_KEY = process.env.GROQ_API_KEY;
const BOT_API_KEY = process.env.BOT_API_KEY || 'gizli_anahtar_123'; // Telegram bot ile haberleşmek için
const BANNED_IPS_FILE = path.join(__dirname, 'banned_ips.json');

// Yasaklı IP'leri yükle (hafızada tut - Render'da dosya sistemi geçici)
let bannedIPs = [];
if (fs.existsSync(BANNED_IPS_FILE)) {
    try { bannedIPs = JSON.parse(fs.readFileSync(BANNED_IPS_FILE, 'utf8')); } catch(e) {}
}

// Gerçek IP'yi al (Render proxy'nin arkasında x-forwarded-for kullanılır)
function getClientIp(headers, fallback) {
    const forwarded = headers['x-forwarded-for'] || headers['x-real-ip'] || fallback || '';
    return forwarded.split(',')[0].trim().replace('::ffff:', '');
}


const app = express();
const server = http.createServer(app);
const io = new Server(server, {
    cors: { origin: "*" }
});

const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// IP Ban Middleware (HTTP istekleri için)
app.use((req, res, next) => {
    const clientIp = getClientIp(req.headers, req.socket.remoteAddress);
    if (bannedIPs.includes(clientIp)) {
        return res.status(403).send('<h1>Erişiminiz engellenmiştir.</h1>');
    }
    next();
});

// Socket.io Multiplayer Logic
io.on('connection', (socket) => {
    const clientIp = getClientIp(
        socket.handshake.headers,
        socket.handshake.address
    );

    // Banlı IP'yi bağlanınca hemen at
    if (bannedIPs.includes(clientIp)) {
        console.log(`Banned IP tried to connect: ${clientIp}`);
        socket.disconnect(true);
        return;
    }

    socket.ip_address = clientIp;
    console.log(`User connected: ${socket.id} | IP: ${clientIp}`);

    // Join a specific game room
    socket.on('joinRoom', (room) => {
        socket.join(room);
        console.log(`User ${socket.id} joined room ${room}`);
        
        // Notify others in the room
        socket.to(room).emit('userJoined', socket.id);
        
        // Count users
        const roomSize = io.sockets.adapter.rooms.get(room)?.size || 0;
        io.to(room).emit('roomUpdate', { size: roomSize });
    });

    // Generic game action relay
    socket.on('gameAction', ({ room, action, data }) => {
        // Send to everyone in the room EXCEPT the sender
        socket.to(room).emit('gameAction', { action, data, sender: socket.id });
    });

    socket.on('disconnect', () => {
        console.log('User disconnected:', socket.id);
    });
});

const https = require('https');

// ==========================================
// TELEGRAM BOT API ENDPOINTS
// ==========================================
app.get('/api/bot/status', (req, res) => {
    const activeUsers = io.engine.clientsCount;
    res.json({
        success: true,
        online: activeUsers,
        status: "OK",
        uptime: process.uptime()
    });
});

app.get('/api/bot/users', (req, res) => {
    const users = [];
    io.sockets.sockets.forEach((s) => {
        users.push({
            socket_id: s.id,
            ip: s.ip_address || 'bilinmiyor',
            rooms: Array.from(s.rooms).filter(r => r !== s.id)
        });
    });
    res.json({ success: true, count: users.length, users });
});

app.post('/api/bot/ban', (req, res) => {
    const { api_key, target_ip } = req.body;
    if (api_key !== BOT_API_KEY) {
        return res.status(401).json({ success: false, message: 'Unauthorized' });
    }
    if (!target_ip) {
        return res.status(400).json({ success: false, message: 'target_ip required' });
    }

    if (!bannedIPs.includes(target_ip)) {
        bannedIPs.push(target_ip);
        // Dosyaya kaydetmeye çalış (Render'da geçici ama yine de dene)
        try { fs.writeFileSync(BANNED_IPS_FILE, JSON.stringify(bannedIPs, null, 2)); } catch(e) {}
    }
    
    // Şu an bağlı tüm soketleri tara ve bu IP'den olanları at
    let kickedCount = 0;
    io.sockets.sockets.forEach((s) => {
        if (s.ip_address === target_ip) {
            s.disconnect(true);
            kickedCount++;
        }
    });

    res.json({ success: true, message: `${target_ip} banlandı. ${kickedCount} bağlantı koparıldı.` });
});
// ==========================================

// Chat endpoint for Novia AI
app.post('/api/chat', async (req, res) => {
    const { history } = req.body;

    if (!history || !Array.isArray(history) || history.length === 0) {
        return res.status(400).json({ success: false, message: 'Geçersiz istek.' });
    }

    try {
        const messages = [
            {
                role: 'system',
                content: 'Sen Novia adında samimi, akıcı ve doğal konuşan bir yapay zeka sohbet arkadaşısın. Kullanıcı sana "sa", "selam", "nasılsın" gibi günlük ifadelerle gelirse sen de doğal ve dostça sohbet et. Asla "sorunuz çok kısa", "size nasıl yardım edebilirim" gibi robotik kalıplar kullanma. Soru sorulursa doğrudan ve net cevap ver, muhabbet edilirse muhabbete katıl. Site, oyunlar veya platform hakkında sadece konu açılırsa yorum yap. Türkçe konuş ve gereksiz yere cevapları uzatma.'
            },
            ...history
        ];

        const postData = JSON.stringify({
            model: 'llama-3.1-8b-instant',
            messages: messages,
            temperature: 0.7,
            max_tokens: 1024
        });

        const options = {
            hostname: 'api.groq.com',
            port: 443,
            path: '/openai/v1/chat/completions',
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${GROQ_API_KEY}`,
                'Content-Type': 'application/json',
                'Content-Length': Buffer.byteLength(postData)
            }
        };

        const groqReq = https.request(options, (groqRes) => {
            let body = '';
            groqRes.on('data', (chunk) => { body += chunk; });
            groqRes.on('end', () => {
                try {
                    const data = JSON.parse(body);
                    if (data.choices && data.choices.length > 0) {
                        res.status(200).json({ success: true, reply: data.choices[0].message.content });
                    } else {
                        console.error('Groq API Error:', data);
                        res.status(500).json({ success: false, message: 'Yapay zeka yanıt veremedi.' });
                    }
                } catch (e) {
                    console.error('Parse Error:', e);
                    res.status(500).json({ success: false, message: 'Yanıt işlenemedi.' });
                }
            });
        });

        groqReq.on('error', (error) => {
            console.error('Chat API Error:', error);
            res.status(500).json({ success: false, message: 'Yapay zeka ile iletişim kurulamadı.' });
        });

        groqReq.write(postData);
        groqReq.end();

    } catch (error) {
        console.error('Server Error:', error);
        res.status(500).json({ success: false, message: 'Sunucu hatası oluştu.' });
    }
});

// Feedback endpoint
app.post('/api/feedback', (req, res) => {
    const { comment, advice } = req.body;
    const timestamp = new Date().toISOString();

    try {
        if (comment && comment.trim() !== '') {
            const yorumFile = path.join(__dirname, 'yorum.json');
            let yorumlar = [];
            if (fs.existsSync(yorumFile)) {
                yorumlar = JSON.parse(fs.readFileSync(yorumFile, 'utf8'));
            }
            yorumlar.push({ tarih: timestamp, yorum: comment });
            fs.writeFileSync(yorumFile, JSON.stringify(yorumlar, null, 2));
        }

        if (advice && advice.trim() !== '') {
            const tavsiyeFile = path.join(__dirname, 'tavsiye.json');
            let tavsiyeler = [];
            if (fs.existsSync(tavsiyeFile)) {
                tavsiyeler = JSON.parse(fs.readFileSync(tavsiyeFile, 'utf8'));
            }
            tavsiyeler.push({ tarih: timestamp, tavsiye: advice });
            fs.writeFileSync(tavsiyeFile, JSON.stringify(tavsiyeler, null, 2));
        }

        res.status(200).json({ success: true, message: 'Geri bildiriminiz kaydedildi.' });
    } catch (error) {
        console.error('Feedback save error:', error);
        res.status(500).json({ success: false, message: 'Kaydedilirken hata oluştu.' });
    }
});

// Serve index.html for all other routes EXCEPT if they exist in public folder
app.use((req, res, next) => {
    if (req.path.startsWith('/api/') || req.path.startsWith('/socket.io/')) {
        return next();
    }
    // Check if the requested file exists in public directory, if not serve index.html (SPA fallback)
    const ext = path.extname(req.path);
    if (!ext) {
        res.sendFile(path.join(__dirname, 'public', 'index.html'));
    } else {
        next();
    }
});

server.listen(PORT, () => {
    console.log(`Server is running on http://localhost:${PORT}`);
});
