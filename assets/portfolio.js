const root = document.documentElement;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const finePointer = matchMedia('(hover: hover) and (pointer: fine)');

function byId(id) { return document.getElementById(id); }

function getSaved(key, fallback) {
    try { return localStorage.getItem(key) || fallback; }
    catch { return fallback; }
}

function save(key, value) {
    try { localStorage.setItem(key, value); }
    catch { /* Storage may be blocked by the browser. */ }
}

/* 1. Dark and light mode */
const themeButton = byId('theme-toggle');
let theme = getSaved('sp-theme', 'dark');

function changeTheme() {
    const light = theme === 'light';
    const label = light ? 'Switch to dark mode' : 'Switch to light mode';
    root.dataset.theme = light ? 'light' : 'dark';
    themeButton.setAttribute('aria-pressed', String(light));
    themeButton.setAttribute('aria-label', label);
    themeButton.title = label;
    byId('theme-icon').textContent = light ? '☾' : '☀';
    byId('theme-label').textContent = light ? 'Dark' : 'Light';
    document.querySelector('meta[name="theme-color"]').content = light ? '#f8f7f4' : '#101622';
}

changeTheme();

themeButton.addEventListener('click', function () {
    root.classList.add('theme-changing');
    theme = theme === 'light' ? 'dark' : 'light';
    save('sp-theme', theme);
    changeTheme();
    setTimeout(() => root.classList.remove('theme-changing'), 50);
});

/* 2. Mobile menu and language panel */
const header = byId('site-header');
const nav = byId('main-nav');
const menuButton = document.querySelector('.menu-toggle');
const languageButton = byId('language-toggle');
const languagePanel = byId('language-panel');

function toggleMenu(open) {
    nav.classList.toggle('is-open', open);
    menuButton.setAttribute('aria-expanded', String(open));
    menuButton.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation');
    if (open) toggleLanguage(false);
}

function toggleLanguage(open) {
    languagePanel.hidden = !open;
    languageButton.setAttribute('aria-expanded', String(open));
    if (open) {
        toggleMenu(false);
        loadGoogleTranslate();
    }
}

menuButton.addEventListener('click', () => toggleMenu(!nav.classList.contains('is-open')));
languageButton.addEventListener('click', () => toggleLanguage(languagePanel.hidden));

document.addEventListener('pointerdown', function (event) {
    if (!event.target.closest('.language-control')) toggleLanguage(false);
    if (!header.contains(event.target)) toggleMenu(false);
});
document.addEventListener('keydown', function (event) {
    if (event.key !== 'Escape') return;
    if (!languagePanel.hidden) {
        toggleLanguage(false);
        languageButton.focus();
    } else if (nav.classList.contains('is-open')) {
        toggleMenu(false);
        menuButton.focus();
    }
});

/* 3. Google Translate */
const googleBox = byId('google_translate_element');
const googleStatus = byId('google-status');
const retryButton = byId('google-load');
const resetButton = byId('reset-translation');
let googleState = 'idle';
let googleScript, googleTimer, pickerTimer;

function googleStatusUpdate(state) {
    googleState = state;
    googleStatus.hidden = state === 'ready';
    googleStatus.textContent = state === 'failed'
        ? 'Google Translate could not load. Check your connection and try again.'
        : 'Loading Google Translate…';
    retryButton.hidden = state !== 'failed';
    resetButton.hidden = state !== 'ready';
}

function googleFailed() {
    clearTimeout(googleTimer);
    clearInterval(pickerTimer);
    if (googleScript) googleScript.remove();
    googleBox.innerHTML = '';
    save('sp-translator', 'idle');
    googleStatusUpdate('failed');
}

function updateLanguage(picker) {
    const translated = root.classList.contains('translated-ltr') ||
                       root.classList.contains('translated-rtl');
    const code = picker.value || (translated ? getSaved('sp-google-language', '') : '');
    root.lang = code || 'en';
    byId('language-label').textContent = code ? code.split('-')[0].toUpperCase().slice(0, 3) : 'EN';
}

