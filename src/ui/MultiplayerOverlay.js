import { getCarMeta } from '../graphics/cars/CarRegistry.js';

/**
 * Stitch Frost League Multiplayer Hub Overlay:
 * Two clean tabs inside a single sharp skewed modal:
 * 1) ONLINE MATCH — Random players matchmaking queue (1v1 / 2v2 + live status + Fill With Bots shortcut)
 * 2) PARTY — Private room with friends (Create party, 6-char shareable code, ?party=CODE invite link,
 *    Blue/Orange team split, Ready check, Host settings & Kick)
 */
export class MultiplayerOverlay {
  constructor(rootEl, saveManager, mpClient, callbacks = {}) {
    this.root = rootEl;
    this.save = saveManager;
    this.mp = mpClient;
    this.cb = {
      onProfileChange: callbacks.onProfileChange ?? (() => {}),
      onClose: callbacks.onClose ?? (() => {}),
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
      <div class="mp-card">
        <!-- HEADER -->
        <header class="mp-head">
          <div class="mp-head-left">
            <div class="st-stripes" aria-hidden="true"><i></i><b></b></div>
            <h2>MULTIPLAYER <span>HUB</span></h2>
          </div>
          <div class="mp-head-right">
            <div class="mp-live-pill" id="mp-conn-pill">
              <span class="mp-dot"></span>
              <span id="mp-conn-text">OFFLINE</span>
            </div>
            <div class="mp-stat-mini" id="mp-online-count">0 ONLINE</div>
            <div class="mp-stat-mini" id="mp-ping-text">-- MS</div>
            <button type="button" class="st-icon-btn" id="mp-btn-server" title="Server URL">
              <span class="unskew" style="font-family:var(--font-mono);font-size:11px;font-weight:700">SRV</span>
            </button>
            <button type="button" class="st-icon-btn" id="mp-btn-close" title="Close">
              <span class="unskew" style="font-family:var(--font-mono);font-size:15px">✕</span>
            </button>
          </div>
        </header>

        <!-- PROFILE + OPTIONAL SERVER BAR -->
        <div class="mp-profile-bar">
          <label class="mp-input-wrap">
            <span>CALLSIGN</span>
            <input type="text" id="mp-name-input" maxlength="14" placeholder="YOUR NAME" />
          </label>
          <div class="mp-active-car" id="mp-car-badge">CHASSIS: TERMINATOR</div>
          <div class="mp-server-row" id="mp-server-row" style="display:none">
            <input type="text" id="mp-server-input" placeholder="Default: current host /ws (or wss://your-server/ws)" />
            <button type="button" class="st-chip is-active" id="mp-server-connect"><span class="unskew">CONNECT</span></button>
          </div>
        </div>

        <!-- TWO-PART TABS -->
        <nav class="mp-tabs">
          <button type="button" class="mp-tab is-active" data-mp-tab="online">
            <span class="unskew">RANDOM ONLINE</span>
          </button>
          <button type="button" class="mp-tab" data-mp-tab="party">
            <span class="unskew">PARTY WITH FRIENDS</span>
          </button>
        </nav>

        <div class="mp-error" id="mp-error" role="alert"></div>

        <!-- PART 1: RANDOM ONLINE MATCHMAKING -->
        <section class="mp-pane" data-mp-pane="online">
          <div id="mp-queue-idle">
            <div class="mp-mode-grid">
              <button type="button" class="mp-mode-card" data-q-mode="1v1">
                <div class="mp-mc-top">
                  <span class="mp-mc-tag">DUEL</span>
                  <span class="mp-mc-q" id="mp-q-count-1v1">0 IN QUEUE</span>
                </div>
                <h3>1V1 ONLINE</h3>
                <p>First to 2 players launches instantly · 3:00 regulation · Overtime golden goal</p>
              </button>

              <button type="button" class="mp-mode-card is-active" data-q-mode="2v2">
                <div class="mp-mc-top">
                  <span class="mp-mc-tag is-hot">POPULAR</span>
                  <span class="mp-mc-q" id="mp-q-count-2v2">0 IN QUEUE</span>
                </div>
                <h3>2V2 DOUBLES</h3>
                <p>Matched into Blue vs Orange teams · Strict team colors · 3:00 regulation</p>
              </button>
            </div>
            <div class="mp-cta-row">
              <button type="button" class="mp-cta-primary" id="mp-btn-find">
                <span class="unskew">FIND MATCH</span>
              </button>
            </div>
          </div>

          <div id="mp-queue-searching" class="mp-searching" style="display:none">
            <div class="mp-radar-bar"><i></i></div>
            <div class="mp-search-title" id="mp-search-title">SEARCHING 2V2 ONLINE...</div>
            <div class="mp-search-meta" id="mp-search-meta">0:00 · 1 / 4 PLAYERS</div>
            <div class="mp-cta-row">
              <button type="button" class="mp-cta-sec" id="mp-btn-cancel-q">
                <span class="unskew">CANCEL</span>
              </button>
              <button type="button" class="mp-cta-primary" id="mp-btn-fill-q">
                <span class="unskew">START WITH BOTS</span>
              </button>
            </div>
          </div>
        </section>

        <!-- PART 2: PARTY WITH FRIENDS -->
        <section class="mp-pane" data-mp-pane="party" style="display:none">
          <!-- No party yet: Create or Join -->
          <div id="mp-party-entry" class="mp-party-entry">
            <div class="mp-party-box">
              <h3>HOST A PARTY</h3>
              <p>Create a private room with a shareable 6-letter code &amp; invite link for friends.</p>
              <button type="button" class="mp-cta-primary" id="mp-btn-create-party">
                <span class="unskew">CREATE PARTY</span>
              </button>
            </div>
            <div class="mp-party-box">
              <h3>JOIN BY CODE</h3>
              <p>Enter your friend's party code (or open their invite link directly).</p>
              <div class="mp-join-row">
                <input type="text" id="mp-join-code" maxlength="9" placeholder="K7M4XP" />
                <button type="button" class="mp-cta-sec" id="mp-btn-join-party">
                  <span class="unskew">JOIN</span>
                </button>
              </div>
            </div>
          </div>

          <!-- Active party lobby -->
          <div id="mp-party-lobby" style="display:none">
            <div class="mp-code-bar">
              <div>
                <span class="mp-code-k">PARTY CODE</span>
                <strong class="mp-code-v" id="mp-party-code">------</strong>
              </div>
              <div class="mp-code-actions">
                <button type="button" class="st-chip" id="mp-btn-copy-code"><span class="unskew">COPY CODE</span></button>
                <button type="button" class="st-chip is-active" id="mp-btn-copy-link"><span class="unskew">COPY INVITE LINK</span></button>
                <button type="button" class="st-chip mp-chip-danger" id="mp-btn-leave-party"><span class="unskew">LEAVE</span></button>
              </div>
            </div>

            <div class="mp-teams-grid">
              <div class="mp-team-col is-blue">
                <div class="mp-team-head">
                  <span>BLUE TEAM</span>
                  <button type="button" class="st-chip" id="mp-btn-join-blue"><span class="unskew">SWITCH</span></button>
                </div>
                <div id="mp-team-blue-list" class="mp-member-list"></div>
              </div>

              <div class="mp-team-col is-orange">
                <div class="mp-team-head">
                  <span>ORANGE TEAM</span>
                  <button type="button" class="st-chip team-orange" id="mp-btn-join-orange"><span class="unskew">SWITCH</span></button>
                </div>
                <div id="mp-team-orange-list" class="mp-member-list"></div>
              </div>
            </div>

            <div class="mp-party-footer">
              <div class="mp-host-settings" id="mp-host-settings">
                <div class="st-cfg-group">
                  <span class="st-cfg-label">MODE</span>
                  <button type="button" class="st-chip" data-p-mode="1v1"><span class="unskew">1V1</span></button>
                  <button type="button" class="st-chip" data-p-mode="2v2"><span class="unskew">2V2</span></button>
                </div>
                <div class="st-cfg-group">
                  <span class="st-cfg-label">TIME</span>
                  <button type="button" class="st-chip" data-p-dur="120"><span class="unskew">2:00</span></button>
                  <button type="button" class="st-chip" data-p-dur="180"><span class="unskew">3:00</span></button>
                  <button type="button" class="st-chip" data-p-dur="300"><span class="unskew">5:00</span></button>
                </div>
                <div class="st-cfg-group">
                  <span class="st-cfg-label">BOTS</span>
                  <button type="button" class="st-chip" id="mp-btn-fillbots"><span class="unskew">FILL: ON</span></button>
                </div>
                <div class="st-cfg-group" id="mp-diff-wrap">
                  <button type="button" class="st-chip" data-p-diff="rookie"><span class="unskew">RK</span></button>
                  <button type="button" class="st-chip" data-p-diff="pro"><span class="unskew">PRO</span></button>
                  <button type="button" class="st-chip" data-p-diff="allstar"><span class="unskew">AS</span></button>
                </div>
              </div>

              <div class="mp-party-actions">
                <button type="button" class="mp-cta-sec" id="mp-btn-ready"><span class="unskew">READY</span></button>
                <button type="button" class="mp-cta-primary" id="mp-btn-start-party"><span class="unskew">START MATCH</span></button>
              </div>
            </div>
          </div>
        </section>

        <div class="mp-toast" id="mp-toast"></div>
      </div>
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
      this._connectAndSyncProfile();
    });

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
      this._showToast(`Copied code: ${this.party.code}`);
    });
    this.el.querySelector('#mp-btn-copy-link').addEventListener('click', () => {
      if (!this.party?.code) return;
      const link = `${window.location.origin}${window.location.pathname}?party=${this.party.code}`;
      navigator.clipboard?.writeText(link).catch(() => {});
      this._showToast('Invite link copied!');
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
      pill.classList.toggle('is-online', Boolean(s.connected));
      pill.classList.toggle('is-connecting', Boolean(s.connecting));
      txt.textContent = s.connected ? 'ONLINE' : s.connecting ? 'CONNECTING' : 'OFFLINE';
      if (s.error) this._setError(s.error);
    });
    this.mp.on('ping', (ms) => {
      const el = this.el.querySelector('#mp-ping-text');
      if (el) el.textContent = `${ms} MS`;
    });
    this.mp.on('stats', (stats) => {
      this.el.querySelector('#mp-online-count').textContent = `${stats.online} ONLINE`;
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
    return { name, carId, accentColor: loadout.accentColor || '#00e5ff' };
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
  }

  refreshActiveCar() {
    const meta = getCarMeta(this.save.selectedCarId);
    const badge = this.el.querySelector('#mp-car-badge');
    if (badge) badge.textContent = `CHASSIS: ${meta.name}`;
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
    if (!this.party) {
      entry.style.display = 'grid';
      lobby.style.display = 'none';
      return;
    }
    entry.style.display = 'none';
    lobby.style.display = 'block';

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
        const carName = getCarMeta(m.carId).name;
        const kickBtn = isHost && m.id !== this.mp.clientId
          ? `<button type="button" class="mp-kick" data-kick="${m.id}" title="Kick">✕</button>`
          : '';
        rows.push(`
          <div class="mp-member${m.id === this.mp.clientId ? ' is-self' : ''}">
            <div class="mp-m-info">
              <strong>${m.name}${m.isHost ? ' <em>HOST</em>' : ''}</strong>
              <span>${carName}</span>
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
    fillBtn.querySelector('.unskew').textContent = `FILL: ${p.fillBots ? 'ON' : 'OFF'}`;
    this.el.querySelector('#mp-diff-wrap').style.display = p.fillBots ? 'flex' : 'none';

    const readyBtn = this.el.querySelector('#mp-btn-ready');
    readyBtn.querySelector('.unskew').textContent = me?.ready ? 'UNREADY' : 'READY';
    readyBtn.classList.toggle('is-active', Boolean(me?.ready));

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
