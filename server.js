const express = require('express');
const http    = require('http');
const { Server } = require('socket.io');
const cors    = require('cors');
const path    = require('path');
const fs      = require('fs');
const https   = require('https');
require('dotenv').config();

const GROQ_API_KEY = process.env.GROQ_API_KEY;
const BOT_API_KEY  = process.env.BOT_API_KEY || 'gizli_anahtar_123';

const app    = express();
const server = http.createServer(app);
const io     = new Server(server, { cors: { origin: '*' } });
const PORT   = process.env.PORT || 3000;

// ─── BANLI IP VE İSİM LİSTESİ (hafızada, Render restart olunca sıfırlanır) ───────────
let bannedIPs = [];
let bannedDevices = []; // İsim ile banlananlar için

// ─── GERÇEk IP'Yİ AL (Render proxy arkasında x-forwarded-for kullanılır) ─────
function getClientIp(headers, fallback) {
    const raw = headers['x-forwarded-for']
             || headers['x-real-ip']
             || fallback
             || '';
    // "gerçekIP, proxyIP1, proxyIP2" → sadece ilkini al
    return raw.split(',')[0].trim().replace('::ffff:', '') || 'bilinmiyor';
}

// ─── MIDDLEWARE ───────────────────────────────────────────────────────────────
app.use(cors());
app.use(express.json());

// !! IP BAN MIDDLEWARE -- statik dosyalardan ÖNCE olmalı !!
app.use((req, res, next) => {
    // Bot API'leri (ban/unban/status) IP ban kontrolünden muaf tutulmalı!
    if (req.path.startsWith('/api/bot/')) {
        return next();
    }

    const ip = getClientIp(req.headers, req.socket.remoteAddress);
    if (bannedIPs.includes(ip)) {
        return res.status(403).send(`
            <html><head><title>Erişim Engellendi</title>
            <style>body{background:#111;color:#f55;font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;}
            h1{font-size:2rem;}p{color:#aaa;}</style></head>
            <body><div><h1>🚫 Erişiminiz Engellendi</h1><p>Bu siteye erişim izniniz kaldırılmıştır.</p></div></body></html>
        `);
    }
    next();
});

// Statik dosyalar (ban kontrolü geçildikten sonra)
app.use(express.static(path.join(__dirname, 'public'), {
    setHeaders: (res, path) => {
        // HTML dosyalarının (index.html vb.) tarayıcıda önbelleğe alınmasını (cache) engelliyoruz
        // Böylece her güncellemede kullanıcılar en yeni sürümü görecek
        if (path.endsWith('.html')) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
            res.setHeader('Pragma', 'no-cache');
            res.setHeader('Expires', '0');
        }
    }
}));

// ─── SOCKET.IO ────────────────────────────────────────────────────────────────
io.on('connection', (socket) => {
    const ip = getClientIp(socket.handshake.headers, socket.handshake.address);
    const deviceId = socket.handshake.query.deviceId || 'Bilinmiyor';

    // Banlı ise hemen at (IP veya İsim)
    if (bannedIPs.includes(ip) || bannedDevices.includes(deviceId)) {
        console.log(`[BAN] Blocked: IP=${ip}, Name=${deviceId}`);
        socket.emit('banned');
        setTimeout(() => socket.disconnect(true), 500);
        return;
    }

    socket.clientIp = ip;  // IP'yi sakla
    socket.deviceId = deviceId; // Cihaz ID'sini sakla
    console.log(`[CONNECT] ${socket.id} | IP: ${ip} | Device: ${deviceId}`);

    socket.on('joinRoom', (room) => {
        socket.join(room);
        socket.to(room).emit('userJoined', socket.id);
        const size = io.sockets.adapter.rooms.get(room)?.size || 0;
        io.to(room).emit('roomUpdate', { size });
    });

    socket.on('gameAction', ({ room, action, data }) => {
        socket.to(room).emit('gameAction', { action, data, sender: socket.id });
    });

    socket.on('disconnect', () => {
        console.log(`[DISCONNECT] ${socket.id}`);
    });
});

// ─── TELEGRAM BOT API ─────────────────────────────────────────────────────────

// Sunucu durumu
app.get('/api/bot/status', (req, res) => {
    res.json({
        success: true,
        online: io.engine.clientsCount,
        status: 'OK',
        uptime: process.uptime()
    });
});

// Bağlı kullanıcı listesi (IP + SocketID)
app.get('/api/bot/users', (req, res) => {
    const users = [];
    io.sockets.sockets.forEach((s) => {
        users.push({
            socket_id: s.id,
            ip:    s.clientIp || 'bilinmiyor',
            device_id: s.deviceId || 'Bilinmiyor',
            rooms: Array.from(s.rooms).filter(r => r !== s.id)
        });
    });
    res.json({ success: true, count: users.length, users });
});

