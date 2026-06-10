document.addEventListener('DOMContentLoaded', () => {
    // --- Navigation and Page Switching ---
    const hamburger = document.querySelector('.hamburger');
    const mobileMenu = document.querySelector('.mobile-menu');
    const navLinks = document.querySelectorAll('.nav-link, .mobile-nav-link');
    const pageSections = document.querySelectorAll('.page-section');

    // Toggle Hamburger
    hamburger.addEventListener('click', () => {
        hamburger.classList.toggle('active');
        mobileMenu.classList.toggle('open');
    });

    // Handle Navigation
    function navigateTo(targetId) {
        // Hide all sections
        pageSections.forEach(section => {
            section.classList.remove('active');
        });

        // Show target section
        const targetSection = document.getElementById(targetId);
        if (targetSection) {
            targetSection.classList.add('active');
            window.scrollTo(0, 0);
        }

        // Update active class on links
        navLinks.forEach(link => {
            link.classList.remove('active');
            if (link.getAttribute('href') === `#${targetId}`) {
                link.classList.add('active');
            }
        });

        // Close mobile menu if open
        if (mobileMenu.classList.contains('open')) {
            hamburger.classList.remove('active');
            mobileMenu.classList.remove('open');
        }
        
        // Retrigger animations for the new section
        triggerAnimations();
    }

    // Attach click events to nav links and the 'Geri Dön' button
    const allLinks = document.querySelectorAll('a[href^="#"]');
    allLinks.forEach(link => {
        link.addEventListener('click', (e) => {
            e.preventDefault();
            const targetId = link.getAttribute('href').substring(1);
            navigateTo(targetId);
        });
    });

    // --- Scroll Animations (Intersection Observer) ---
    const animElements = document.querySelectorAll('.fade-in, .slide-in');
    
    function triggerAnimations() {
        const observer = new IntersectionObserver((entries) => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    entry.target.classList.add('appear');
                    observer.unobserve(entry.target);
                }
            });
        }, {
            threshold: 0.1
        });

        animElements.forEach(el => {
            // Remove appear class to reset animation when switching tabs
            el.classList.remove('appear');
            observer.observe(el);
        });
    }

    // Initial trigger
    triggerAnimations();

    // --- Form Submission ---
    const contactForm = document.getElementById('contact-form');
    const formStatus = document.getElementById('form-status');

    if (contactForm) {
        contactForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            
            const submitBtn = contactForm.querySelector('button[type="submit"]');
            submitBtn.disabled = true;
            submitBtn.textContent = 'Gönderiliyor...';
            
            const formData = {
                name: document.getElementById('name').value,
                email: document.getElementById('email').value,
                message: document.getElementById('message').value
            };

            try {
                const response = await fetch('/api/contact', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify(formData)
                });

                const result = await response.json();

                formStatus.classList.remove('status-success', 'status-error');
                
                if (result.success) {
                    formStatus.textContent = result.message;
                    formStatus.classList.add('status-success');
                    contactForm.reset();
                } else {
                    formStatus.textContent = result.message || 'Bir hata oluştu.';
                    formStatus.classList.add('status-error');
                }
            } catch (error) {
                console.error('Error:', error);
                formStatus.classList.remove('status-success');
                formStatus.classList.add('status-error');
                formStatus.textContent = 'Sunucuya bağlanılamadı. Lütfen daha sonra tekrar deneyin.';
            } finally {
                submitBtn.disabled = false;
                submitBtn.textContent = 'Gönder';
            }
        });
    }
});
