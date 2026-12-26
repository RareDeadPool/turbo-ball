import { getCarMeta } from '../graphics/cars/CarRegistry.js';

const ICON_CLOSE = '<svg viewBox="0 0 24 24"><path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/></svg>';
const ICON_DBL_ARROW = '<svg viewBox="0 0 24 24"><path d="M6.41 6L5 7.41 9.58 12 5 16.59 6.41 18l6-6z"/><path d="M13 6l-1.41 1.41L16.17 12l-4.58 4.59L13 18l6-6z"/></svg>';

/**
 * Smoked-Glass Motorsport Multiplayer Hub faithful to turboball_multiplayer_hub.html:
 * - Consolidated header telemetry strip (ONLINE | N ONLINE | N MS | SRV)
 * - Callsign input + Active Chassis telemetry bar
 * - 2-column segmented switcher: RANDOM ONLINE | PARTY WITH FRIENDS
 * - Live queue matchmaking (+ START WITH BOTS shortcut)
 * - Private Party lobby with code broadcast strip, Blue/Orange rosters, host rules bar,
 *   and footer READY / chamfered START MATCH » action bar
 */
export class MultiplayerOverlay {
  constructor(rootEl, saveManager, mpClient, callbacks = {}) {
    this.root = rootEl;
    this.save = saveManager;
    this.mp = mpClient;
    this.cb = {
      onProfileChange: callbacks.onProfileChange ?? (() => {}),
      onClose: callbacks.onClose ?? (() => {}),
      onPlayOffline: callbacks.onPlayOffline ?? null,
    };

    this.activeTab = 'online'; // 'online' | 'party'
    this.selectedQueueMode = '2v2';
    this.queueState = { active: false, mode: '2v2', count: 0, needed: 2, startedAt: 0 };
    this.party = null;
    this._queueTimer = null;
    this._toastTimer = null;
    this._isOpen = false;

    this._buildDOM();
    this._wireClientEvents();
  }