// Kullanıcı Banla (IP veya İsim)
app.post('/api/bot/ban', (req, res) => {
    const { api_key, target } = req.body;

    if (api_key !== BOT_API_KEY) {
        return res.status(401).json({ success: false, message: 'Unauthorized' });
    }
    if (!target) {
        return res.status(400).json({ success: false, message: 'target gerekli' });
    }

    let banType = "";
    // Eğer içinde nokta veya 2 nokta varsa (IP adresi formatına benziyorsa) IP ban at
    if (target.includes('.') || target.includes(':')) {
        if (!bannedIPs.includes(target)) bannedIPs.push(target);
        banType = "IP";
    } else {
        // Aksi halde isim (device ID) banı at
        if (!bannedDevices.includes(target)) bannedDevices.push(target);
        banType = "İsim";
    }

    // Şu an bağlı soketleri at
    let kicked = 0;
    io.sockets.sockets.forEach((s) => {
        if (s.clientIp === target || s.deviceId === target) {
            s.emit('banned');
            setTimeout(() => s.disconnect(true), 500);
            kicked++;
        }
    });

    console.log(`[BAN] ${target} (${banType}) banlandı. ${kicked} bağlantı koparıldı.`);
    res.json({ success: true, message: `[${banType}] ${target} banlandı. ${kicked} bağlantı koparıldı.` });
});

// Ban Kaldır
app.post('/api/bot/unban', (req, res) => {
    const { api_key, target } = req.body;
    if (api_key !== BOT_API_KEY) {
        return res.status(401).json({ success: false, message: 'Unauthorized' });
    }
    
    if (target.includes('.') || target.includes(':')) {
        bannedIPs = bannedIPs.filter(ip => ip !== target);
    } else {
        bannedDevices = bannedDevices.filter(d => d !== target);
    }
    
    res.json({ success: true, message: `${target} banı kaldırıldı.` });
});

// ─── GROQ CHAT API ────────────────────────────────────────────────────────────
app.post('/api/chat', async (req, res) => {
    const { history } = req.body;
    if (!history || !Array.isArray(history) || history.length === 0) {
        return res.status(400).json({ success: false, message: 'Geçersiz istek.' });
    }
    try {
        const messages = [
            { role: 'system', content: 'Sen Novia adında samimi, akıcı ve doğal konuşan bir yapay zeka sohbet arkadaşısın. Kullanıcı sana "sa", "selam", "nasılsın" gibi günlük ifadelerle gelirse sen de doğal ve dostça sohbet et. Asla "sorunuz çok kısa", "size nasıl yardım edebilirim" gibi robotik kalıplar kullanma. Soru sorulursa doğrudan ve net cevap ver, muhabbet edilirse muhabbete katıl. Türkçe konuş ve gereksiz yere cevapları uzatma.' },
            ...history
        ];
        const postData = JSON.stringify({ model: 'llama-3.1-8b-instant', messages, temperature: 0.7, max_tokens: 1024 });
        const options = {
            hostname: 'api.groq.com', port: 443, path: '/openai/v1/chat/completions', method: 'POST',
            headers: { 'Authorization': `Bearer ${GROQ_API_KEY}`, 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(postData) }
        };
        const groqReq = https.request(options, (groqRes) => {
            let body = '';
            groqRes.on('data', chunk => body += chunk);
            groqRes.on('end', () => {
                try {
                    const data = JSON.parse(body);
                    if (data.choices?.length > 0) {
                        res.json({ success: true, reply: data.choices[0].message.content });
                    } else {
                        res.status(500).json({ success: false, message: 'Yapay zeka yanıt veremedi.' });
                    }
                } catch (e) { res.status(500).json({ success: false, message: 'Yanıt işlenemedi.' }); }
            });
        });
        groqReq.on('error', () => res.status(500).json({ success: false, message: 'Yapay zeka ile iletişim kurulamadı.' }));
        groqReq.write(postData);
        groqReq.end();
    } catch (e) {
        res.status(500).json({ success: false, message: 'Sunucu hatası.' });
    }
});

// ─── FEEDBACK ─────────────────────────────────────────────────────────────────
app.post('/api/feedback', (req, res) => {
    const { comment, advice } = req.body;
    const timestamp = new Date().toISOString();
    try {
        if (comment?.trim()) {
            const f = path.join(__dirname, 'yorum.json');
            const arr = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : [];
            arr.push({ tarih: timestamp, yorum: comment });
            fs.writeFileSync(f, JSON.stringify(arr, null, 2));
        }
        if (advice?.trim()) {
            const f = path.join(__dirname, 'tavsiye.json');
            const arr = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : [];
            arr.push({ tarih: timestamp, tavsiye: advice });
            fs.writeFileSync(f, JSON.stringify(arr, null, 2));
        }
        res.json({ success: true, message: 'Geri bildiriminiz kaydedildi.' });
    } catch (e) {
        res.status(500).json({ success: false, message: 'Kaydedilirken hata oluştu.' });
    }
});

// ─── SPA FALLBACK ─────────────────────────────────────────────────────────────
app.use((req, res, next) => {
    if (req.path.startsWith('/api/') || req.path.startsWith('/socket.io/')) return next();
    if (!path.extname(req.path)) {
        res.sendFile(path.join(__dirname, 'public', 'index.html'));
    } else {
        next();
    }
});

// ─── START ────────────────────────────────────────────────────────────────────
server.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});
