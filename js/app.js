document.addEventListener('DOMContentLoaded', () => {

    //video
    (function () {
        const v = document.getElementById('scroll-video');
        if (!v) return;

        const setFallback = () => document.body.classList.add('no-autoplay');
        const clearFallback = () => document.body.classList.remove('no-autoplay');

        const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
        if (conn && conn.saveData) setFallback();

        function tryPlay() {
            v.muted = true;
            v.load();
            const p = v.play();
            if (p && typeof p.then === 'function') {
                p.then(() => {
                    v.pause();
                    if (v.readyState >= 2) clearFallback();
                }).catch(setFallback);
            }
        }
        tryPlay();

        setTimeout(() => {
            if (v.readyState < 2) setFallback();
        }, 2500);

        v.addEventListener('error', setFallback);
        v.addEventListener('stalled', () => { if (v.readyState < 2) setFallback(); });
        v.addEventListener('suspend', () => { if (v.readyState < 2) setFallback(); });

        v.addEventListener('loadeddata', clearFallback);

        const retry = () => {
            tryPlay();
            ['touchstart', 'scroll', 'click'].forEach(e =>
                window.removeEventListener(e, retry));
        };
        ['touchstart', 'scroll', 'click'].forEach(e =>
            window.addEventListener(e, retry, { passive: true, once: false }));
    })();

    //----------------------------//

    const sequence = document.querySelector('.video-sequence');
    if (!sequence) return;

    initVideoSequence(sequence);

    function initVideoSequence(sequence) {
        const video = sequence.querySelector('#scroll-video');
        const layers = Array.from(sequence.querySelectorAll('.layer'));
        if (!video || !layers.length) return;

        const locomotiveScroll = new LocomotiveScroll({
            lenisOptions: {
                prevent: node => node.id === 'modalSelector' || node.closest('.modal-panel') !== null
            }
        });

        const timings = [
            [0, 1], //intro
            [1, 2], //nest
            [2, 3], //raven
            [3, 5], //grip
            [5, 6], //rafti
            [6, 7]  //out
        ];

        const LAG = 0.25;
        const MIN_RATE = 0.25;
        const MAX_RATE = 4;
        const DEADZONE = 0.03;
        const NAV_SECONDS_PER_SCREEN = 0.9;

        let targetTime = timings[0][0];
        let lastActive = -1;
        let nativePlay = true;

        const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
        const easeInOutSine = t => -(Math.cos(Math.PI * t) - 1) / 2;

        video.pause();
        video.currentTime = targetTime;

        function setActiveLayer(n) {
            if (n === lastActive) return;
            lastActive = n;

            Array.from(sequence.classList).forEach(cls => {
                if (/^active-layer-\d+$/.test(cls)) sequence.classList.remove(cls);
            });
            sequence.classList.add('active-layer-' + n);
        }

        function readScroll() {
            const first = layers[0].getBoundingClientRect();
            const last = layers[layers.length - 1].getBoundingClientRect();

            let active = 0;
            let local = 0;

            if (first.top > 0) {
                active = 0;
                local = clamp(1 - first.top / window.innerHeight, 0, 1);
            } else if (last.bottom <= 0) {
                active = layers.length;
                local = 1;
            } else {
                for (let i = 0; i < layers.length; i++) {
                    const rect = layers[i].getBoundingClientRect();
                    if (rect.top <= 0 && rect.bottom > 0) {
                        active = i + 1;
                        local = -rect.top / rect.height;
                        break;
                    }
                }
            }

            const [start, end] = timings[active] || timings[timings.length - 1];

            return { active, time: start + local * (end - start) };
        }

        function update() {
            const { active, time } = readScroll();
            const maxTime = Math.max(0, (video.duration || timings[timings.length - 1][1]) - 0.05);

            targetTime = clamp(time, 0, maxTime);
            setActiveLayer(active);
        }

        function stopPlaying() {
            if (!video.paused) video.pause();
        }

        function startPlaying() {
            if (!video.paused) return;
            const p = video.play();
            if (p && typeof p.catch === 'function') {
                p.catch(() => { nativePlay = false; });
            }
        }

        function follow() {
            const cur = video.currentTime;
            const diff = targetTime - cur;

            if (Math.abs(diff) <= DEADZONE) {
                stopPlaying();
                return;
            }

            if (diff > 0 && nativePlay) {
                const rate = clamp(diff / LAG, MIN_RATE, MAX_RATE);
                if (Math.abs(video.playbackRate - rate) > 0.05) {
                    video.playbackRate = rate;
                }
                startPlaying();
            } else {
                stopPlaying();
                if (!video.seeking) {
                    video.currentTime = cur + diff * 0.4;
                }
            }
        }

        function raf() {
            update();
            follow();
            requestAnimationFrame(raf);
        }

        document.querySelectorAll('.video-navigation a[href^="#"]').forEach(link => {
            link.addEventListener('click', e => {
                const layer = document.querySelector(link.getAttribute('href'));
                if (!layer) return;

                e.preventDefault();

                const y = Math.max(0, layer.getBoundingClientRect().top + window.scrollY + 1);
                const screens = Math.abs(y - window.scrollY) / window.innerHeight;
                const duration = clamp(screens * NAV_SECONDS_PER_SCREEN, 0.8, 5);

                locomotiveScroll.scrollTo(y, {
                    duration,
                    easing: easeInOutSine,
                    lock: true
                });
            });
        });

        update();

        if (video.readyState >= 1) {
            requestAnimationFrame(raf);
        } else {
            video.addEventListener('loadedmetadata', () => requestAnimationFrame(raf), { once: true });
        }
    }

    //---------------------------------------//

    //empty links
    document.addEventListener('click', (event) => {
        const link = event.target.closest('a[href="#"]');
        if (link) event.preventDefault();
    });


    const navigationToggle = document.querySelector('.navigation-toggle');
    const body = document.querySelector('body');
    if (navigationToggle) {
        navigationToggle.addEventListener('click', (event) => {
            event.preventDefault();
            body.classList.toggle('navigation-open');
            // if (document.body.classList.contains('navigation-open')) {
            //     locomotiveScroll.stop();
            // } else {
            //     locomotiveScroll.start();
            // }
        });
    }

    const mainNavigationItems = document.querySelectorAll('.menu-main a');
    for (let index = 0; index < mainNavigationItems.length; index++) {
        const element = mainNavigationItems[index];
        element.addEventListener('click', () => {
            body.classList.remove('navigation-open');
            // locomotiveScroll.start();
        });
    }

    //fancybox
    Fancybox.bind('[data-fancybox]', {
        zoomEffect: false,
        video: {
            ratio: 16 / 9
        },
        Carousel: {
            Thumbs: false,
            Toolbar: {
                display: {
                    left: [],
                    middle: [],
                    right: ["close"],
                },
            }
        },
        on: {
            ready: () => {
                locomotiveScroll.destroy();
            },
            close: () => {
                locomotiveScroll = new LocomotiveScroll({});
            }
        }
    });


    //accordion
    document.querySelectorAll('.accordion').forEach((accordion) => {
        accordion.addEventListener('click', (event) => {
            const button = event.target.closest('.accordion-button');
            if (!button || !accordion.contains(button)) return;
            const item = button.closest('.accordion-item');
            const isActive = item.classList.contains('is-active');
            accordion.querySelectorAll('.accordion-item').forEach((el) => {
                el.classList.remove('is-active');
            });
            if (!isActive) {
                item.classList.add('is-active');
                if (connectivityImages) {
                    const index = [...accordion.querySelectorAll('.accordion-item')].indexOf(item);
                    connectivityImages.slideTo(index);
                }
            }
        });
    });


    //header
    const header = document.querySelector('.header-site');

    let lastScroll = window.pageYOffset;
    let ticking = false;

    const threshold = 10;

    function updateHeader() {
        const currentScroll = window.pageYOffset;

        if (currentScroll <= 0) {
            header.classList.remove('header-hidden');
        } else if (currentScroll > lastScroll + threshold) {
            header.classList.add('header-hidden');
        } else if (currentScroll < lastScroll - threshold) {
            header.classList.remove('header-hidden');
        }

        const elements = document.elementsFromPoint(
            window.innerWidth / 2,
            60
        );

        const section = elements.find(el =>
            !el.closest('.header-site') &&
            (el.closest('.section-light') || el.closest('.section-dark'))
        );

        const light = section?.closest('.section-light');

        header.classList.toggle('header-light', !!light);

        lastScroll = currentScroll;
        ticking = false;
    }

    window.addEventListener('scroll', () => {
        if (!ticking) {
            requestAnimationFrame(updateHeader);
            ticking = true;
        }
    }, { passive: true });

    window.addEventListener('resize', updateHeader);

    updateHeader();


    //------------------//

    //animation
    const observer = new IntersectionObserver((entries, observer) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.classList.add('is-visible');
                observer.unobserve(entry.target);
            }
        });
    }, {
        threshold: 0.2,
        rootMargin: "0px 0px -20% 0px"
    });

    document.querySelectorAll('.element-animated').forEach(el => {
        observer.observe(el);
    });

    //logos
    let logosSlider = new Swiper('.logos-slider', {
        slidesPerView: 'auto',
        spaceBetween: 16,
        loop: true,
        speed: 10000,
        allowTouchMove: false,
        autoplay: {
            delay: 0,
            disableOnInteraction: false,
        }
    });

    //latest-news
    let latestNewsSlider = new Swiper('.latest-news-slider', {
        slidesPerView: 1,
        spaceBetween: 24,
        breakpoints: {
            767: {
                slidesPerView: 2,
            },
            992: {
                slidesPerView: 3,
            }
        }
    });

    //mission
    const missionSlider = new Swiper('.mission-slider', {
        slidesPerView: 'auto',
        spaceBetween: 8,
        watchOverflow: true,
        slideToClickedSlide: false,
    });

    const slides = [...missionSlider.slides];

    function open(index) {
        slides.forEach(s => s.classList.remove('is-open'));
        slides[index].classList.add('is-open');
    }

    slides.forEach((slide, i) => {
        slide.addEventListener('click', () => open(i));
        slide.addEventListener('transitionend', e => {
            if (e.propertyName !== 'width' || !slide.classList.contains('is-open')) return;
            missionSlider.update();
            missionSlider.slideTo(i, 400);
        });
    });

    open(0);


    //share
    // const shareLink = document.querySelector('.share-link');
    // const shareLinkedIn = document.querySelector('.share-linkedin');
    // const shareX = document.querySelector('.share-x');
    // const shareFacebook = document.querySelector('.share-facebook');

    // const pageUrl = window.location.href;
    // const pageTitle = document.title;

    // // Copy link
    // shareLink?.addEventListener('click', async (event) => {
    //     event.preventDefault();

    //     try {
    //         await navigator.clipboard.writeText(pageUrl);
    //         shareLink.setAttribute('title', 'Link copied!');
    //     } catch (error) {
    //         const input = document.createElement('textarea');
    //         input.value = pageUrl;
    //         input.style.position = 'fixed';
    //         input.style.opacity = '0';

    //         document.body.appendChild(input);
    //         input.select();
    //         document.execCommand('copy');
    //         input.remove();

    //         shareLink.setAttribute('title', 'Link copied!');
    //     }
    // });

    // // Share on LinkedIn
    // shareLinkedIn?.addEventListener('click', (event) => {
    //     event.preventDefault();

    //     const url = new URL('https://www.linkedin.com/sharing/share-offsite/');
    //     url.searchParams.set('url', pageUrl);

    //     window.open(url.toString(), '_blank', 'noopener,noreferrer');
    // });

    // // Share on X
    // shareX?.addEventListener('click', (event) => {
    //     event.preventDefault();

    //     const url = new URL('https://x.com/intent/post');
    //     url.searchParams.set('url', pageUrl);
    //     url.searchParams.set('text', pageTitle);

    //     window.open(url.toString(), '_blank', 'noopener,noreferrer');
    // });

    // // Share on Facebook
    // shareFacebook?.addEventListener('click', (event) => {
    //     event.preventDefault();

    //     const url = new URL('https://www.facebook.com/sharer/sharer.php');
    //     url.searchParams.set('u', pageUrl);

    //     window.open(url.toString(), '_blank', 'noopener,noreferrer');
    // });


    const headerDropdown = new Swiper('.header-dropdown-slider', {
        spaceBetween: 10,
        effect: 'fade',
    });

    const headerPanel = document.querySelector('.header-panel');
    const headerMenu = document.querySelectorAll('.header-menu li a');
    const dropdownLists = document.querySelectorAll('.header-dropdown-list');

    document.querySelectorAll('.header-panel a[data-slide]').forEach(link => {
        link.addEventListener('mouseenter', () => {
            headerDropdown.slideTo(Number(link.dataset.slide));
        });
    });

    function setHeaderHover(index) {

        headerMenu.forEach((a, i) => a.classList.toggle('hover', i === index));

        const href = headerMenu[index]?.getAttribute('href');

        dropdownLists.forEach(list => {
            list.querySelectorAll('a').forEach(a => {
                a.classList.toggle('hover', a.getAttribute('href') === href);
            });
        });
    }

    headerMenu.forEach((link, index) => {
        link.addEventListener('mouseenter', () => setHeaderHover(index));
    });

    dropdownLists.forEach((list, index) => {
        list.addEventListener('mouseenter', () => setHeaderHover(index));
    });

    headerPanel?.addEventListener('mouseleave', () => {
        headerPanel.querySelectorAll('.hover').forEach(el => el.classList.remove('hover'));
    });

}); //DOMContentLoaded





