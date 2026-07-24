document.addEventListener('DOMContentLoaded', () => {
    // --- Navbar Scroll Effect ---
    const navbar = document.getElementById('navbar');
    
    window.addEventListener('scroll', () => {
        if (window.scrollY > 50) {
            navbar.classList.add('scrolled');
        } else {
            navbar.classList.remove('scrolled');
        }
    });

    // --- Navigation and Page Switching ---
    const hamburger = document.querySelector('.hamburger');
    const mobileMenu = document.querySelector('.mobile-menu');
    const navLinks = document.querySelectorAll('.nav-link, .mobile-nav-link');
    const pageSections = document.querySelectorAll('.page-section');

    // Toggle Hamburger
    if (hamburger) {
        hamburger.addEventListener('click', () => {
            hamburger.classList.toggle('active');
            mobileMenu.classList.toggle('open');
        });
    }

    // Handle Navigation
    function navigateTo(targetId) {
        // Special case: if target is "features", we don't hide sections, just scroll.
        if (targetId === 'features') {
            const featuresSection = document.getElementById('features');
            if (featuresSection) {
                featuresSection.scrollIntoView({ behavior: 'smooth' });
            }
            return;
        }

        // Hide all sections
        pageSections.forEach(section => {
            section.classList.remove('active');
        });

        // Show target section
        const targetSection = document.getElementById(targetId);
        if (targetSection) {
            targetSection.classList.add('active');
            window.scrollTo({ top: 0, behavior: 'smooth' });
        }

        // Update active class on links
        navLinks.forEach(link => {
            link.classList.remove('active');
            if (link.getAttribute('href') === `#${targetId}`) {
                link.classList.add('active');
            }
        });

        // Close mobile menu if open
        if (mobileMenu && mobileMenu.classList.contains('open')) {
            hamburger.classList.remove('active');
            mobileMenu.classList.remove('open');
        }
        
        // Retrigger animations for the new section
        triggerAnimations();
    }

    // Attach click events to nav links and buttons
    const allLinks = document.querySelectorAll('a[href^="#"]');
    allLinks.forEach(link => {
        link.addEventListener('click', (e) => {
            e.preventDefault();
            const targetId = link.getAttribute('href').substring(1);
            if(targetId) {
                navigateTo(targetId);
            }
        });
    });

    // --- Scroll Animations (Intersection Observer) ---
    const animElements = document.querySelectorAll('.reveal');
    
    function triggerAnimations() {
        const observer = new IntersectionObserver((entries) => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    entry.target.classList.add('active');
                    observer.unobserve(entry.target);
                }
            });
        }, {
            threshold: 0.1,
            rootMargin: "0px 0px -50px 0px"
        });

        animElements.forEach(el => {
            // Remove active class to reset animation when switching tabs
            el.classList.remove('active');
            // Small timeout to allow browser to register the removal before re-observing
            setTimeout(() => {
                observer.observe(el);
            }, 10);
        });
    }

    // Initial trigger
    triggerAnimations();

    // --- Feedback Form Submission ---
    const feedbackForm = document.getElementById('feedback-form');
    const feedbackSuccess = document.getElementById('feedback-success');
    const btnFeedbackReset = document.getElementById('btn-feedback-reset');

    if (feedbackForm) {
        feedbackForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            
            const submitBtn = feedbackForm.querySelector('button[type="submit"]');
            const originalText = submitBtn.textContent;
            submitBtn.disabled = true;
            submitBtn.textContent = 'Gönderiliyor...';
            
            const formData = {
                comment: document.getElementById('comment').value,
                advice: document.getElementById('advice').value
            };

            try {
                const response = await fetch('/api/feedback', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify(formData)
                });

                const result = await response.json();

                if (result.success) {
                    // Hide form and show success animation
                    feedbackForm.style.display = 'none';
                    feedbackSuccess.classList.add('active');
                    feedbackForm.reset();
                } else {
                    alert(result.message || 'Bir hata oluştu.');
                }
            } catch (error) {
                console.error('Error:', error);
                alert('Sunucuya bağlanılamadı. Lütfen daha sonra tekrar deneyin.');
            } finally {
                submitBtn.disabled = false;
                submitBtn.textContent = originalText;
            }
        });
    }

    if (btnFeedbackReset) {
        btnFeedbackReset.addEventListener('click', () => {
            feedbackSuccess.classList.remove('active');
            feedbackForm.style.display = 'block';
        });
    }

    // --- Novia AI Chat Logic ---
    const noviaInput = document.getElementById('novia-input');
    const noviaSend = document.getElementById('novia-send');
    const noviaMessages = document.getElementById('novia-messages');
    let chatHistory = [];

    if (noviaInput && noviaSend && noviaMessages) {
        const sendMessage = async () => {
            const text = noviaInput.value.trim();
            if (!text) return;

            // Add user message to UI and history
            appendMessage('user', text);
            chatHistory.push({ role: 'user', content: text });
            noviaInput.value = '';

            // Add loading indicator
            const loadingId = 'loading-' + Date.now();
            const loadingHtml = `<div class="loading-dots"><span></span><span></span><span></span></div>`;
            appendMessage('bot', loadingHtml, loadingId, true);

            try {
                const response = await fetch('/api/chat', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ history: chatHistory })
                });

                const data = await response.json();
                
                // Remove loading
                const loadingMsg = document.getElementById(loadingId);
                if (loadingMsg) loadingMsg.remove();

                if (data.success && data.reply) {
                    // parse markdown
                    chatHistory.push({ role: 'assistant', content: data.reply });
                    const parsedReply = marked.parse(data.reply);
                    appendMessage('bot', parsedReply, null, true);
                } else {
                    chatHistory.pop(); // Remove user message from history if failed
                    appendMessage('bot', 'Üzgünüm, bir hata oluştu. Lütfen tekrar dene.', null, false);
                }
            } catch (error) {
                console.error('Chat error:', error);
                chatHistory.pop();
                const loadingMsg = document.getElementById(loadingId);
                if (loadingMsg) loadingMsg.remove();
                appendMessage('bot', 'Bağlantı hatası. Lütfen sunucunun çalıştığından emin ol.', null, false);
            }
        };

        const appendMessage = (sender, content, id = null, isHtml = false) => {
            const msgDiv = document.createElement('div');
            msgDiv.className = `message ${sender}`;
            if (id) msgDiv.id = id;
            
            const contentDiv = document.createElement('div');
            contentDiv.className = 'message-content';
            
            if (isHtml) {
                contentDiv.innerHTML = content;
            } else {
                contentDiv.textContent = content;
            }
            
            msgDiv.appendChild(contentDiv);
            noviaMessages.appendChild(msgDiv);
            
            // Scroll to bottom
            noviaMessages.scrollTop = noviaMessages.scrollHeight;
        };

        noviaSend.addEventListener('click', sendMessage);
        noviaInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                sendMessage();
            }
        });
    }

    // Initial trigger for scroll class in case page is refreshed midway
    if (window.scrollY > 50) {
        navbar.classList.add('scrolled');
    }
});
