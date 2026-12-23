/**
 * LauManuscriptViewer.js
 * Visor minimalista "Folio sobre el Escritorio" adaptado a la estética
 * cálida en cuero oscuro y pan de oro del libro de Lau.
 */

export class LauManuscriptViewer {
  constructor(letters = []) {
    this.letters = Array.isArray(letters) ? letters : (letters ? [letters] : []);
    this.activeLetterIndex = 0;
    this.scale = 1;
    this.tx = 0;
    this.ty = 0;
    this.minScale = 1;
    this.maxScale = 3.2;
    this.loupeActive = false;
    this.dragging = false;
    this.dragMoved = false;
    this.dragStart = { x: 0, y: 0, tx: 0, ty: 0 };
    this.pointers = new Map();
    this.pinchStartDist = 0;
    this.pinchStartScale = 1;
    this.lastTapTime = 0;

    if (this.letters.length > 0) {
      this.createDom();
    }
  }

  get letter() {
    return this.letters[this.activeLetterIndex] || null;
  }

  createDom() {
    this.overlay = document.createElement('div');
    this.overlay.className = 'folio-desk-overlay is-lau-theme';
    this.overlay.setAttribute('role', 'dialog');
    this.overlay.setAttribute('aria-modal', 'true');
    this.overlay.setAttribute('aria-label', 'Visor de carta ilustrada');
    this.overlay.innerHTML = `
      <button type="button" class="folio-close-orb" id="lau-folio-close" aria-label="Cerrar carta" title="Cerrar (Esc)">×</button>

      <div class="folio-stage-viewport" id="lau-folio-viewport">
        <div class="folio-canvas-wrap" id="lau-folio-canvas">
          <img class="folio-manuscript-img" id="lau-folio-img" src="" alt="Carta ilustrada" draggable="false" />
        </div>
        <div class="folio-optical-loupe" id="lau-folio-loupe" hidden></div>
      </div>

      <p class="folio-whisper-hint" id="lau-folio-hint">Doble clic o rueda para acercar · Arrastra para recorrer</p>

      <div class="folio-dock" role="toolbar" aria-label="Controles de lectura">
        <button type="button" class="folio-dock-btn is-icon" id="lau-zoom-out" aria-label="Alejar" title="Alejar">−</button>
        <button type="button" class="folio-dock-zoom-readout" id="lau-zoom-reset" title="Restablecer vista completa">100%</button>
        <button type="button" class="folio-dock-btn is-icon" id="lau-zoom-in" aria-label="Acercar" title="Acercar">+</button>
        <span class="folio-dock-sep" aria-hidden="true"></span>
        <button type="button" class="folio-dock-btn" id="lau-toggle-loupe" aria-pressed="false">
          <span class="folio-btn-glyph" aria-hidden="true">◎</span>
          <span>Lupa</span>
        </button>
        <span class="folio-dock-sep" aria-hidden="true"></span>
        <button type="button" class="folio-dock-btn is-close-pill" id="lau-dock-close">Cerrar</button>
      </div>
    `;

    document.body.appendChild(this.overlay);

    this.viewportEl = this.overlay.querySelector('#lau-folio-viewport');
    this.canvasEl = this.overlay.querySelector('#lau-folio-canvas');
    this.imgEl = this.overlay.querySelector('#lau-folio-img');
    this.loupeEl = this.overlay.querySelector('#lau-folio-loupe');
    this.hintEl = this.overlay.querySelector('#lau-folio-hint');
    this.zoomReadoutEl = this.overlay.querySelector('#lau-zoom-reset');
    this.loupeBtn = this.overlay.querySelector('#lau-toggle-loupe');

    this.bindEvents();
  }

  clampPan() {
    if (this.scale <= 1.01) {
      this.tx = 0;
      this.ty = 0;
      return;
    }
    const baseW = this.canvasEl.offsetWidth || 1;
    const baseH = this.canvasEl.offsetHeight || 1;
    const vpW = this.viewportEl.clientWidth || baseW;
    const vpH = this.viewportEl.clientHeight || baseH;
    const maxX = Math.max(0, (baseW * this.scale - vpW * 0.72) / 2);
    const maxY = Math.max(0, (baseH * this.scale - vpH * 0.72) / 2);
    this.tx = Math.max(-maxX, Math.min(maxX, this.tx));
    this.ty = Math.max(-maxY, Math.min(maxY, this.ty));
  }

