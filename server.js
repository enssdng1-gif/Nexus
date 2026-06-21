const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const nodemailer = require('nodemailer');
const cors = require('cors');
const path = require('path');
require('dotenv').config();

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

// Socket.io Multiplayer Logic
io.on('connection', (socket) => {
    console.log('A user connected:', socket.id);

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

// Email transporter setup
const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS
    }
});

// Contact endpoint
app.post('/api/contact', async (req, res) => {
    const { name, email, message } = req.body;

    if (!name || !email || !message) {
        return res.status(400).json({ success: false, message: 'Lütfen tüm alanları doldurun.' });
    }

    try {
        const mailOptions = {
            from: email,
            to: process.env.EMAIL_USER,
            subject: `Nexus İletişim Formu - ${name}`,
            text: `Ad Soyad: ${name}\nE-posta: ${email}\nMesaj:\n${message}`,
            replyTo: email
        };

        await transporter.sendMail(mailOptions);
        res.status(200).json({ success: true, message: 'Mesajınız başarıyla gönderildi.' });
    } catch (error) {
        console.error('Email sending error:', error);
        res.status(500).json({ success: false, message: 'Mesaj gönderilirken bir hata oluştu.' });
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
