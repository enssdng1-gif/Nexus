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

    // --- Support Form Submission ---
    const contactForm = document.getElementById('contact-form');
    const successMessage = document.getElementById('success-message');
    const btnFormReset = document.getElementById('btn-form-reset');

    if (contactForm) {
        contactForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            
            const submitBtn = contactForm.querySelector('button[type="submit"]');
            const originalText = submitBtn.textContent;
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

                if (result.success) {
                    // Hide form and show success animation
                    contactForm.style.display = 'none';
                    successMessage.classList.add('active');
                    contactForm.reset();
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

    if (btnFormReset) {
        btnFormReset.addEventListener('click', () => {
            successMessage.classList.remove('active');
            contactForm.style.display = 'block';
        });
    }

    // Initial trigger for scroll class in case page is refreshed midway
    if (window.scrollY > 50) {
        navbar.classList.add('scrolled');
    }
});