  applyTransform(animate = true) {
    this.clampPan();
    this.canvasEl.classList.toggle('is-dragging', !animate);
    this.canvasEl.style.transform = `translate3d(${this.tx.toFixed(1)}px, ${this.ty.toFixed(1)}px, 0) scale(${this.scale.toFixed(3)})`;
    this.zoomReadoutEl.textContent = `${Math.round(this.scale * 100)}%`;
    this.overlay.classList.toggle('is-zoomed', this.scale > 1.03);
    this.viewportEl.classList.toggle('is-pannable', this.scale > 1.03 && !this.loupeActive);
    this.updateHint();
  }

  updateHint() {
    if (!this.hintEl) return;
    if (this.loupeActive) {
      this.hintEl.textContent = 'Desliza sobre la carta para examinar cada detalle';
      this.hintEl.classList.remove('is-hidden');
    } else if (this.scale > 1.05) {
      this.hintEl.classList.add('is-hidden');
    } else {
      this.hintEl.textContent = 'Doble clic o rueda para acercar · Arrastra para recorrer';
      this.hintEl.classList.remove('is-hidden');
    }
  }

  zoomAt(targetScale, clientX = null, clientY = null, animate = true) {
    const prevScale = this.scale;
    const nextScale = Math.max(this.minScale, Math.min(this.maxScale, targetScale));
    if (Math.abs(nextScale - prevScale) < 0.001) return;

    if (clientX !== null && clientY !== null && nextScale > 1.01) {
      const vpRect = this.viewportEl.getBoundingClientRect();
      const cx = clientX - (vpRect.left + vpRect.width / 2);
      const cy = clientY - (vpRect.top + vpRect.height / 2);
      const ratio = nextScale / prevScale;
      this.tx = cx - (cx - this.tx) * ratio;
      this.ty = cy - (cy - this.ty) * ratio;
    }

    this.scale = nextScale;
    if (this.scale <= 1.01) {
      this.scale = 1;
      this.tx = 0;
      this.ty = 0;
    }
    this.applyTransform(animate);
  }

  resetZoom() {
    this.scale = 1;
    this.tx = 0;
    this.ty = 0;
    this.applyTransform(true);
  }

  setLoupe(active) {
    this.loupeActive = Boolean(active);
    this.loupeBtn.classList.toggle('is-active', this.loupeActive);
    this.loupeBtn.setAttribute('aria-pressed', String(this.loupeActive));
    this.overlay.classList.toggle('is-loupe-mode', this.loupeActive);
    if (this.loupeActive) {
      this.resetZoom();
    } else {
      this.loupeEl.hidden = true;
    }
    this.updateHint();
  }

  moveLoupe(clientX, clientY) {
    if (!this.loupeActive || !this.letter) return;
    const rect = this.imgEl.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const relX = clientX - rect.left;
    const relY = clientY - rect.top;
    if (relX < 0 || relY < 0 || relX > rect.width || relY > rect.height) {
      this.loupeEl.hidden = true;
      return;
    }
    this.loupeEl.hidden = false;
    const vpRect = this.viewportEl.getBoundingClientRect();
    const loupeSize = Math.min(220, Math.max(150, window.innerWidth * 0.18));
    const zoom = 2.6;
    this.loupeEl.style.width = `${loupeSize}px`;
    this.loupeEl.style.height = `${loupeSize}px`;
    this.loupeEl.style.left = `${clientX - vpRect.left - loupeSize / 2}px`;
    this.loupeEl.style.top = `${clientY - vpRect.top - loupeSize / 2}px`;
    this.loupeEl.style.backgroundImage = `url("${this.letter.image}")`;
    this.loupeEl.style.backgroundSize = `${rect.width * zoom}px ${rect.height * zoom}px`;
    this.loupeEl.style.backgroundPosition = `${-(relX * zoom - loupeSize / 2)}px ${-(relY * zoom - loupeSize / 2)}px`;
  }

  bindEvents() {
    this.overlay.querySelector('#lau-folio-close').addEventListener('click', () => this.close());
    this.overlay.querySelector('#lau-dock-close').addEventListener('click', () => this.close());
    this.overlay.querySelector('#lau-zoom-in').addEventListener('click', () => {
      if (this.loupeActive) this.setLoupe(false);
      this.zoomAt(this.scale * 1.45);
    });
    this.overlay.querySelector('#lau-zoom-out').addEventListener('click', () => {
      this.zoomAt(this.scale / 1.45);
    });
    this.zoomReadoutEl.addEventListener('click', () => this.resetZoom());
    this.loupeBtn.addEventListener('click', () => this.setLoupe(!this.loupeActive));

    this.viewportEl.addEventListener('click', (e) => {
      if (this.dragMoved) {
        this.dragMoved = false;
        return;
      }
      if (e.target === this.viewportEl) {
        this.close();
      }
    });

    this.canvasEl.addEventListener('dblclick', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (this.loupeActive) this.setLoupe(false);
      if (this.scale > 1.2) this.resetZoom();
      else this.zoomAt(2.2, e.clientX, e.clientY, true);
    });