// Called by Google's script when it loads.
window.portfolioGoogleTranslateInit = function () {
    if (googleState !== 'loading') return;
    try {
        new google.translate.TranslateElement({
            pageLanguage: 'en',
            layout: google.translate.TranslateElement.InlineLayout.VERTICAL,
            autoDisplay: false
        }, 'google_translate_element');
        // Wait for Google to create its language dropdown.
        pickerTimer = setInterval(function () {
            const picker = googleBox.querySelector('select');
            if (!picker) return;
            clearInterval(pickerTimer);
            clearTimeout(googleTimer);
            googleStatusUpdate('ready');
            save('sp-translator', 'google');
            picker.setAttribute('aria-label', 'Choose language using Google Translate');
            picker.addEventListener('change', function () {
                save('sp-google-language', picker.value);
                updateLanguage(picker);
                toggleLanguage(false);
                languageButton.focus();
            });
            // Also update the label when Google restores a previous translation.
            new MutationObserver(function () {
                updateLanguage(picker);
                updateScroll();
            }).observe(root, { attributes: true, attributeFilter: ['class'] });
            updateLanguage(picker);
            setTimeout(() => updateLanguage(picker), 1000);
        }, 150);
    } catch {
        googleFailed();
    }
};

function loadGoogleTranslate() {
    if (googleState === 'ready' || googleState === 'loading') return;
    googleStatusUpdate('loading');
    googleTimer = setTimeout(googleFailed, 12000);
    if (window.google && google.translate && google.translate.TranslateElement) {
        window.portfolioGoogleTranslateInit();
        return;
    }
    googleScript = document.createElement('script');
    googleScript.src = 'https://translate.google.com/translate_a/element.js?cb=portfolioGoogleTranslateInit';
    googleScript.async = true;
    googleScript.onerror = googleFailed;
    document.head.appendChild(googleScript);
}

retryButton.addEventListener('click', loadGoogleTranslate);

resetButton.addEventListener('click', function () {
    save('sp-google-language', '');
    save('sp-translator', 'idle');
    document.cookie = 'googtrans=; Max-Age=0; path=/';
    if (location.hostname) {
        document.cookie = 'googtrans=; Max-Age=0; path=/; domain=' + location.hostname;
    }
    location.reload();
});

// Google website translation is a fallback on public hosting.
const privateHost = /^(localhost|127\.|0\.|192\.168\.|10\.|172\.(1[6-9]|2[0-9]|3[01])\.|\[::1\])/;
if (/^https?:$/.test(location.protocol) && !privateHost.test(location.hostname)) {
    const pageUrl = location.href.split('#')[0];
    byId('google-web-link').href =
        'https://translate.google.com/translate?sl=en&tl=hi&u=' + encodeURIComponent(pageUrl);
    byId('google-web-link').hidden = false;
}

/* 4. Single-page scrolling, active menu and progress bar */
const sections = document.querySelectorAll('main > .chapter[id]');
const navLinks = document.querySelectorAll('.main-nav a[href^="#"], .chapter-rail a[href^="#"]');

function updateScroll() {
    const height = Math.max(1, root.scrollHeight - innerHeight);
    const progress = Math.max(0, Math.min(1, scrollY / height));
    const position = header.getBoundingClientRect().bottom + Math.min(180, innerHeight * 0.19);
    let current = sections[0].id;
    byId('scroll-progress-bar').style.transform = 'scaleX(' + progress + ')';
    header.classList.toggle('scrolled', scrollY > 20);
    byId('button').classList.toggle('show', scrollY > 380);
    for (const section of sections) {
        if (section.getBoundingClientRect().top <= position) current = section.id;
    }
    if (progress > 0.99) current = sections[sections.length - 1].id;
    root.dataset.chapter = current;
    for (const link of navLinks) {
        const active = link.hash === '#' + current;
        link.classList.toggle('is-current', active);
        if (active) link.setAttribute('aria-current', 'location');
        else link.removeAttribute('aria-current');
    }
}

window.addEventListener('scroll', updateScroll, { passive: true });
window.addEventListener('load', updateScroll);
window.addEventListener('resize', function () {
    if (innerWidth > 1050) toggleMenu(false);
    updateScroll();
});

navLinks.forEach(link => link.addEventListener('click', () => toggleMenu(false)));

updateScroll();

/* 5. Scroll animations and animated counters */
function countUp(element) {
    const target = Number(element.dataset.count);
    if (reducedMotion.matches || !Number.isFinite(target)) return;
    let step = 0;
    const timer = setInterval(function () {
        step++;
        element.textContent = Math.round(target * step / 40);
        if (step >= 40 || reducedMotion.matches) {
            element.textContent = target;
            clearInterval(timer);
        }
    }, 25);
}

const reveals = document.querySelectorAll('.reveal');
let revealObserver;

