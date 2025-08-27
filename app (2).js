(async function () {
  'use strict';

  // === STATE ===
  const state = {
    currentRoute: null,
    isLoading: false,
    expandedCard: null,
    preloadedImages: new Set(), // Para evitar precarregar a mesma imagem várias vezes
    isTouchDevice: 'ontouchstart' in window || navigator.maxTouchPoints > 0
  };

  // === DOM ELEMENTS ===
  const htmlEl = document.documentElement;
  const themeToggleButton = document.getElementById('theme-toggle-button');
  const collectionsDropbtn = document.getElementById('collections-dropbtn');
  const collectionsDropdown = document.getElementById('collectionsDropdown');
  const dropdownContainers = document.querySelectorAll('[data-dropdown]');
  const mainContent = document.getElementById('main-content');
  const mainHeader = document.getElementById('main-header');

  const FADE_DURATION = 350;

  // === ROUTES ===
  const routes = {
    '/': { title: 'FOLKKSTAR' },
    '/arquivo': { title: 'Arquivo - 2019-2025 - FOLKKSTAR', url: 'arquivo.html' },
    '/colecao-1': { title: 'Coleção 1 - 2020 - FOLKKSTAR', url: 'colecao-1.html' },
    '/ghost-hardware': { title: 'Ghost Hardware - 2021 - FOLKKSTAR', url: 'ghost-hardware.html' },
    '/death-deluxe': { title: 'Death Deluxe - Em Breve - FOLKKSTAR', url: 'death-deluxe.html' },
    '/sobre': { title: 'Sobre - FOLKKSTAR', url: 'sobre.html' },
    '/blog': { title: 'Blog - FOLKKSTAR', url: 'blog.html' } // <-- Nova rota para o blog
  };

  // === UTILITY FUNCTIONS ===
  function rAFUpdate(fn) { requestAnimationFrame(fn); }

  function batchVisibility({ headerOpacity, contentOpacity, headerPointerEvents, contentPointerEvents }) {
    rAFUpdate(() => {
      if (mainHeader) {
        if (typeof headerOpacity !== 'undefined') mainHeader.style.opacity = headerOpacity;
        if (typeof headerPointerEvents !== 'undefined') mainHeader.style.pointerEvents = headerPointerEvents;
      }
      if (mainContent) {
        if (typeof contentOpacity !== 'undefined') mainContent.style.opacity = contentOpacity;
        if (typeof contentPointerEvents !== 'undefined') mainContent.style.pointerEvents = contentPointerEvents;
      }
    });
  }

  // === SISTEMA DE OVERLAY MELHORADO ===
  function setupImprovedPressEffect() {
    const PRESS_DURATION = 400; // Duração fixa mais longa
    const interactiveElements = Array.from(document.querySelectorAll('a, button, .gallery-card')).filter(el => !el.closest('.dropdown-content'));
    
    // Função para aplicar o efeito de "piscar"
    function applyPressFlash(element) {
      // Remove qualquer efeito anterior
      element.classList.remove('press-effect');
      
      // Força um reflow para garantir que a classe foi removida
      element.offsetHeight;
      
      // Adiciona o efeito
      element.classList.add('press-effect');
      
      // Remove após a duração FIXA especificada - não interrompível por touchend/mouseup
      setTimeout(() => {
        element.classList.remove('press-effect');
      }, PRESS_DURATION);
    }

    // Configurar elementos interativos normais
    interactiveElements.forEach(element => {
      if (element?.dataset?.pressBound === '1') return;
      // Para dispositivos touch - APENAS touchstart, sem touchend
      element.addEventListener('touchstart', function(e) {
        // Evita o efeito no botão dropdown se ele já estiver aberto
        if (this === collectionsDropbtn && this.getAttribute('aria-expanded') === 'true') {
          return;
        }
        applyPressFlash(this);
      }, { passive: true });
      
      // Para desktop - APENAS mousedown, sem mouseup
      element.addEventListener('mousedown', function(e) {
        // Evita o efeito no botão dropdown se ele já estiver aberto
        if (this === collectionsDropbtn && this.getAttribute('aria-expanded') === 'true') {
          return;
        }
        applyPressFlash(this);
      });
      
      // Remove efeito apenas se o toque/clique for cancelado (não completado)
      element.addEventListener('touchcancel', function() {
        this.classList.remove('press-effect');
      });
      
      element.addEventListener('mouseleave', function() {
        this.classList.remove('press-effect');
      });
      element.dataset.pressBound = '1';
    });

    // Controle específico para o dropdown - LÓGICA CORRIGIDA
    if (collectionsDropbtn && !collectionsDropbtn.dataset.dropdownBound) {
      // Observer para detectar mudanças no aria-expanded
      const observer = new MutationObserver(function(mutations) {
        mutations.forEach(function(mutation) {
          if (mutation.type === 'attributes' && mutation.attributeName === 'aria-expanded') {
            const isOpen = collectionsDropbtn.getAttribute('aria-expanded') === 'true';
            
            // CORRIGIDO: Lógica agora está correta
            if (isOpen) {
              // Dropdown ABERTO = overlay ATIVO
              collectionsDropbtn.classList.add('dropdown-open');
            } else {
              // Dropdown FECHADO = overlay INATIVO
              collectionsDropbtn.classList.remove('dropdown-open');
            }
          }
        });
      });
      
      observer.observe(collectionsDropbtn, {
        attributes: true,
        attributeFilter: ['aria-expanded']
      });

      // Também monitora cliques diretos no botão
      collectionsDropbtn.addEventListener('click', function(e) {
        // Aguarda um tick para que o aria-expanded seja atualizado
        setTimeout(() => {
          const isOpen = this.getAttribute('aria-expanded') === 'true';
          
          if (isOpen) {
            // Abrindo dropdown = ativa overlay
            this.classList.add('dropdown-open');
          } else {
            // Fechando dropdown = remove overlay e aplica flash
            this.classList.remove('dropdown-open');
            applyPressFlash(this);
          }
        }, 0);
      });
      collectionsDropbtn.dataset.dropdownBound = '1';
    }

    // Remove foco em dispositivos touch
    if (state.isTouchDevice && !document.body.dataset.touchEnhanced) {
      document.body.classList.add('touch-device');
      
      document.addEventListener('touchstart', function(e) {
        const activeElement = document.activeElement;
        if (activeElement && activeElement !== document.body && !e.target.closest('.dropdown-content')) {
          activeElement.blur();
        }
      }, { passive: true });
      document.body.dataset.touchEnhanced = '1';
    }
  }

  // === THEME FUNCTIONS ===
  function applyTheme(theme) {
    htmlEl.setAttribute('data-theme', theme);
    try { localStorage.setItem('theme', theme); } catch(e) {}
  }

  function autoThemeByTime() {
    const now = new Date();
    const utc = now.getTime() + now.getTimezoneOffset() * 60000;
    const brasiliaOffset = -3;
    const brasiliaHour = new Date(utc + 3600000 * brasiliaOffset).getHours();
    if (brasiliaHour >= 18 || brasiliaHour < 7) {
      applyTheme('dark');
    } else {
      applyTheme('light');
    }
  }

  // === DROPDOWN FUNCTIONS ===
  function hideDropdown(targetDropdown = null) {
    if (targetDropdown) {
      targetDropdown.classList.remove('show');
      if (collectionsDropbtn) {
        collectionsDropbtn.setAttribute('aria-expanded', 'false');
        collectionsDropbtn.classList.remove('dropdown-open');
      }
      return;
    }
    dropdownContainers.forEach(container => {
      const content = container.querySelector('.dropdown-content');
      if (content && content.classList.contains('show')) content.classList.remove('show');
    });
    if (collectionsDropbtn) {
      collectionsDropbtn.setAttribute('aria-expanded', 'false');
      collectionsDropbtn.classList.remove('dropdown-open');
    }
  }

  async function preloadCollectionImages(url) {
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`Failed to fetch ${url}`);
      const html = await response.text();
      const tempElement = document.createElement('div');
      tempElement.innerHTML = html;
      const galleryGrid = tempElement.querySelector('.gallery-grid');
      if (galleryGrid) {
        const images = galleryGrid.querySelectorAll('img');
        images.forEach(img => {
          const imgSrc = img.getAttribute('src');
          if (imgSrc && !state.preloadedImages.has(imgSrc)) {
            const preloadImage = new Image();
            preloadImage.src = imgSrc;
            state.preloadedImages.add(imgSrc);
          }
        });
      }
    } catch (error) {
      console.error('Error preloading images from', url, error);
    }
  }

  function showDropdown(dropdownContentElement) {
    hideDropdown();
    dropdownContentElement.classList.add('show');
    collectionsDropbtn.setAttribute('aria-expanded', 'true');
    collectionsDropbtn.classList.add('dropdown-open');

    // Pré-carregar as imagens das coleções ao abrir o dropdown
    for (const path in routes) {
      if (routes.hasOwnProperty(path) && path !== '/' && routes?.[path]?.url) {
        preloadCollectionImages(routes?.[path]?.url);
      }
    }
  }

  // === GALLERY FUNCTIONS ===
  function addGalleryAccessibility(root = document) {
    if (!root) root = document;
    const cards = root.querySelectorAll('.gallery-card');
    cards.forEach(card => {
      if (!card.hasAttribute('tabindex')) card.setAttribute('tabindex', '0');
      if (!card.hasAttribute('role')) card.setAttribute('role', 'button');
      card.setAttribute('aria-pressed', 'false');
    });
  }

  function toggleImageExpansion(card) {
    if (!card) return;
    const galleryGrid = card.closest('.gallery-grid');
    const flash = card.querySelector('.gallery-flash-overlay');
    if (flash) { flash.classList.add('active'); setTimeout(() => flash.classList.remove('active'), 200); }

    if (state.expandedCard === card) {
      card.classList.remove('expanded');
      card.setAttribute('aria-pressed', 'false');
      state.expandedCard = null;
      if (galleryGrid) galleryGrid.classList.remove('has-expanded-item');
    } else {
      if (state.expandedCard) { state.expandedCard.classList.remove('expanded'); state.expandedCard.setAttribute('aria-pressed', 'false'); }
      card.classList.add('expanded');
      card.setAttribute('aria-pressed', 'true');
      state.expandedCard = card;
      if (galleryGrid) galleryGrid.classList.add('has-expanded-item');
      setTimeout(() => card.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 300);
    }
  }

  // === ROUTER ===
  async function loadContent(url) {
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`Failed to fetch ${url}`);
      return await response.text();
    } catch (error) {
      console.error('Failed to load content:', error);
      return `<div style="text-align: center; padding: 50px; color: var(--text-color);">Erro ao carregar o conteúdo.</div>`;
    }
  }

  function updateURL(path) {
    if (history.pushState) {
      history.pushState({ path }, '', path);
    }
  }

  async function navigate(path) {
    if (state.isLoading || path === state.currentRoute) return;

    state.isLoading = true;
    hideDropdown();

    batchVisibility({
      contentOpacity: '0',
      contentPointerEvents: 'none'
    });

    setTimeout(async () => {
      const route = routes?.[path];
      if (!route) {
        console.error('Route not found:', path);
        state.isLoading = false;
        return;
      }

      let newContent = '';
      if (route.url) {
        newContent = await loadContent(route.url);
      }

      if (mainContent) mainContent.innerHTML = newContent;

      state.currentRoute = path;
      state.expandedCard = null;
      document.title = route.title || 'FOLKKSTAR';
      document.body.classList.toggle('collection-active', path !== '/');
      addGalleryAccessibility(mainContent);
      updateURL(path);

      // Reconfigurar comportamento de toque para novos elementos
      setupImprovedPressEffect();

      setTimeout(() => {
        batchVisibility({
          contentOpacity: '1',
          contentPointerEvents: 'auto'
        });
        state.isLoading = false;
      }, 50);

    }, FADE_DURATION);
  }

  // === EVENT LISTENERS ===
  if (themeToggleButton) {
    themeToggleButton.addEventListener('click', () => {
      const cur = htmlEl.getAttribute('data-theme');
      applyTheme(cur === 'dark' ? 'light' : 'dark');
    });
  }

  if (collectionsDropbtn && collectionsDropdown) {
    collectionsDropbtn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const visible = collectionsDropdown.classList.contains('show');
      visible ? hideDropdown(collectionsDropdown) : showDropdown(collectionsDropdown);
    });
  }

  window.addEventListener('click', (ev) => {
    const link = ev.target.closest('.spa-link');
    if (link && !ev.ctrlKey && !ev.metaKey) {
      ev.preventDefault();
      const path = link.getAttribute('href') || ('/' + link.getAttribute('data-path'));
      if (path && path.startsWith('/')) {
        navigate(path);
      }
      return;
    }

    const card = ev.target.closest('.gallery-card');
    if (card && !ev.target.closest('a')) {
      toggleImageExpansion(card);
      return;
    }

    if (!ev.target.closest('.dropdown') && ev.target !== themeToggleButton) {
      hideDropdown();
    }
  });

  window.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape') hideDropdown();

    if (ev.key === 'Enter' || ev.key === ' ') {
      const card = ev.target.closest('.gallery-card');
      if (card) {
        ev.preventDefault();
        toggleImageExpansion(card);
      }
    }
  });

  window.addEventListener('popstate', (ev) => {
    const path = ev.state?.path || location.pathname;
    state.currentRoute = '';
    navigate(path);
  });

  // === INITIALIZATION ===
  function initialize() {
    autoThemeByTime();
    const savedTheme = (function(){
      try { return localStorage.getItem('theme') || 'light'; } catch(e) { return 'light'; }
    })();
    if (savedTheme) applyTheme(savedTheme);

    // Configurar comportamento de toque melhorado
    setupImprovedPressEffect();

    const initialPath = location.pathname === '/index.html' ? '/' : location.pathname;
    if (routes?.[initialPath]) {
      state.currentRoute = '';
      navigate(initialPath);
    }

    batchVisibility({
      headerOpacity: '1',
      contentOpacity: '1',
      headerPointerEvents: 'auto',
      contentPointerEvents: 'auto'
    });
  }

  initialize();
})();