    this.viewportEl.addEventListener('wheel', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (this.loupeActive) this.setLoupe(false);
      const factor = e.deltaY < 0 ? 1.14 : 0.88;
      this.zoomAt(this.scale * factor, e.clientX, e.clientY, false);
    }, { passive: false });

    this.viewportEl.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button')) return;
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (this.pointers.size === 2) {
        const pts = [...this.pointers.values()];
        this.pinchStartDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        this.pinchStartScale = this.scale;
        this.dragging = false;
        if (this.loupeActive) this.setLoupe(false);
        return;
      }

      if (this.loupeActive) {
        this.moveLoupe(e.clientX, e.clientY);
        return;
      }

      if (e.pointerType === 'touch') {
        const now = Date.now();
        if (now - this.lastTapTime < 280) {
          this.lastTapTime = 0;
          if (this.scale > 1.2) this.resetZoom();
          else this.zoomAt(2.2, e.clientX, e.clientY, true);
          return;
        }
        this.lastTapTime = now;
      }

      if (this.scale > 1.02) {
        this.dragging = true;
        this.dragMoved = false;
        this.dragStart = { x: e.clientX, y: e.clientY, tx: this.tx, ty: this.ty };
        this.viewportEl.setPointerCapture?.(e.pointerId);
      }
    });

    this.viewportEl.addEventListener('pointermove', (e) => {
      if (this.pointers.has(e.pointerId)) {
        this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      }

      if (this.pointers.size === 2 && this.pinchStartDist > 0) {
        const pts = [...this.pointers.values()];
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        const midX = (pts[0].x + pts[1].x) / 2;
        const midY = (pts[0].y + pts[1].y) / 2;
        this.zoomAt(this.pinchStartScale * (dist / this.pinchStartDist), midX, midY, false);
        return;
      }

      if (this.loupeActive) {
        this.moveLoupe(e.clientX, e.clientY);
        return;
      }

      if (!this.dragging) return;
      const dx = e.clientX - this.dragStart.x;
      const dy = e.clientY - this.dragStart.y;
      if (Math.hypot(dx, dy) > 4) this.dragMoved = true;
      this.tx = this.dragStart.tx + dx;
      this.ty = this.dragStart.ty + dy;
      this.applyTransform(false);
    });

    const endPointer = (e) => {
      this.pointers.delete(e.pointerId);
      if (this.pointers.size < 2) this.pinchStartDist = 0;
      if (this.dragging) {
        this.dragging = false;
        this.applyTransform(true);
      }
    };
    this.viewportEl.addEventListener('pointerup', endPointer);
    this.viewportEl.addEventListener('pointercancel', endPointer);
    this.viewportEl.addEventListener('pointerleave', () => {
      if (this.loupeActive) this.loupeEl.hidden = true;
    });

    document.addEventListener('keydown', (e) => {
      if (!this.overlay.classList.contains('active')) return;
      if (e.key === 'Escape') {
        if (this.loupeActive) this.setLoupe(false);
        else if (this.scale > 1.05) this.resetZoom();
        else this.close();
      } else if (e.key === '+' || e.key === '=') {
        this.zoomAt(this.scale * 1.35);
      } else if (e.key === '-') {
        this.zoomAt(this.scale / 1.35);
      } else if (e.key === '0') {
        this.resetZoom();
      }
    });
  }

  open(letterIndex = 0, initialMode = 'clean') {
    this.activeLetterIndex = Math.max(0, Math.min(this.letters.length - 1, letterIndex || 0));
    const current = this.letter;
    if (!current || !this.overlay) return;
    this.canvasEl.classList.toggle('is-portrait', Boolean(current.isPortrait));
    this.canvasEl.style.aspectRatio = current.aspectRatio || '2526 / 1786';
    this.imgEl.onload = () => {
      if (this.imgEl.naturalWidth && this.imgEl.naturalHeight) {
        this.canvasEl.style.aspectRatio = `${this.imgEl.naturalWidth} / ${this.imgEl.naturalHeight}`;
      }
    };
    this.imgEl.src = current.image;
    this.imgEl.alt = current.caption || current.title || 'Carta ilustrada';
    this.overlay.classList.add('active');
    this.resetZoom();
    this.setLoupe(initialMode === 'loupe');
  }

  close() {
    if (!this.overlay) return;
    this.overlay.classList.remove('active');
    this.setLoupe(false);
    this.resetZoom();
  }
}