  _buildDOM() {
    this.el = document.createElement('div');
    this.el.className = 'mp-backdrop';
    this.el.innerHTML = `
      <section class="mp-card smoked-glass carbon-micro chamfer-tr" aria-label="Multiplayer Hub">

        <!-- 1. MODAL BROADCAST HEADER -->
        <header class="mp-head">
          <div class="mp-head-left">
            <span class="mp-accent-bar" aria-hidden="true"></span>
            <h2>MULTIPLAYER <span>HUB</span></h2>
          </div>

          <div class="mp-head-right">
            <div class="mp-telemetry-strip">
              <span class="mp-live-status" id="mp-conn-pill">
                <i class="mp-dot"></i>
                <span id="mp-conn-text">OFFLINE</span>
              </span>
              <span class="mp-t-sep"></span>
              <span class="mp-t-item" id="mp-online-count">0 ONLINE</span>
              <span class="mp-t-sep"></span>
              <span class="mp-t-item is-cyan" id="mp-ping-text">-- MS</span>
              <span class="mp-t-sep"></span>
              <button type="button" class="mp-srv-btn" id="mp-btn-server" title="Configure Server URL">SRV</button>
            </div>
            <button type="button" class="mp-close-btn" id="mp-btn-close" aria-label="Close Multiplayer Hub" title="Close">${ICON_CLOSE}</button>
          </div>
        </header>

        <!-- 2. DRIVER CALLSIGN & ACTIVE CHASSIS BAR -->
        <div class="mp-profile-bar">
          <div class="mp-profile-left">
            <label class="mp-callsign-wrap">
              <span>CALLSIGN</span>
              <input type="text" id="mp-name-input" maxlength="14" placeholder="PLAYER" />
            </label>
            <span class="mp-p-sep"></span>
            <div class="mp-chassis-wrap">
              <span>ACTIVE CHASSIS</span>
              <strong id="mp-car-badge">TERMINATOR</strong>
            </div>
          </div>
          <span class="mp-nat-tag">NAT: OPEN // CROSSPLAY READY</span>
        </div>

        <div class="mp-server-row" id="mp-server-row" style="display:none">
          <input type="text" id="mp-server-input" placeholder="Paste backend URL (e.g. wss://your-app.onrender.com/ws)" />
          <button type="button" class="mp-mini-btn is-solid" id="mp-server-connect">CONNECT</button>
          <button type="button" class="mp-mini-btn" id="mp-btn-offline-bots" style="display:none">PLAY VS BOTS</button>
        </div>

        <!-- 3. 2-COLUMN SEGMENTED HUB SWITCHER -->
        <nav class="mp-tabs" role="tablist">
          <button type="button" role="tab" class="mp-tab is-active" data-mp-tab="online">RANDOM ONLINE</button>
          <button type="button" role="tab" class="mp-tab" data-mp-tab="party">PARTY WITH FRIENDS</button>
        </nav>

        <div class="mp-error" id="mp-error" role="alert"></div>

        <!-- 4. MAIN LOBBY BODY -->
        <div class="mp-body">

          <!-- PART 1: RANDOM ONLINE MATCHMAKING -->
          <section data-mp-pane="online">
            <div id="mp-queue-idle">
              <div class="mp-mode-grid">
                <button type="button" class="mp-mode-card" data-q-mode="1v1">
                  <div class="mp-mc-top">
                    <span class="mp-mc-tag">DUEL</span>
                    <span class="mp-mc-q" id="mp-q-count-1v1">0 IN QUEUE</span>
                  </div>
                  <h3>1V1 ONLINE</h3>
                  <p>First to 2 players launches immediately · 3:00 regulation · Overtime golden goal.</p>
                </button>

                <button type="button" class="mp-mode-card is-active" data-q-mode="2v2">
                  <div class="mp-mc-top">
                    <span class="mp-mc-tag is-hot">TEAM</span>
                    <span class="mp-mc-q" id="mp-q-count-2v2">0 IN QUEUE</span>
                  </div>
                  <h3>2V2 DOUBLES</h3>
                  <p>Balanced Blue vs Orange teams · Strict team colors · 3:00 regulation.</p>
                </button>
              </div>
              <div class="mp-cta-row">
                <button type="button" class="tb-play-cta chamfer-cta cta-sheen mp-find-btn" id="mp-btn-find">
                  <span>FIND MATCH</span>
                  ${ICON_DBL_ARROW}
                </button>
              </div>
            </div>

            <div id="mp-queue-searching" class="mp-searching" style="display:none">
              <div class="mp-radar-bar"><i></i></div>
              <div class="mp-search-title" id="mp-search-title">SEARCHING 2V2 ONLINE...</div>
              <div class="mp-search-meta" id="mp-search-meta">0:00 · 1 / 4 PLAYERS</div>
              <div class="mp-cta-row is-center">
                <button type="button" class="mp-ghost-btn" id="mp-btn-cancel-q">CANCEL</button>
                <button type="button" class="tb-play-cta chamfer-cta cta-sheen mp-find-btn" id="mp-btn-fill-q">
                  <span>START WITH BOTS</span>
                  ${ICON_DBL_ARROW}
                </button>
              </div>
            </div>
          </section>

          <!-- PART 2: PARTY WITH FRIENDS -->
          <section data-mp-pane="party" style="display:none">
            <!-- Entry: Create or Join -->
            <div id="mp-party-entry" class="mp-party-entry">
              <div class="mp-party-box">
                <div>
                  <h3>HOST A PARTY</h3>
                  <p>Create a private room with a shareable 6-letter code and direct invite link for friends.</p>
                </div>
                <button type="button" class="tb-play-cta chamfer-cta cta-sheen mp-create-btn" id="mp-btn-create-party">
                  <span>CREATE PARTY</span>
                  ${ICON_DBL_ARROW}
                </button>
              </div>

              <div class="mp-party-box">
                <div>
                  <h3>JOIN BY CODE</h3>
                  <p>Enter your friend's party code (or open their ?party=CODE invite link directly).</p>
                </div>
                <div class="mp-join-row">
                  <input type="text" id="mp-join-code" maxlength="9" placeholder="X4VRLK" />
                  <button type="button" class="mp-mini-btn is-solid mp-join-btn" id="mp-btn-join-party">JOIN</button>
                </div>
              </div>
            </div>

            <!-- Active Party Lobby -->
            <div id="mp-party-lobby" style="display:none">
              <!-- Party Code Broadcast Strip -->
              <div class="mp-code-strip">
                <div class="mp-code-meta">
                  <span>PARTY CODE</span>
                  <strong id="mp-party-code">------</strong>
                </div>
                <div class="mp-code-actions">
                  <button type="button" class="mp-mini-btn" id="mp-btn-copy-code">COPY CODE</button>
                  <button type="button" class="mp-mini-btn is-solid" id="mp-btn-copy-link">COPY INVITE LINK</button>
                  <button type="button" class="mp-mini-btn is-leave" id="mp-btn-leave-party">LEAVE</button>
                </div>
              </div>

              <!-- 2-Column Team Roster Grid -->
              <div class="mp-teams-grid">
                <section class="mp-team-col is-blue" aria-label="Blue Team Roster">
                  <header class="mp-team-head">
                    <div class="mp-team-title"><i class="mp-sq is-blue"></i><span>BLUE TEAM</span></div>
                    <button type="button" class="mp-switch-btn is-blue" id="mp-btn-join-blue">SWITCH</button>
                  </header>
                  <div id="mp-team-blue-list" class="mp-member-list"></div>
                </section>

                <section class="mp-team-col is-orange" aria-label="Orange Team Roster">
                  <header class="mp-team-head">
                    <div class="mp-team-title"><i class="mp-sq is-orange"></i><span>ORANGE TEAM</span></div>
                    <button type="button" class="mp-switch-btn is-orange" id="mp-btn-join-orange">SWITCH</button>
                  </header>
                  <div id="mp-team-orange-list" class="mp-member-list"></div>
                </section>
              </div>

              <!-- Match Rules & Bot Configuration Bar -->
              <div class="mp-rules-bar" id="mp-host-settings">
                <div class="mp-rule-grp">
                  <span>MODE</span>
                  <button type="button" class="mp-cfg-btn" data-p-mode="1v1">1V1</button>
                  <button type="button" class="mp-cfg-btn" data-p-mode="2v2">2V2</button>
                </div>
                <div class="mp-rule-grp">
                  <span>TIME</span>
                  <button type="button" class="mp-cfg-btn" data-p-dur="120">2:00</button>
                  <button type="button" class="mp-cfg-btn" data-p-dur="180">3:00</button>
                  <button type="button" class="mp-cfg-btn" data-p-dur="300">5:00</button>
                </div>
                <div class="mp-rule-grp">
                  <span>BOTS</span>
                  <button type="button" class="mp-fill-btn" id="mp-btn-fillbots">FILL: ON</button>
                  <div class="mp-diff-wrap" id="mp-diff-wrap">
                    <button type="button" class="mp-cfg-btn" data-p-diff="rookie">RK</button>
                    <button type="button" class="mp-cfg-btn" data-p-diff="pro">PRO</button>
                    <button type="button" class="mp-cfg-btn" data-p-diff="allstar">AS</button>
                  </div>
                </div>
              </div>
            </div>
          </section>
        </div>

        <!-- 5. FOOTER ACTION BAR (Visible when inside an active party) -->
        <footer class="mp-footer-bar" id="mp-party-footer" style="display:none">
          <button type="button" class="mp-ready-btn" id="mp-btn-ready">READY</button>
          <button type="button" class="tb-play-cta chamfer-cta cta-sheen mp-start-btn" id="mp-btn-start-party">
            <span>START MATCH</span>
            ${ICON_DBL_ARROW}
          </button>
        </footer>

        <div class="mp-toast" id="mp-toast"></div>
      </section>
    `;

    // Wire inputs & actions
    const nameInput = this.el.querySelector('#mp-name-input');
    nameInput.value = this.save.settings.playerName || 'ADITYA';
    nameInput.addEventListener('change', () => {
      const cleaned = nameInput.value.trim().toUpperCase().replace(/[^A-Z0-9 _-]/g, '').slice(0, 14) || 'PLAYER';
      nameInput.value = cleaned;
      this.save.updateSettings({ playerName: cleaned });
      this.cb.onProfileChange(this.getProfile());
      this.mp.setProfile(this.getProfile());
    });

    const srvInput = this.el.querySelector('#mp-server-input');
    srvInput.value = this.save.settings.mpServerUrl || '';
    this.el.querySelector('#mp-btn-server').addEventListener('click', () => {
      const row = this.el.querySelector('#mp-server-row');
      row.style.display = row.style.display === 'none' ? 'flex' : 'none';
    });
    this.el.querySelector('#mp-server-connect').addEventListener('click', () => {
      const url = srvInput.value.trim();
      this.save.updateSettings({ mpServerUrl: url });
      this._setError('');
      this._connectAndSyncProfile();
    });
    const botsBtn = this.el.querySelector('#mp-btn-offline-bots');
    if (botsBtn && this.cb.onPlayOffline) {
      botsBtn.style.display = 'inline-flex';
      botsBtn.addEventListener('click', () => {
        this.hideForMatch();
        this.cb.onPlayOffline(this.selectedQueueMode);
      });
    }

    this.el.querySelector('#mp-btn-close').addEventListener('click', () => this.close());
    this.el.addEventListener('click', (e) => {
      if (e.target === this.el) this.close();
    });

    for (const tab of this.el.querySelectorAll('[data-mp-tab]')) {
      tab.addEventListener('click', () => this.setTab(tab.dataset.mpTab));
    }

    // Online Matchmaking controls
    for (const card of this.el.querySelectorAll('[data-q-mode]')) {
      card.addEventListener('click', () => {
        this.selectedQueueMode = card.dataset.qMode;
        for (const c of this.el.querySelectorAll('[data-q-mode]')) {
          c.classList.toggle('is-active', c === card);
        }
      });
    }
    this.el.querySelector('#mp-btn-find').addEventListener('click', async () => {
      this._setError('');
      const ok = await this._connectAndSyncProfile();
      if (!ok) return;
      this.mp.joinQueue(this.selectedQueueMode);
    });
    this.el.querySelector('#mp-btn-cancel-q').addEventListener('click', () => this.mp.leaveQueue());
    this.el.querySelector('#mp-btn-fill-q').addEventListener('click', () => this.mp.fillQueueWithBots());

    // Party Entry controls
    this.el.querySelector('#mp-btn-create-party').addEventListener('click', async () => {
      this._setError('');
      const ok = await this._connectAndSyncProfile();
      if (!ok) return;
      this.mp.createParty({
        mode: this.selectedQueueMode,
        durationSeconds: this.save.settings.lastDuration || 180,
        difficulty: this.save.settings.lastDifficulty || 'pro',
        fillBots: true,
      });
    });

    const joinCodeEl = this.el.querySelector('#mp-join-code');
    const doJoin = async () => {
      const code = joinCodeEl.value.trim();
      if (!code) {
        this._setError('Enter a 6-character party code first.');
        return;
      }
      this._setError('');
      const ok = await this._connectAndSyncProfile();
      if (!ok) return;
      this.mp.joinParty(code);
    };
    this.el.querySelector('#mp-btn-join-party').addEventListener('click', doJoin);
    joinCodeEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') doJoin();
    });

    // Active Party Lobby controls
    this.el.querySelector('#mp-btn-copy-code').addEventListener('click', () => {
      if (!this.party?.code) return;
      navigator.clipboard?.writeText(this.party.code).catch(() => {});
      this._showToast(`COPIED CODE: ${this.party.code}`);
    });
    this.el.querySelector('#mp-btn-copy-link').addEventListener('click', () => {
      if (!this.party?.code) return;
      const link = `${window.location.origin}${window.location.pathname}?party=${this.party.code}`;
      navigator.clipboard?.writeText(link).catch(() => {});
      this._showToast('INVITE LINK COPIED');
    });
    this.el.querySelector('#mp-btn-leave-party').addEventListener('click', () => this.mp.leaveParty());
    this.el.querySelector('#mp-btn-join-blue').addEventListener('click', () => this.mp.setTeam('blue'));
    this.el.querySelector('#mp-btn-join-orange').addEventListener('click', () => this.mp.setTeam('orange'));

    for (const b of this.el.querySelectorAll('[data-p-mode]')) {
      b.addEventListener('click', () => this.mp.updateParty({ mode: b.dataset.pMode }));
    }
    for (const b of this.el.querySelectorAll('[data-p-dur]')) {
      b.addEventListener('click', () => this.mp.updateParty({ durationSeconds: Number(b.dataset.pDur) }));
    }
    for (const b of this.el.querySelectorAll('[data-p-diff]')) {
      b.addEventListener('click', () => this.mp.updateParty({ difficulty: b.dataset.pDiff }));
    }
    this.el.querySelector('#mp-btn-fillbots').addEventListener('click', () => {
      if (!this.party) return;
      this.mp.updateParty({ fillBots: !this.party.fillBots });
    });
    this.el.querySelector('#mp-btn-ready').addEventListener('click', () => {
      if (!this.party) return;
      const me = this.party.members.find((m) => m.id === this.mp.clientId);
      this.mp.setReady(!me?.ready);
    });
    this.el.querySelector('#mp-btn-start-party').addEventListener('click', () => this.mp.startPartyMatch());

    this.root.appendChild(this.el);
  }

  _wireClientEvents() {
    this.mp.on('status', (s) => {
      const pill = this.el.querySelector('#mp-conn-pill');
      const txt = this.el.querySelector('#mp-conn-text');
      const natTag = this.el.querySelector('.mp-nat-tag');
      pill.classList.toggle('is-online', Boolean(s.connected));
      pill.classList.toggle('is-connecting', Boolean(s.connecting));
      const isP2P = s.transport === 'p2p';
      txt.textContent = s.connected ? (isP2P ? 'ONLINE · P2P' : 'ONLINE') : s.connecting ? 'CONNECTING' : 'OFFLINE';
      if (natTag) {
        natTag.textContent = s.connected && isP2P
          ? 'WEBRTC P2P // ZERO-SERVER READY'
          : 'NAT: OPEN // CROSSPLAY READY';
      }
      if (s.connected) {
        this._setError('');
        const row = this.el.querySelector('#mp-server-row');
        if (row && isP2P && !this.save.settings.mpServerUrl) row.style.display = 'none';
      } else if (s.error) {
        this._setError(s.error);
        const row = this.el.querySelector('#mp-server-row');
        if (row) row.style.display = 'flex';
      }
    });
    this.mp.on('ping', (ms) => {
      const el = this.el.querySelector('#mp-ping-text');
      if (el) el.textContent = ms ? `${ms} MS` : '-- MS';
    });
    this.mp.on('stats', (stats) => {
      const countEl = this.el.querySelector('#mp-online-count');
      if (countEl) {
        countEl.textContent = stats.p2p
          ? (stats.online > 1 ? `${stats.online} IN ROOM` : 'P2P READY')
          : `${stats.online} ONLINE`;
      }
      this.el.querySelector('#mp-q-count-1v1').textContent = `${stats.queues?.['1v1'] ?? 0} IN QUEUE`;
      this.el.querySelector('#mp-q-count-2v2').textContent = `${stats.queues?.['2v2'] ?? 0} IN QUEUE`;
    });
    this.mp.on('queue', (q) => {
      this.queueState = q;
      this._renderQueue();
    });
    this.mp.on('party', (party) => {
      this.party = party;
      this.setTab('party');
      this._renderParty();
    });
    this.mp.on('partyClosed', (msg) => {
      this.party = null;
      this._renderParty();
      if (msg?.reason) this._setError(msg.reason);
    });
    this.mp.on('error', (message) => this._setError(message));
  }

  getProfile() {
    const carId = this.save.selectedCarId;
    const loadout = this.save.getCarLoadout(carId);
    const name = this.save.settings.playerName || 'ADITYA';
    return { name, carId, accentColor: loadout.accentColor || '#38bdf8' };
  }

  async _connectAndSyncProfile() {
    const ok = await this.mp.connect(this.save.settings.mpServerUrl || '');
    if (ok) this.mp.setProfile(this.getProfile());
    return ok;
  }

  async open(tab = 'online', autoJoinCode = null) {
    this._isOpen = true;
    this.el.classList.add('is-open');
    this.setTab(tab);
    this._setError('');
    this.refreshActiveCar();
    const ok = await this._connectAndSyncProfile();
    if (ok && autoJoinCode) {
      this.setTab('party');
      this.el.querySelector('#mp-join-code').value = autoJoinCode;
      this.mp.joinParty(autoJoinCode);
    }
  }

  close() {
    this._isOpen = false;
    this.el.classList.remove('is-open');
    this._stopQueueTimer();
    this.cb.onClose();
  }

  hideForMatch() {
    this._isOpen = false;
    this.el.classList.remove('is-open');
    this._stopQueueTimer();
  }

  setTab(tab) {
    this.activeTab = tab === 'party' ? 'party' : 'online';
    for (const b of this.el.querySelectorAll('[data-mp-tab]')) {
      b.classList.toggle('is-active', b.dataset.mpTab === this.activeTab);
    }
    for (const p of this.el.querySelectorAll('[data-mp-pane]')) {
      p.style.display = p.dataset.mpPane === this.activeTab ? 'block' : 'none';
    }
    const footer = this.el.querySelector('#mp-party-footer');
    if (footer) {
      footer.style.display = this.activeTab === 'party' && this.party ? 'flex' : 'none';
    }
  }

  refreshActiveCar() {
    const meta = getCarMeta(this.save.selectedCarId);
    const badge = this.el.querySelector('#mp-car-badge');
    if (badge) badge.textContent = meta.name;
  }

  _renderQueue() {
    const idle = this.el.querySelector('#mp-queue-idle');
    const srch = this.el.querySelector('#mp-queue-searching');
    if (!this.queueState?.active) {
      idle.style.display = 'block';
      srch.style.display = 'none';
      this._stopQueueTimer();
      return;
    }
    idle.style.display = 'none';
    srch.style.display = 'flex';
    const modeLabel = String(this.queueState.mode || '2v2').toUpperCase();
    this.el.querySelector('#mp-search-title').textContent = `SEARCHING ${modeLabel} ONLINE...`;
    const updateMeta = () => {
      const elapsed = Math.max(0, Math.floor((Date.now() - (this.queueState.startedAt || Date.now())) / 1000));
      const mm = Math.floor(elapsed / 60);
      const ss = String(elapsed % 60).padStart(2, '0');
      this.el.querySelector('#mp-search-meta').textContent =
        `${mm}:${ss} · ${this.queueState.count} / ${this.queueState.needed} PLAYERS`;
    };
    updateMeta();
    this._stopQueueTimer();
    this._queueTimer = setInterval(updateMeta, 1000);
  }

  _stopQueueTimer() {
    if (this._queueTimer) {
      clearInterval(this._queueTimer);
      this._queueTimer = null;
    }
  }

  _renderParty() {
    const entry = this.el.querySelector('#mp-party-entry');
    const lobby = this.el.querySelector('#mp-party-lobby');
    const footer = this.el.querySelector('#mp-party-footer');
    if (!this.party) {
      entry.style.display = 'grid';
      lobby.style.display = 'none';
      footer.style.display = 'none';
      return;
    }
    entry.style.display = 'none';
    lobby.style.display = 'block';
    footer.style.display = this.activeTab === 'party' ? 'flex' : 'none';

    const p = this.party;
    const isHost = p.hostId === this.mp.clientId;
    const me = p.members.find((m) => m.id === this.mp.clientId);
    this.el.querySelector('#mp-party-code').textContent = p.code;

    const maxPerTeam = p.mode === '2v2' ? 2 : 1;
    const renderTeam = (team, containerId) => {
      const listEl = this.el.querySelector(containerId);
      const members = p.members.filter((m) => m.team === team);
      const rows = [];
      for (const m of members) {
        const meta = getCarMeta(m.carId);
        const kickBtn = isHost && m.id !== this.mp.clientId
          ? `<button type="button" class="mp-kick" data-kick="${m.id}" title="Kick">✕</button>`
          : '';
        rows.push(`
          <div class="mp-member is-${team}${m.id === this.mp.clientId ? ' is-self' : ''}">
            <div class="mp-m-info">
              <div class="mp-m-name-row">
                <strong>${m.name}</strong>
                ${m.isHost ? '<em>HOST</em>' : ''}
              </div>
              <span>${meta.name} // ${meta.classLabel.toUpperCase()}</span>
            </div>
            <div class="mp-m-right">
              <span class="mp-ready-badge${m.ready ? ' is-ready' : ''}">${m.ready ? 'READY' : 'WAIT'}</span>
              ${kickBtn}
            </div>
          </div>
        `);
      }
      const emptyCount = Math.max(0, maxPerTeam - members.length);
      for (let i = 0; i < emptyCount; i++) {
        rows.push(`<div class="mp-member is-empty">${p.fillBots ? 'OPEN SLOT (BOT FILL)' : 'WAITING FOR FRIEND...'}</div>`);
      }
      listEl.innerHTML = rows.join('');
      for (const kb of listEl.querySelectorAll('[data-kick]')) {
        kb.addEventListener('click', () => this.mp.kickPlayer(kb.dataset.kick));
      }
    };

    renderTeam('blue', '#mp-team-blue-list');
    renderTeam('orange', '#mp-team-orange-list');

    // Sync host controls
    const hostWrap = this.el.querySelector('#mp-host-settings');
    hostWrap.classList.toggle('is-readonly', !isHost);
    for (const b of this.el.querySelectorAll('[data-p-mode]')) {
      b.classList.toggle('is-active', b.dataset.pMode === p.mode);
    }
    for (const b of this.el.querySelectorAll('[data-p-dur]')) {
      b.classList.toggle('is-active', Number(b.dataset.pDur) === p.durationSeconds);
    }
    for (const b of this.el.querySelectorAll('[data-p-diff]')) {
      b.classList.toggle('is-active', b.dataset.pDiff === p.difficulty);
    }
    const fillBtn = this.el.querySelector('#mp-btn-fillbots');
    fillBtn.classList.toggle('is-active', Boolean(p.fillBots));
    fillBtn.textContent = `FILL: ${p.fillBots ? 'ON' : 'OFF'}`;
    this.el.querySelector('#mp-diff-wrap').style.display = p.fillBots ? 'flex' : 'none';

    const readyBtn = this.el.querySelector('#mp-btn-ready');
    readyBtn.textContent = me?.ready ? 'READY ✓' : 'READY';
    readyBtn.classList.toggle('is-ready', Boolean(me?.ready));

    const startBtn = this.el.querySelector('#mp-btn-start-party');
    startBtn.style.display = isHost ? 'inline-flex' : 'none';
  }

  _setError(msg) {
    const el = this.el.querySelector('#mp-error');
    if (!el) return;
    el.textContent = msg || '';
    el.style.display = msg ? 'block' : 'none';
  }

  _showToast(msg) {
    const el = this.el.querySelector('#mp-toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('is-open');
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => el.classList.remove('is-open'), 2200);
  }

  dispose() {
    this._stopQueueTimer();
    clearTimeout(this._toastTimer);
    this.el?.remove();
  }
}