if ('IntersectionObserver' in window && !reducedMotion.matches) {
    revealObserver = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
            if (!entry.isIntersecting) return;
            entry.target.classList.add('in-view');
            entry.target.querySelectorAll('[data-count]').forEach(countUp);
            revealObserver.unobserve(entry.target);
        });
    }, { threshold: 0.05, rootMargin: '0px 0px -15px' });
    reveals.forEach(function (item) {
        item.style.setProperty('--reveal-delay', Number(item.dataset.delay || 0));
        revealObserver.observe(item);
    });
    root.classList.add('motion-ready');
    document.querySelector('.hero-copy').classList.add('hero-enter');
    document.querySelector('.hero-visual-col').classList.add('hero-enter');
} else {
    reveals.forEach(item => item.classList.add('in-view'));
}

document.addEventListener('focusin', function (event) {
    const item = event.target.closest('.reveal');
    if (item) item.classList.add('in-view');
});

/* 6. Project filters and show more / show less */
const cards = Array.from(document.querySelectorAll('.screenshot-col'));
const filters = document.querySelectorAll('.filter');
const groups = document.querySelectorAll('.directory-group');
const gallery = byId('screenshot-gallery');
const moreButton = byId('gallery-more');
const directory = byId('directory-shell');
const limit = 8;
let category = 'all';
let showAll = false;

function updateProjects() {
    gallery.dataset.filter = category;
    const matching = cards.filter(card => category === 'all' || card.dataset.category === category);
    const visible = category === 'all' && !showAll ? matching.slice(0, limit) : matching;
    cards.forEach(function (card) {
        card.hidden = !visible.includes(card);
        if (!card.hidden) {
            if (revealObserver) revealObserver.observe(card);
            else card.classList.add('in-view');
        }
    });
    groups.forEach(function (group) {
        group.hidden = category !== 'all' && group.dataset.category !== category;
        if (!group.hidden) group.classList.add('in-view');
    });
    filters.forEach(function (button) {
        const active = button.dataset.filter === category;
        button.classList.toggle('active', active);
        button.setAttribute('aria-pressed', String(active));
    });
    byId('gallery-empty').hidden = matching.length > 0;
    if (!matching.length) directory.open = true;
    moreButton.hidden = category !== 'all' || matching.length <= limit;
    moreButton.setAttribute('aria-expanded', String(showAll));
    moreButton.textContent = showAll ? 'Show fewer screenshots' : 'Show all screenshots';
    const message = 'Showing ' + visible.length + ' of ' + matching.length + ' live website screenshots';
    byId('gallery-count').textContent = message;
    byId('filter-status').textContent = message;
    updateScroll();
}

filters.forEach(button => button.addEventListener('click', () => {
    category = button.dataset.filter;
    showAll = false;
    updateProjects();
}));

moreButton.addEventListener('click', function () {
    showAll = !showAll;
    updateProjects();
    if (!showAll) {
        document.querySelector('.gallery-controls').scrollIntoView({
            behavior: reducedMotion.matches ? 'auto' : 'smooth',
            block: 'start'
        });
    }
});

directory.addEventListener('toggle', updateScroll);
updateProjects();

/* 7. Project screenshot popup */
const dialog = byId('preview-dialog');
const closeButton = byId('preview-close');
let lastPreview;

document.querySelectorAll('.project-preview').forEach(function (button) {
    button.addEventListener('click', function () {
        const image = button.querySelector('img');
        if (!dialog.showModal) {
            window.open(image.src, '_blank', 'noopener,noreferrer');
            return;
        }
        lastPreview = button;
        byId('preview-title').textContent = button.dataset.project;
        byId('preview-full').src = image.src;
        byId('preview-full').alt = image.alt;
        byId('preview-visit').href = button.closest('.project-card').querySelector('.text-link').href;
        dialog.showModal();
        closeButton.focus();
    });
});

closeButton.addEventListener('click', () => dialog.close());
dialog.addEventListener('click', function (event) {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right ||
        event.clientY < rect.top || event.clientY > rect.bottom) {
        dialog.close();
    }
});

dialog.addEventListener('close', function () {
    if (lastPreview) lastPreview.focus();
});

/* 8. Portrait hover and footer year */
const portrait = byId('hero-visual');
portrait.addEventListener('pointermove', function (event) {
    if (!finePointer.matches || reducedMotion.matches) return;
    const rect = portrait.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width - 0.5) * 4;
    const y = ((event.clientY - rect.top) / rect.height - 0.5) * -4;
    portrait.style.transform = 'perspective(800px) rotateX(' + y + 'deg) rotateY(' + x + 'deg)';
});

portrait.addEventListener('pointerleave', () => { portrait.style.transform = ''; });

byId('year').textContent = new Date().getFullYear();

// Restore the previous Google translation when revisiting the page.
if (getSaved('sp-translator', 'idle') === 'google') loadGoogleTranslate();