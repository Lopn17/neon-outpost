(() => {
  'use strict';

  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');

  const ui = {
    hud: document.getElementById('hud'),
    hpFill: document.getElementById('hp-fill'),
    hpText: document.getElementById('hp-text'),
    xpFill: document.getElementById('xp-fill'),
    levelText: document.getElementById('level-text'),
    dashFill: document.getElementById('dash-fill'),
    dashText: document.getElementById('dash-text'),
    waveText: document.getElementById('wave-text'),
    gameOverTitle: document.getElementById('game-over-title'),
    gameOverSub: document.getElementById('game-over-sub'),
    gameOverEyebrow: document.getElementById('game-over-eyebrow'),
    timerText: document.getElementById('timer-text'),
    killText: document.getElementById('kill-text'),
    scoreText: document.getElementById('score-text'),
    enemyText: document.getElementById('enemy-text'),
    highScoreText: document.getElementById('high-score-text'),
    sectorText: document.getElementById('sector-text'),
    characterText: document.getElementById('character-text'),
    characterHudText: document.getElementById('character-hud-text'),
    powerText: document.getElementById('power-text'),
    bossHud: document.getElementById('boss-hud'),
    bossFill: document.getElementById('boss-fill'),
    bossTitle: document.getElementById('boss-title'),
    bossPhase: document.getElementById('boss-phase'),
    skillHud: document.getElementById('skill-hud'),
    skillQ: document.getElementById('skill-q'),
    skillE: document.getElementById('skill-e'),
    skillF: document.getElementById('skill-f'),
    skillC: document.getElementById('skill-c'),
    startScreen: document.getElementById('start-screen'),
    upgradeScreen: document.getElementById('upgrade-screen'),
    upgradeOptions: document.getElementById('upgrade-options'),
    upgradeEyebrow: document.getElementById('upgrade-eyebrow'),
    upgradeTitle: document.getElementById('upgrade-title'),
    pauseScreen: document.getElementById('pause-screen'),
    gameOverScreen: document.getElementById('game-over-screen'),
    finalTime: document.getElementById('final-time'),
    finalWave: document.getElementById('final-wave'),
    finalScore: document.getElementById('final-score'),
    finalKills: document.getElementById('final-kills'),
    toast: document.getElementById('toast'),
    mobileControls: document.getElementById('mobile-controls'),
    joystickZone: document.getElementById('joystick-zone'),
    joystickKnob: document.getElementById('joystick-knob'),
    mobileFire: document.getElementById('mobile-fire'),
    mobileDash: document.getElementById('mobile-dash'),
    mobileSkillQ: document.getElementById('mobile-skill-q'),
    mobileSkillE: document.getElementById('mobile-skill-e'),
    mobileSkillF: document.getElementById('mobile-skill-f'),
    mobileSkillC: document.getElementById('mobile-skill-c'),
    skillR: document.getElementById('skill-r'),
    skillT: document.getElementById('skill-t'),
    skillV: document.getElementById('skill-v'),
    mobileSkillR: document.getElementById('mobile-skill-r'),
    mobileSkillT: document.getElementById('mobile-skill-t'),
    mobileSkillV: document.getElementById('mobile-skill-v'),
    manaRow: document.getElementById('mana-row'),
    resourceLabel: document.getElementById('resource-label'),
    manaFill: document.getElementById('mana-fill'),
    manaText: document.getElementById('mana-text'),
    modeRow: document.getElementById('mode-row'),
    modeText: document.getElementById('mode-text'),
    mobileMode: document.getElementById('mobile-mode'),
    aimModeButton: document.getElementById('aim-mode-button'),
    aimModeLabel: document.getElementById('aim-mode-label'),
    autoAttackButton: document.getElementById('auto-attack-button'),
    autoAttackLabel: document.getElementById('auto-attack-label'),
    autoUpgradeButton: document.getElementById('auto-upgrade-button'),
    autoUpgradeLabel: document.getElementById('auto-upgrade-label')
  };

  const TAU = Math.PI * 2;
  // Ukuran dunia bisa diubah saat runtime (Boss Rush memakai 50%). WORLD_BASE
  // menyimpan ukuran asli supaya mode lain selalu bisa dipulihkan — tanpa ini,
  // sekali main Boss Rush lalu kembali ke Normal, petanya tetap separuh.
  const WORLD_BASE = { width: 5200, height: 3600, padding: 48 };
  const WORLD = { width: 5200, height: 3600, padding: 48 };
  // Skala dunia yang SEDANG berlaku, relatif WORLD_BASE. Dipakai untuk ikut
  // menyusutkan segala sesuatu yang menyimpan koordinat absolut hasil tuning
  // 5200x3600 — landmark, kotak region, dan radius arena boss. Recon menemukan
  // tiga tempat seperti itu; kalau tidak ikut diskalakan, isinya melayang di luar
  // peta dan titik minimap digambar di luar kotaknya.
  let worldScale = 1;
  function applyWorldScale(scale) {
    worldScale = scale;
    WORLD.width = Math.round(WORLD_BASE.width * scale);
    WORLD.height = Math.round(WORLD_BASE.height * scale);
    WORLD.padding = WORLD_BASE.padding;
  }
  const isTouch = matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
  const keys = Object.create(null);
  const pointer = { x: 0, y: 0, down: false, active: false };
  const joystick = { active: false, id: null, x: 0, y: 0 };

  let vw = innerWidth;
  let vh = innerHeight;
  let dpr = Math.min(devicePixelRatio || 1, 2);
  let lastTime = performance.now();
  let state = 'menu';
  let difficulty = 'normal';
  let selectedCharacter = 'ship';
  let toastTimer = 0;
  let shake = 0;
  let flash = 0;
  let game;
  let audioCtx = null;

  // ==========================================================================
  // BOSS RUSH (1v100) — "There are no waves. Only bosses."
  //
  // Mode ini melanggar TIGA asumsi yang tertanam di seluruh file: bahwa selalu
  // ada kroco, bahwa wave itu wave, dan bahwa boss itu langka. Karena itu ia
  // ditulis sebagai lapisan tersendiri dengan penjadwal sendiri, bukan sebagai
  // tumpukan `if` di dalam alur wave biasa.
  //
  // DUA SUMBU, bukan satu tangga:
  //   RANK      seberapa kuat  (F..SSS, tiap 10 boss — mengatur power & modifier)
  //   ARCHETYPE siapa lawannya (Mini/Elite/Mutated/Hero/Fusion/Legend/True)
  // Permintaan aslinya memuat dua skema tier yang saling bertabrakan; keduanya
  // ternyata bicara soal hal berbeda, jadi dipakai berdampingan, bukan salah satu.
  const BOSS_RUSH_TOTAL = 100;
  // Peta 50% dari normal. Duel 1v1 di arena 5200x3600 bikin boss kehilangan
  // player terus-menerus dan pertarungan berubah jadi kejar-kejaran.
  const BOSS_RUSH_WORLD_SCALE = .5;
  // Jeda antar boss: cukup untuk bernapas dan memungut drop, tidak cukup untuk
  // regen penuh.
  const BOSS_RUSH_GAP_SECONDS = 3.2;
  // Upgrade tiap 5 boss, sesuai desain: player harus bertahan lebih lama.
  const BOSS_RUSH_UPGRADE_EVERY = 5;

  const BOSS_RUSH_RANKS = [
    { rank:'F',   from:1,   to:10,  label:'TUTORIAL BOSS',    arche:'MINI BOSS',     color:'#8fb6c8', mods:0, power:1.00 },
    { rank:'E',   from:11,  to:20,  label:'ENHANCED BOSS',    arche:'ELITE BOSS',    color:'#6cf5a2', mods:0, power:1.16 },
    { rank:'D',   from:21,  to:30,  label:'ELITE BOSS',       arche:'MUTATED BOSS',  color:'#6ff6ff', mods:1, power:1.36 },
    { rank:'C',   from:31,  to:40,  label:'CHAMPION BOSS',    arche:'MUTATED BOSS',  color:'#83aaff', mods:1, power:1.60 },
    { rank:'B',   from:41,  to:50,  label:'HERO BOSS',        arche:'HERO BOSS',     color:'#c5a8ff', mods:2, power:1.88 },
    { rank:'A',   from:51,  to:70,  label:'ASCENDED BOSS',    arche:'ASCENDED',      color:'#ffd86b', mods:2, power:2.24 },
    { rank:'S',   from:71,  to:90,  label:'LEGENDARY BOSS',   arche:'FUSION BOSS',   color:'#ff9f4d', mods:3, power:2.76 },
    { rank:'SS',  from:91,  to:99,  label:'MYTHIC BOSS',      arche:'LEGEND BOSS',   color:'#ff5f7a', mods:3, power:3.40 },
    { rank:'SSS', from:100, to:100, label:'TRUE CURSED KING', arche:'FINAL FORM',    color:'#ff243f', mods:4, power:4.30 }
  ];
  function bossRushRankFor(index) {
    for (const r of BOSS_RUSH_RANKS) if (index >= r.from && index <= r.to) return r;
    return BOSS_RUSH_RANKS[BOSS_RUSH_RANKS.length - 1];
  }

  const BOSS_RUSH_MODIFIERS = {
    berserk:   { id:'berserk',   icon:'🔥', name:'BERSERK',         desc:'+100% attack speed' },
    lightning: { id:'lightning', icon:'⚡', name:'LIGHTNING',       desc:'Petir menyambar tiap 5 detik' },
    darkness:  { id:'darkness',  icon:'🌑', name:'DARKNESS',        desc:'Jarak pandang tinggal 50%' },
    vampiric:  { id:'vampiric',  icon:'🩸', name:'VAMPIRIC',        desc:'Heal setiap kali menyerang' },
    shielded:  { id:'shielded',  icon:'🛡', name:'SHIELDED',        desc:'Lima lapis shield' },
    undying:   { id:'undying',   icon:'💀', name:'UNDYING',         desc:'Hidup dua kali' },
    domain:    { id:'domain',    icon:'🌌', name:'INFINITE DOMAIN', desc:'Arena terus mengecil' }
  };
  const BOSS_RUSH_MODIFIER_IDS = Object.keys(BOSS_RUSH_MODIFIERS);

  // Nama fusi. Dicocokkan tanpa memandang urutan pasangan.
  const BOSS_RUSH_FUSIONS = [
    { pair:['guardian','engineer'],    name:'IRON GUARDIAN',      role:'BENTENG BERJALAN' },
    { pair:['sorcerer','cursedking'],  name:'LIMITLESS CALAMITY', role:'RAJA TANPA BATAS' },
    { pair:['shadow','necromancer'],   name:'UMBRAL MONARCH',     role:'PENGUASA BAYANGAN' },
    { pair:['fighter','tank'],         name:'UNBREAKABLE FIST',   role:'TINJU YANG TAK RETAK' },
    { pair:['ship','sorcerer'],        name:'NOVA SINGULARITY',   role:'BINTANG YANG RUNTUH' },
    { pair:['guardian','shadow'],      name:'ECLIPSE WARDEN',     role:'PENJAGA GERHANA' },
    { pair:['engineer','necromancer'], name:'BONE FOUNDRY',       role:'PABRIK TULANG' },
    { pair:['cursedking','fighter'],   name:'CURSED CHAMPION',    role:'JAWARA TERKUTUK' },
    { pair:['tank','engineer'],        name:'SIEGE COLOSSUS',     role:'MESIN PENGEPUNG' },
    { pair:['ship','shadow'],          name:'PHANTOM RAIDER',     role:'PENYERGAP SENYAP' }
  ];
  function bossRushFusionName(a, b) {
    for (const f of BOSS_RUSH_FUSIONS) {
      if ((f.pair[0] === a && f.pair[1] === b) || (f.pair[0] === b && f.pair[1] === a)) return f;
    }
    return null;
  }

  // Tingkat evolusi. Inti dari "anjir, ini boss yang dulu gw lawan": identitas
  // yang sama kembali dengan nama dan kekuatan yang naik.
  const BOSS_RUSH_EVOLUTION_PREFIX = ['', 'ASCENDED ', 'DIVINE ', 'MYTHIC '];

  // Reward bertingkat. Kosmetik (skin/border/aura) sengaja TIDAK dipakai —
  // game ini tidak punya sistem kosmetik sama sekali, jadi menjanjikannya berarti
  // membangun tiga sistem baru sebelum mode-nya sendiri bisa dimainkan.
  const BOSS_RUSH_TITLES = [
    { at:20,  id:'hunter',     icon:'🗡', name:'BOSS HUNTER' },
    { at:40,  id:'breaker',    icon:'🪓', name:'BOSS BREAKER' },
    { at:60,  id:'bane',       icon:'☠',  name:'BOSS BANE' },
    { at:80,  id:'executioner',icon:'⚔',  name:'BOSS EXECUTIONER' },
    { at:100, id:'slayer',     icon:'👑', name:'BOSS SLAYER' }
  ];

  // ==========================================================================
  // MODE KESULITAN — tiga pengalaman berbeda, bukan cuma satu game dengan
  // pengali musuh yang beda.
  //
  //   NORMAL     endgame wave 150 — musuh BANYAK tapi lemah, hero dibuff.
  //              Fantasinya: jadi overpowered dan bertahan selamanya.
  //   SULIT      endgame wave  80 — seimbang, tanpa bantuan ke pihak mana pun.
  //   NIGHTMARE  endgame wave  50 — musuh kuat DAN banyak, hero dinerf,
  //              boss makin sering mendekati akhir.
  //
  // Sebelumnya mode cuma mengubah 4 angka sisi musuh dan tidak pernah menyentuh
  // player sama sekali, jadi "normal" tidak pernah benar-benar terasa mudah dan
  // "nightmare" cuma terasa seperti tembok HP.
  const DIFFICULTIES = {
    normal: {
      key: 'normal', label: 'NORMAL', endgameWave: 150,
      enemyHp: .66, enemySpeed: .90, enemyDamage: .55, spawn: 1.32,
      density: 1.34, heroDamage: 1.30, heroHp: 1.34, heroCooldown: .84,
      heroXp: 1.20, bossTighten: false
    },
    hard: {
      key: 'hard', label: 'SULIT', endgameWave: 80,
      enemyHp: 1.14, enemySpeed: 1.05, enemyDamage: 1.04, spawn: 1.08,
      density: 1.02, heroDamage: 1, heroHp: 1, heroCooldown: 1,
      heroXp: 1, bossTighten: false
    },
    nightmare: {
      key: 'nightmare', label: 'NIGHTMARE', endgameWave: 50,
      enemyHp: 1.74, enemySpeed: 1.22, enemyDamage: 1.60, spawn: 1.30,
      density: 1.14, heroDamage: .92, heroHp: .86, heroCooldown: 1.10,
      heroXp: .92, bossTighten: true
    },
    // BOSS RUSH — endgameWave SENGAJA 100, sama dengan jumlah boss.
    //
    // Ini bukan angka hiasan, ini kunci seluruh mode. normalizedWave() memetakan
    // wave nyata ke skala 100 lewat `1 + (wave-1) * (100/endgameWave())`. Dengan
    // endgameWave 100, pemetaan itu jadi identitas: nomor boss ke-N = wave setara
    // N. Artinya SELURUH kurva yang sudah ada — enemyWaveCurve, chapterFor,
    // scalingCooldownMultiplier, earlyHeroBoost, isFinalBossWave — langsung benar
    // tanpa satu pun cabang khusus. Kalau angkanya bukan 100, 100 boss cuma akan
    // menempuh sebagian kurva dan seluruh scaling jadi meleset diam-diam.
    bossrush: {
      key: 'bossrush', label: 'BOSS RUSH', endgameWave: BOSS_RUSH_TOTAL,
      enemyHp: 1, enemySpeed: 1, enemyDamage: 1, spawn: 1,
      density: 1, heroDamage: 1, heroHp: 1.15, heroCooldown: .90,
      heroXp: 1, bossTighten: false
    }
  };
  // ==========================================================================
  // ITEM — dijatuhkan musuh dan LANGSUNG aktif saat dipungut. Tidak ada slot,
  // tidak ada tombol angka: memungut = memakai, persis seperti POINT POTION.
  //
  // `chance` adalah peluang per lemparan spawnPickup, bukan per kill — hanya
  // sebagian kematian yang memanggil spawnPickup sama sekali.
  //
  // Angkanya dulu 5-8% dan itu jauh terlalu sering: totalnya 44% per lemparan,
  // jadi potion praktis selalu tergeletak dan setiap hero jadi 2-3x lebih kuat
  // (ship wave 17 -> 48, fighter 16 -> 51 pada pengukuran terkendali). Sekarang
  // 0.1% per item, dan Swarm 0.01% karena ia satu-satunya yang MERUGIKAN pemain.
  const ITEM_DEFS = {
    swarmPotion:     { id:'swarmPotion',     name:'SWARM POTION',     icon:'🧪', color:'#ff9f4d', chance:.005,              desc:'Musuh muncul 2x lebih banyak' },
    healthPotion:    { id:'healthPotion',    name:'HEALTH POTION',    icon:'❤',  color:'#6cf5a2', chance:.01,               desc:'Heal 50% max HP seketika' },
    powerPotion:     { id:'powerPotion',     name:'POWER POTION',     icon:'⚡', color:'#ffd86b', chance:.01, duration:25,  desc:'Damage 2x selama 25 detik' },
    lifestealPotion: { id:'lifestealPotion', name:'LIFESTEAL POTION', icon:'🩸', color:'#ff5f7a', chance:.01, duration:20,  desc:'Heal 5% max HP tiap melukai musuh, 20 detik' },
    toughPotion:     { id:'toughPotion',     name:'TOUGH POTION',     icon:'🛡️', color:'#8ffcff', chance:.01, duration:20,  desc:'Damage masuk -50% selama 20 detik' },
    cooldownPotion:  { id:'cooldownPotion',  name:'COOLDOWN POTION',  icon:'⌛', color:'#c5a8ff', chance:.01, duration:30,  desc:'Cooldown -50% selama 30 detik' }
  };
  const SWARM_POTION_MULTIPLIER = 2;
  const ITEM_POWER_MULTIPLIER = 2;        // POWER POTION: damage x2
  const ITEM_TOUGH_REDUCTION = .50;       // TOUGH POTION: damage masuk -50%
  const ITEM_HASTE_RATE = 2;              // COOLDOWN POTION: timer mengalir 2x = -50%
  const ITEM_LIFESTEAL_FRACTION = .05;    // LIFESTEAL: 5% max HP per hit
  const ITEM_HEAL_FRACTION = .50;         // HEALTH POTION: 50% max HP

  // Satu-satunya jalur aktivasi item. Durasi menyegarkan (refresh), tidak
  // menumpuk — dua POWER POTION berturut-turut tetap 25 detik, bukan 50.
  function applyItemEffect(type) {
    const p = game?.player;
    const def = ITEM_DEFS[type];
    if (!p || !def) return false;
    const seconds = def.duration || 0;
    const refresh = (key) => { p[key] = Math.max(p[key] || 0, seconds); };

    if (type === 'swarmPotion') {
      const duration = rand(60, 180);
      game.swarmTime = Math.max(game.swarmTime || 0, duration);
      showToast(`SWARM POTION · MUSUH ${SWARM_POTION_MULTIPLIER}x · ${Math.round(duration)} DETIK`);
      floatingText(p.x, p.y - 26, `SWARM ×${SWARM_POTION_MULTIPLIER}`, def.color, 19);
      flash = Math.max(flash, .35); tone(120, .5, 'sawtooth', .05, 300);
      return true;
    }
    if (type === 'healthPotion') {
      const heal = Math.min(p.maxHp - p.hp, p.maxHp * ITEM_HEAL_FRACTION);
      p.hp += heal;
      showToast(`HEALTH POTION · +${Math.round(heal)} HP`);
      floatingText(p.x, p.y - 26, `+${Math.round(heal)} HP`, def.color, 20);
      addRingEffect(p.x, p.y, 150, def.color, .5, 8);
      tone(560, .22, 'sine', .04, 320);
      return true;
    }
    if (type === 'powerPotion') {
      refresh('itemPowerTime');
      showToast(`POWER POTION · DAMAGE ${ITEM_POWER_MULTIPLIER}x · ${seconds} DETIK`);
      floatingText(p.x, p.y - 26, `DAMAGE ×${ITEM_POWER_MULTIPLIER}`, def.color, 20);
      addRingEffect(p.x, p.y, 180, def.color, .55, 9);
      tone(700, .2, 'triangle', .045, 380);
      return true;
    }
    if (type === 'lifestealPotion') {
      refresh('itemLifestealTime');
      showToast(`LIFESTEAL POTION · ${Math.round(ITEM_LIFESTEAL_FRACTION * 100)}% HP PER HIT · ${seconds} DETIK`);
      floatingText(p.x, p.y - 26, 'LIFESTEAL', def.color, 20);
      addRingEffect(p.x, p.y, 170, def.color, .5, 8);
      tone(300, .24, 'sawtooth', .04, 240);
      return true;
    }
    if (type === 'toughPotion') {
      refresh('itemToughTime');
      showToast(`TOUGH POTION · DAMAGE MASUK -${Math.round(ITEM_TOUGH_REDUCTION * 100)}% · ${seconds} DETIK`);
      floatingText(p.x, p.y - 26, 'TOUGH', def.color, 20);
      addRingEffect(p.x, p.y, 190, def.color, .5, 9);
      tone(240, .26, 'square', .035, 200);
      return true;
    }
    if (type === 'cooldownPotion') {
      refresh('itemHasteTime');
      showToast(`COOLDOWN POTION · COOLDOWN -50% · ${seconds} DETIK`);
      floatingText(p.x, p.y - 26, 'COOLDOWN -50%', def.color, 20);
      addRingEffect(p.x, p.y, 200, def.color, .5, 9);
      tone(620, .22, 'triangle', .04, 440);
      return true;
    }
    return false;
  }

  // Ringkasan buff item yang sedang jalan, untuk ditempel di baris status HUD.
  function activeItemBuffLabel(p) {
    if (!p) return '';
    const parts = [];
    if ((p.itemPowerTime || 0) > 0) parts.push(`DMG×${ITEM_POWER_MULTIPLIER} ${Math.ceil(p.itemPowerTime)}s`);
    if ((p.itemToughTime || 0) > 0) parts.push(`TOUGH ${Math.ceil(p.itemToughTime)}s`);
    if ((p.itemLifestealTime || 0) > 0) parts.push(`LIFESTEAL ${Math.ceil(p.itemLifestealTime)}s`);
    if ((p.itemHasteTime || 0) > 0) parts.push(`CD-50% ${Math.ceil(p.itemHasteTime)}s`);
    return parts.length ? ` · ${parts.join(' · ')}` : '';
  }

  function activeDifficulty() { return DIFFICULTIES[difficulty] || DIFFICULTIES.normal; }
  function endgameWave() { return activeDifficulty().endgameWave; }

  // Wave "setara". Kurva musuh 4-fase ditulis untuk skala 100 wave, tapi tiap mode
  // sekarang punya panjang berbeda. Daripada menulis tiga kurva terpisah, wave
  // dipetakan ke skala 100 itu: nightmare wave 25 (dari 50) seintens wave 50 di
  // skala lama, normal wave 75 (dari 150) juga. Jadi satu kurva yang sudah teruji
  // dipakai ulang, cuma dipadatkan atau diregangkan.
  function normalizedWave(wave = game?.wave || 1) {
    return 1 + (wave - 1) * (100 / endgameWave());
  }

  // TACTICAL REBALANCE 2.0
  // Semua hero tetap memiliki fantasy masing-masing, tetapi multiplier besar sekarang
  // memakai diminishing returns. Musuh juga beradaptasi jika level player terlalu jauh
  // di atas wave agar snowball tidak membuat permainan otomatis menang.
  const BALANCE = {
    version: 'CHAPTER REBALANCE 6.0 — 4-PHASE CURVE',
    heroDamage: {
      ship: 1.30, tank: 1.22, shadow: 1.08, sorcerer: 1.02,
      necromancer: 1.03, fighter: 1.10, guardian: 1.10,
      cursedking: 1.42, engineer: 1.02
    },
    bossHitCap: { classic: .085, echo: .070, cursed: .052 },
    expectedLevelsPerWave: 1.18
  };

  // ==========================================================================
  // CHAPTER SYSTEM — PROGRESSION 4 FASE
  // --------------------------------------------------------------------------
  // Wave bukan sekadar angka naik. Setiap 20 wave dunia benar-benar berubah:
  // Cursed King mati -> chapter baru -> musuh berevolusi, warna dunia berubah.
  //
  //   Ch1 OUTBREAK        (1-20)   Fase dopamine. Hero tumbuh jauh lebih cepat
  //                                dari musuh. Build kerasa jadi.
  //   Ch2 CORRUPTION      (21-40)  Dunia terkorupsi. Musuh dapat ability baru,
  //                                bukan cuma HP naik.
  //   Ch3 CATACLYSM       (41-60)  Musuh mulai counter build player. Bukan nerf
  //                                hero, tapi ada jawaban untuk tiap strategi.
  //   Ch4 APOCALYPSE      (61-80)  Build sudah jadi. Pertumbuhan pindah ke
  //                                utility, bukan damage mentah.
  //   Ch5 END OF HUMANITY (81-100) Semua ancaman lama kembali sekaligus.
  //   Ch6 ENDLESS         (101+)   Leaderboard. Grind lambat, run panjang.
  // ==========================================================================
  const CHAPTERS = [
    { id: 1, key: 'outbreak',   name: 'OUTBREAK',        subtitle: 'THE OUTPOST STILL STANDS', start: 1,   end: 20,       color: '#6ff6ff', sky: ['#0a1d31', '#06111f', '#02060e'], grid: 'rgba(91,191,220,.055)' },
    { id: 2, key: 'corruption', name: 'CORRUPTION',      subtitle: 'THE ROT SPREADS',          start: 21,  end: 40,       color: '#a86bff', sky: ['#1a1030', '#100a1e', '#05030c'], grid: 'rgba(150,110,220,.062)' },
    { id: 3, key: 'cataclysm',  name: 'CATACLYSM',       subtitle: 'THE WORLD BREAKS OPEN',    start: 41,  end: 60,       color: '#ff8a3d', sky: ['#2a1408', '#1a0c05', '#0a0402'], grid: 'rgba(220,140,70,.065)' },
    { id: 4, key: 'apocalypse', name: 'APOCALYPSE',      subtitle: 'NOTHING IS COMING TO SAVE YOU', start: 61, end: 80,   color: '#ff4d6d', sky: ['#2e0812', '#1c040a', '#0b0104'], grid: 'rgba(230,80,110,.070)' },
    { id: 5, key: 'endofdays',  name: 'END OF HUMANITY', subtitle: 'THE SKY BURNS RED',        start: 81,  end: 100,      color: '#ff2440', sky: ['#3a0510', '#240309', '#0d0103'], grid: 'rgba(255,50,80,.080)' },
    { id: 6, key: 'endless',    name: 'ENDLESS',         subtitle: 'HOW FAR CAN YOU GO?',      start: 101, end: Infinity, color: '#c9a0ff', sky: ['#120a26', '#0a0518', '#03010a'], grid: 'rgba(190,150,255,.070)' }
  ];

  // Gelar Cursed King per pertemuan. Bukan boss yang sama di-copy paste —
  // tiap kemunculan adalah bentuk yang lebih lengkap dari raja yang sama.
  // `power` = angka balancing, `role` = label lore. Sengaja dipisah: persentase di
  // label adalah cerita (30% -> full power), sedangkan power di-tune supaya lompatan
  // antar king tetap sebanding dengan pertumbuhan hero di 20 wave.
  const CURSED_KING_FORMS = [
    { wave: 20,  power: .26, title: 'THE AWAKENING',      role: 'CURSED KING · 30% POWER' },
    { wave: 40,  power: .50, title: 'KING OF CALAMITY',   role: 'CURSED KING · 60% POWER' },
    { wave: 60,  power: .76, title: 'SOVEREIGN OF RUIN',  role: 'CURSED KING · 80% POWER' },
    { wave: 80,  power: .95, title: 'TRUE CURSED KING',   role: 'CURSED KING · FULL POWER' },
    { wave: 100, power: 1.20, title: 'THE FALLEN GOD',    role: 'FINAL FORM · THE END OF HUMANITY' }
  ];

  // Entri berulang menjadi bobot. Early game sengaja hampir seluruhnya melee.
  const REGIONS = [
    { id: 'core', name: 'CORE OUTPOST', color: '#6ff6ff', threat: 1.00, pool: ['crawler','crawler','crawler','crawler','runner','runner','charger','splitter','breaker','shooter'] },
    { id: 'crystal', name: 'CRYSTAL FROSTLAND', color: '#9f8cff', threat: 1.08, pool: ['frostling','frostling','frostling','runner','runner','splitter','charger','breaker','shardcaster'] },
    { id: 'archive', name: 'PHANTOM ARCHIVE', color: '#ff6fb2', threat: 1.15, pool: ['phantom','phantom','blinkstalker','blinkstalker','encircler','runner','breaker','trapper','sniper'] },
    { id: 'relay', name: 'RELAY HUNTING GROUND', color: '#ffb84d', threat: 1.20, pool: ['encircler','encircler','encircler','runner','runner','leech','breaker','charger','summoner'] },
    { id: 'scar', name: 'TITAN SCAR', color: '#ff4d6d', threat: 1.28, pool: ['brute','brute','tank','tank','charger','breaker','bomber','warden'] }
  ];

  // Lama tahan tombol C untuk memicu MAXIMUM PURPLE (purple blast area).
  const PURPLE_HOLD_SECONDS = 2;

  const RANGED_ENEMY_TYPES = new Set(['shooter','sniper','summoner','shardcaster','trapper']);
  const ENEMY_UNLOCK = {
    crawler: 1, runner: 1, frostling: 3, encircler: 5, tank: 6, splitter: 6,
    shooter: 7, charger: 7, leech: 9, shardcaster: 11, phantom: 10,
    blinkstalker: 12, bomber: 12, trapper: 14, sniper: 16, summoner: 18,
    warden: 16, brute: 18, breaker: 11, minion: 1
  };

  function getRegionAt(x, y) {
    // Kotak region 'core' ini di-tuning untuk dunia 5200x3600, jadi harus ikut
    // menyusut bersama WORLD. Tanpa worldScale, di peta separuh kotaknya menutupi
    // hampir seluruh dunia dan player spawn langsung di region ancaman tertinggi.
    if (x >= 1650 * worldScale && x <= 3550 * worldScale
      && y >= 1050 * worldScale && y <= 2550 * worldScale) return REGIONS[0];
    if (x < WORLD.width / 2 && y < WORLD.height / 2) return REGIONS[1];
    if (x >= WORLD.width / 2 && y < WORLD.height / 2) return REGIONS[2];
    if (x < WORLD.width / 2) return REGIONS[3];
    return REGIONS[4];
  }

  const CHARACTER_DEFS = {
    ship: {
      id: 'ship', name: 'NOVA STRIKER', color: '#6ff6ff', r: 14,
      speed: 282, hp: 128, damage: 44, fireRate: 0.32, bulletSpeed: 680, bulletLife: 1.35,
      projectiles: 1, spread: 0.08, pierce: 0, magnet: 115, regen: 0.10, crit: 0.05,
      critDamage: 1.65, armor: 0.02, dashCooldown: 3.0, dashPower: 1.08,
      orbit: 0, explosion: 0, lifesteal: 0, chain: 0, homing: 0, barrier: 0,
      barrierRegen: 0, rockets: 0, thorns: 0, damageCap: 1, dodge: 0.02, reviveCooldown: 125
    },
    tank: {
      id: 'tank', name: 'AEGIS TANK', color: '#ffb84d', r: 19,
      speed: 205, hp: 198, damage: 36, fireRate: 0.72, bulletSpeed: 450, bulletLife: 0.92,
      projectiles: 1, spread: 0.06, pierce: 0, magnet: 110, regen: 0.16, crit: 0.04,
      critDamage: 1.6, armor: 0.05, dashCooldown: 3.2, dashPower: 0.85,
      orbit: 0, explosion: 0, lifesteal: 0, chain: 0, homing: 0, barrier: 0,
      barrierRegen: 0, rockets: 0, thorns: 0, damageCap: 0.34, dodge: 0, reviveCooldown: 130
    },
    shadow: {
      id: 'shadow', name: 'SHADOW: PERFECT ECLIPSE ASSASSIN', color: '#bb86ff', r: 12,
      speed: 308, hp: 102, damage: 40, fireRate: 0.40, bulletSpeed: 660, bulletLife: 0.92,
      projectiles: 1, spread: 0.04, pierce: 0, magnet: 110, regen: 0, crit: 0.06,
      critDamage: 1.7, armor: 0, dashCooldown: 5.0, dashPower: 1.24,
      orbit: 0, explosion: 0, lifesteal: 0, chain: 0, homing: 0, barrier: 0,
      barrierRegen: 0, rockets: 0, thorns: 0, damageCap: 1, dodge: 0, reviveCooldown: 140
    },
    sorcerer: {
      id: 'sorcerer', name: 'SORCERER: LIMITLESS ARCANIST', color: '#79a9ff', r: 14,
      speed: 262, hp: 132, damage: 32, fireRate: 0.62, bulletSpeed: 660, bulletLife: 0.82,
      projectiles: 1, spread: 0.03, pierce: 0, magnet: 138, regen: 0.16, crit: 0.065,
      critDamage: 1.82, armor: 0.045, dashCooldown: 1.90, dashPower: 1.04,
      orbit: 0, explosion: 0, lifesteal: 0, chain: 0, homing: 0, barrier: 28,
      barrierRegen: 0.82, rockets: 0, thorns: 0, damageCap: 0.66, dodge: 0.04, reviveCooldown: 128,
      mana: 220, manaRegen: 9.5
    },
    necromancer: {
      id: 'necromancer', name: 'NECROMANCER: SHADOW MONARCH', color: '#7dff9b', r: 15,
      speed: 242, hp: 112, damage: 26, fireRate: 0.56, bulletSpeed: 570, bulletLife: 1.05,
      projectiles: 1, spread: 0.04, pierce: 0, magnet: 135, regen: 0.07, crit: 0.05,
      critDamage: 1.70, armor: 0.035, dashCooldown: 2.45, dashPower: 0.98,
      orbit: 0, explosion: 0, lifesteal: 0, chain: 0, homing: 0, barrier: 8,
      barrierRegen: 0.30, rockets: 0, thorns: 0, damageCap: 0.82, dodge: 0.02, reviveCooldown: 138,
      soul: 35, maxSoul: 100, soulRegen: 0.35
    },
    fighter: {
      id: 'fighter', name: 'INVINCIBLE FIGHTER: IMMORTAL BRAWLER', color: '#ff5577', r: 16,
      speed: 246, hp: 142, damage: 33, fireRate: 0.50, bulletSpeed: 0, bulletLife: 0,
      projectiles: 1, spread: 0, pierce: 0, magnet: 125, regen: 0.05, crit: 0.045,
      critDamage: 1.72, armor: 0.01, dashCooldown: 3.0, dashPower: 1.02,
      orbit: 0, explosion: 0, lifesteal: 0, chain: 0, homing: 0, barrier: 0,
      barrierRegen: 0, rockets: 0, thorns: 0, damageCap: 0.92, dodge: 0.01, reviveCooldown: 150
    },
    guardian: {
      id: 'guardian', name: 'GUARDIAN: ASTRAL DOMINATOR', color: '#63e7ff', r: 14,
      speed: 274, hp: 130, damage: 35, fireRate: 0.40, bulletSpeed: 0, bulletLife: 0,
      projectiles: 1, spread: 0, pierce: 0, magnet: 130, regen: 0.09, crit: 0.075,
      critDamage: 1.95, armor: 0.045, dashCooldown: 1.8, dashPower: 1.18,
      orbit: 0, explosion: 0, lifesteal: 0, chain: 0, homing: 0, barrier: 0,
      barrierRegen: 0, rockets: 0, thorns: 0, damageCap: 0.86, dodge: 0.025, reviveCooldown: 145
    },
    cursedking: {
      id: 'cursedking', name: 'CURSED KING: KING OF CALAMITY', color: '#ff3b52', r: 17,
      speed: 286, hp: 188, damage: 54, fireRate: 0.40, bulletSpeed: 0, bulletLife: 0,
      projectiles: 1, spread: 0, pierce: 10, magnet: 140, regen: 0.24, crit: 0.10,
      critDamage: 2.20, armor: 0.09, dashCooldown: 1.65, dashPower: 1.30,
      orbit: 0, explosion: 0, lifesteal: 0.040, chain: 0, homing: 0, barrier: 18,
      barrierRegen: 0.55, rockets: 0, thorns: 0, damageCap: 0.64, dodge: 0.065, reviveCooldown: 120
    },
    engineer: {
      id: 'engineer', name: 'ENGINEER: IRON ARCHITECT', color: '#62e8ff', r: 15,
      speed: 238, hp: 132, damage: 23, fireRate: 0.45, bulletSpeed: 720, bulletLife: 1.12,
      projectiles: 1, spread: 0.025, pierce: 0, magnet: 145, regen: 0.08, crit: 0.045,
      critDamage: 1.65, armor: 0.045, dashCooldown: 2.8, dashPower: 0.96,
      orbit: 0, explosion: 0, lifesteal: 0, chain: 0, homing: 0, barrier: 10,
      barrierRegen: 0.40, rockets: 0, thorns: 0, damageCap: 0.78, dodge: 0.01, reviveCooldown: 145,
      techEnergy: 0, maxTechEnergy: 100
    }
  };

  const SKILL_SETS = {
    ship: {
      nova: { key: 'Q', label: 'SOLAR AEGIS', icon: '☀️', baseCooldown: 28, desc: 'Ledakan defensif: membersihkan projectile, memberi shield, heal kecil, dan reset dash jika mengenai banyak musuh.' },
      singularity: { key: 'E', label: 'GRAVITY ANCHOR', icon: '🕳️', baseCooldown: 22, desc: 'Black hole jarak jauh yang menarik gerombolan; target pertama yang tersedot memberi recovery terbatas.' },
      overdrive: { key: 'F', label: 'PHOTON OVERDRIVE', icon: '🔥', baseCooldown: 25, desc: 'Mode agresif: fire rate, damage, movement, kill recovery, dan pemulihan dash meningkat selama aktif.' },
      tempest: { key: 'C', label: 'THUNDERLANCE ARRAY', icon: '⚡', baseCooldown: 28, desc: 'Rentetan petir yang menandai target; setiap volley memberi shield kecil agar Nova tetap hidup sampai wave 30+.' }
    },
    tank: {
      nova: { key: 'Q', label: 'BULWARK PULSE', icon: '🛡️', baseCooldown: 27, desc: 'Menambah barrier dan mendorong musuh sekitar.' },
      singularity: { key: 'E', label: 'SIEGE BOMBARDMENT', icon: '💣', baseCooldown: 34, desc: 'Bombardir ledakan berulang pada area.' },
      overdrive: { key: 'F', label: 'FORTRESS MODE', icon: '🏰', baseCooldown: 30, desc: 'Pertahanan dan serangan pasif meningkat sementara.' },
      tempest: { key: 'C', label: 'WORLDQUAKE', icon: '🌋', baseCooldown: 36, desc: 'Ledakan luas untuk membuka ruang.' }
    },
    shadow: {
      nova: { key: 'Q', label: 'TACTICAL SHADOW DECOY', icon: '🌑', baseCooldown: 7, desc: 'Menaruh tepat satu bayangan. Lifetime, slow, damage, poison, heal, dan ledakan berkembang bertahap. Kap awal 5, late game 10.' },
      singularity: { key: 'E', label: 'OLDEST SHADOW RECALL', icon: '👥', baseCooldown: 3.2, desc: 'Teleport ke bayangan tertua secara berurutan, menebas seluruh jalur, dan memperoleh shield.' },
      overdrive: { key: 'F', label: 'ECLIPSE STORM', icon: '🥷', baseCooldown: 22, desc: 'Shuriken Tempest sekaligus mode berserk Legion: attack speed, damage, decoy, dan pengisian Shadow Energy meningkat drastis.' },
      tempest: { key: 'C', label: 'PHANTOM EXECUTION', icon: '🌘', baseCooldown: 28, desc: 'Player dan seluruh Legion mengeksekusi jalur menuju target, lalu menghasilkan ledakan akhir besar, stun, heal, dan Perfect Eclipse charge.' }
    },
    sorcerer: {
      nova: { key: 'Q', label: 'TRUE INFINITY', icon: '∞', baseCooldown: 0, manaCost: 0, desc: 'Pertahanan ruang beradius tetap. Tidak dapat digunakan di dalam Domain dan menjadi dua kali lebih boros selama 10 detik setelah Purple.' },
      singularity: { key: 'E', label: 'BLUE: EVENT HORIZON', icon: '🔵', baseCooldown: 12, manaCost: 20, desc: 'Blue beroperasi jauh dari player. Ukuran, radius tarik, slow, dan crowd control meningkat kuat setiap level.' },
      overdrive: { key: 'F', label: 'RED: REVERSAL DRIVE', icon: '🔴', baseCooldown: 14, manaCost: 28, desc: 'Ledakan besar, heal instan, barrier, damage reduction, lalu semua basic menjadi Red selama 12 detik.' },
      tempest: { key: 'C', label: 'PURPLE: VOID COLLAPSE', icon: '🟣', baseCooldown: 24, manaCost: 45, desc: 'Tap C untuk Purple proyektil (damage sangat besar, mana sangat boros di early). Tahan C selama 2 detik untuk PURPLE BLAST: ledakan area raksasa langsung tanpa bola terarah.' }
    },
    necromancer: {
      // Cooldown dipotong 50% (7 -> 3.5) dan terbuka sejak awal: pasukan yang cuma
      // 10% kekuatan harus bisa terus-menerus diisi ulang, bukan ditunggu.
      nova: { key: 'Q', label: 'ARISE', icon: '☠️', baseCooldown: 3.5, soulCost: 0, desc: 'Terbuka sejak awal. Bangkitkan mayat hingga maksimal 150 Legion. Tiap unit hanya 10% kekuatan — kekuatan Necromancer ada pada jumlah, pergantian cepat, dan Legion Training.' },
      singularity: { key: 'E', label: 'SHADOW EXCHANGE', icon: '♟️', baseCooldown: 8, soulCost: 5, desc: 'Bertukar posisi dengan pasukan terdekat ke kursor, memberi heal, ledakan, dan regroup instan.' },
      overdrive: { key: 'F', label: 'MONARCH COMMAND', icon: '👑', baseCooldown: 1.5, soulCost: 0, desc: 'Ganti mode army: ASSAULT, GUARD, atau HUNT. Level skill memperkuat bonus tiap perintah.' },
      tempest: { key: 'C', label: 'ARISE COMMANDER', icon: '⚔️', baseCooldown: 24, soulCost: 28, desc: 'Mengorbankan satu Legion acak dan mengubahnya menjadi Shadow Commander tanpa menambah jumlah pasukan.' }
    },
    fighter: {
      nova: { key: 'Q', label: 'MAGNETIC FORCE', icon: '🧲', baseCooldown: 20, desc: 'Tarik musuh, EXP, dan seluruh pickup ke tubuh. Mengisi penuh semua Shield Layer.' },
      singularity: { key: 'E', label: 'COUNTER GUARD', icon: '🛡️', baseCooldown: 18, desc: 'Selama 3 detik setiap hit dibatalkan dan dibalas dengan counter explosion, heal, serta bonus Black Flash.' },
      overdrive: { key: 'F', label: 'JACKPOT DOMAIN', icon: '🎰', baseCooldown: 32, desc: 'Mode sustain 10–15 detik: regen besar, Shield regen 300%, attack speed, ledakan, Black Flash, dan dash meningkat.' },
      tempest: { key: 'C', label: 'BLACK FLASH RUSH', icon: '⚫', baseCooldown: 26, desc: 'Rentetan uppercut dan pukulan cepat dengan finisher Black Flash terjamin.' }
    },
    guardian: {
      nova: { key: 'Q', label: 'INFINITE ORA', icon: '👊', baseCooldown: 18, desc: 'Player dan Guardian mengunci target terkuat, menghujani area dengan barrage ganda, lalu menutupnya dengan Astral Finisher besar.' },
      singularity: { key: 'E', label: 'ASTRAL HUNT', icon: '💫', baseCooldown: 13, desc: 'Guardian memburu target, menarik gerombolan ke titik benturan, memberi stun, barrier, heal, dan terus menyerang secara mandiri.' },
      overdrive: { key: 'F', label: 'PERFECT MANIFEST', icon: '🗿', baseCooldown: 27, desc: 'Langsung mengisi Perfect Sync, membesarkan Guardian, memberi damage reduction, regen, attack speed, dan ledakan tiap serangan.' },
      tempest: { key: 'C', label: 'HEAVEN-SPLIT IMPACT', icon: '☄️', baseCooldown: 20, desc: 'Player dan Guardian menyerang dari dua sisi, menciptakan multi-impact, ledakan raksasa, heal, reset dash, dan cooldown refund.' }
    },
    cursedking: {
      nova: { key: 'Q', label: 'CLEAVE: CALAMITY STEP', icon: '⚔️', baseCooldown: 2.6, desc: 'Dash agresif menembus target, menciptakan tebasan raksasa dan ledakan area di titik benturan. Anatomy Mark memperbesar damage, tetapi skill tetap mematikan tanpa setup.' },
      singularity: { key: 'E', label: 'DISMANTLE TERRITORY', icon: '////', baseCooldown: 8.5, desc: 'Melepas tebasan melingkar ke segala arah, lalu meninggalkan teritori 8-12 detik. Di dalamnya dash menjadi 1 detik dan damage naik 20%. Tekan E lagi untuk collapse.' },
      overdrive: { key: 'F', label: 'DIVINE FLAME', icon: '🔥', baseCooldown: 13, desc: 'Menyalakan Divine Flame: basic attack berubah jadi projectile api yang meledak, membakar, dan meninggalkan area api. Saat Malevolent Shrine aktif, seluruh domain ikut terbakar.' },
      tempest: { key: 'C', label: 'WORLD CUTTING SLASH', icon: '✂️', baseCooldown: 17.6, desc: 'Tanpa chant. Membelah ruang seketika dalam koridor sangat lebar, menghasilkan multi-impact area di sepanjang jalur dan ledakan akhir raksasa. Tiap dash memangkas cooldown-nya 1 detik.' }
    },
    engineer: {
      nova: { key: 'Q', label: 'AUTO DEFENSE TURRET', icon: '🔫', baseCooldown: 8, desc: 'Bangun turret otomatis yang berevolusi dari MK I sampai Omega Turret. Maksimum 8.' },
      singularity: { key: 'E', label: 'DRONE SWARM', icon: '🤖', baseCooldown: 7, desc: 'Panggil drone AI untuk menyerang, mengambil EXP/pickup, dan memperbaiki teknologi. Maksimum 10.' },
      overdrive: { key: 'F', label: 'COMBAT VEHICLE', icon: '🚜', baseCooldown: 18, desc: 'Bangun atau masuk kendaraan ber-HP sendiri. Evolusi menuju Omega Titan.' },
      tempest: { key: 'C', label: 'ORBITAL COMMAND', icon: '🛰️', baseCooldown: 16, desc: 'Panggil satelit tempur otomatis: laser, missile, EMP, cannon, hingga bombardment.' }
    }
  };

  function getSkillDef(name, characterId = game?.player?.character || selectedCharacter) {
    return SKILL_SETS[characterId]?.[name] || SKILL_SETS.ship[name];
  }

  const upgradePool = [
    { id: 'damage', kind: 'WEAPON', icon: '💥', name: 'Reinforced Rounds', desc: '+7,5% damage dasar. Sepuluh tumpukan pertama full power, sesudahnya diminishing.', max: 26 },
    { id: 'fireRate', kind: 'WEAPON', icon: '⚡', name: 'Rapid Capacitor', desc: '+8% kecepatan menembak.', max: 30 },
    { id: 'multi', kind: 'WEAPON', icon: '🔱', name: 'Split Chamber', desc: '+1 proyektil, tetapi damage tiap peluru sedikit turun.', max: 5, minLevel: 10 },
    { id: 'speed', kind: 'CORE', icon: '🪽', name: 'Vector Servo', desc: '+5% kecepatan bergerak.', max: 12 },
    { id: 'maxHp', kind: 'CORE', icon: '❤️', name: 'Reinforced Core', desc: 'Tambah HP maksimum dan pulihkan sedikit HP.', max: 18 },
    { id: 'pierce', kind: 'WEAPON', icon: '🧿', name: 'Piercing Rounds', desc: 'Peluru menembus +1 target.', max: 8, minLevel: 6 },
    { id: 'bulletSpeed', kind: 'WEAPON', icon: '🚀', name: 'Rail Accelerator', desc: '+9% kecepatan dan sedikit jarak peluru.', max: 10 },
    { id: 'homingCore', kind: 'WEAPON', icon: '🧭', name: 'Hunter Guidance', desc: 'Homing baru aktif bertahap mulai level 7. Upgrade memperkuat belokan dan jarak pencarian.', max: Infinity, minLevel: 7 },
    { id: 'hunterProjectile', kind: 'SORCERER', icon: '🎯', name: 'Hunter Projectile', desc: 'Mulai level 10, basic Blue dan Red perlahan memperoleh tracking. Early game tetap membutuhkan aim dan positioning.', max: Infinity, minLevel: 10, characters: ['sorcerer'] },
    { id: 'magnet', kind: 'UTILITY', icon: '🧲', name: 'Salvage Magnet', desc: '+50 radius pengambilan XP.', max: 9 },
    { id: 'regen', kind: 'PASSIVE', icon: '🧬', name: 'Repair Nanites', desc: '+0,3 HP regenerasi per detik.', max: 12, minLevel: 3 },
    { id: 'crit', kind: 'PASSIVE', icon: '🎯', name: 'Targeting Matrix', desc: '+1,8% peluang kritis (cap 38%) dan +3% critical damage.', max: 12, minLevel: 4 },
    { id: 'armor', kind: 'PASSIVE', icon: '🛡️', name: 'Reactive Plating', desc: 'Damage diterima berkurang 2,5%.', max: 12, minLevel: 4 },
    { id: 'dash', kind: 'UTILITY', icon: '🌠', name: 'Phase Thruster', desc: '-7% cooldown dash dan jarak sedikit meningkat.', max: 9, minLevel: 3 },
    { id: 'orbit', kind: 'PASSIVE', icon: '🛰️', name: 'Guardian Drone', desc: '+1 drone orbit kecil untuk menahan musuh dekat.', max: 5, minLevel: 9 },
    { id: 'aura', kind: 'AREA', icon: '🟣', name: 'Plasma Aura', desc: 'Aura memberi damage ringan terus-menerus pada musuh dekat.', max: 10, minLevel: 5 },
    { id: 'axes', kind: 'AREA', icon: '🪓', name: 'Spinning Axe Array', desc: 'Kapak berputar mengitari karakter sebagai serangan dan pertahanan.', max: 9, minLevel: 8 },
    { id: 'shockRing', kind: 'AREA', icon: '⭕', name: 'Repulsor Ring', desc: 'Gelombang area berkala melukai dan mendorong musuh.', max: 8, minLevel: 10 },
    { id: 'explosion', kind: 'PASSIVE', icon: '🌋', name: 'Volatile Payload', desc: 'Kill berpeluang memicu ledakan kecil.', max: 8, minLevel: 7 },
    { id: 'lifesteal', kind: 'PASSIVE', icon: '🩸', name: 'Siphon Rounds', desc: 'Membuka lifesteal kecil yang berkembang perlahan.', max: 10, minLevel: 8 },
    { id: 'chain', kind: 'PASSIVE', icon: '🌩️', name: 'Arc Conductor', desc: 'Peluru berpeluang menyambar target lain.', max: 7, minLevel: 12 },
    { id: 'frost', kind: 'PASSIVE', icon: '❄️', name: 'Cryo Ammunition', desc: 'Hit memperlambat target dan memberi bonus damage kecil.', max: 8, minLevel: 6 },
    { id: 'execute', kind: 'PASSIVE', icon: '☠️', name: 'Finisher Protocol', desc: 'Eksekusi musuh biasa pada HP sangat rendah.', max: 5, minLevel: 18 },
    { id: 'barrier', kind: 'PASSIVE', icon: '🔷', name: 'Aegis Cell', desc: 'Membuka barrier kecil yang baru pulih setelah tidak terkena hit.', max: 8, minLevel: 12 },
    { id: 'rockets', kind: 'PASSIVE', icon: '🚀', name: 'Missile Pod', desc: 'Menembakkan roket otomatis secara berkala.', max: 6, minLevel: 14 },
    { id: 'soulHarvest', kind: 'PASSIVE', icon: '👁️', name: 'Combat Momentum', desc: 'Kill memberi bonus damage sangat kecil selama run.', max: 8, minLevel: 15 },
    { id: 'thorns', kind: 'PASSIVE', icon: '🌵', name: 'Reflective Armor', desc: 'Sebagian damage dipantulkan ke penyerang.', max: 7, minLevel: 9 },
    { id: 'immortal', kind: 'MYTHIC', icon: '♾️', name: 'Emergency Reboot', desc: 'Menghidupkan kembali sekali saat cooldown siap.', max: 2, minLevel: 30 },
    { id: 'omegaCore', kind: 'MYTHIC', icon: '💠', name: 'Overclocked Core', desc: '+6% damage dan +3% kekuatan skill.', max: 10, minLevel: 20 },
    { id: 'cooldown', kind: 'MYTHIC', icon: '⌛', name: 'Cooldown Relay', desc: 'Cooldown skill aktif berkurang 3%.', max: 10, minLevel: 18 },
    { id: 'overheal', kind: 'MYTHIC', icon: '💚', name: 'Overflow Converter', desc: 'Sebagian healing berlebih menjadi barrier.', max: 5, minLevel: 20 },
    { id: 'mastery', kind: 'CHARACTER', icon: '👑', name: 'Character Mastery', desc: 'Memperkuat identitas karakter secara bertahap.', max: 14, minLevel: 15 },
    { id: 'blastCore', kind: 'WEAPON', icon: '💣', name: 'Blast Core', desc: 'Meningkatkan radius dan damage ledakan secara perlahan.', max: 9, minLevel: 9 },
    { id: 'tankToughness', kind: 'TANK', icon: '🧱', name: 'Titan Toughness', desc: 'Scaling dengan diminishing returns: tambah HP, armor, barrier, pengurangan damage, serta healing dari ledakan.', max: Infinity, minLevel: 3, characters: ['tank'] },
    { id: 'bladeDiscipline', kind: 'SHADOW', icon: '🗡️', name: 'Blade Discipline', desc: 'Damage, jangkauan, dan lebar tebasan Shadow Blade meningkat.', max: 10, minLevel: 3, characters: ['shadow'] },
    { id: 'shurikenTechnique', kind: 'SHADOW', icon: '✦', name: 'Shuriken Technique', desc: 'Shuriken memperoleh damage, pierce, pantulan, lalu pecah.', max: 10, minLevel: 4, characters: ['shadow'] },
    { id: 'markMastery', kind: 'SHADOW', icon: '☾', name: 'Mark Mastery', desc: 'Memperkuat Exposed sekaligus damage, attack speed, radius taunt, dan ledakan Shadow Remnant.', max: 12, minLevel: 6, characters: ['shadow'] },
    { id: 'silentRecovery', kind: 'SHADOW', icon: '🩸', name: 'Silent Recovery', desc: 'Kill terhadap target Exposed memulihkan sedikit HP.', max: 7, minLevel: 10, characters: ['shadow'] },
    { id: 'afterimage', kind: 'SHADOW', icon: '👤', name: 'Afterimage', desc: 'Dash meninggalkan umpan bayangan dengan cooldown internal.', max: 6, minLevel: 8, characters: ['shadow'] },
    { id: 'executionRhythm', kind: 'SHADOW', icon: '🎵', name: 'Execution Rhythm', desc: 'Combo shuriken → dash → blade → skill memberi attack speed.', max: 8, minLevel: 12, characters: ['shadow'] },
    { id: 'sixEyes', kind: 'SORCERER', icon: '👁️', name: 'Six Eyes', desc: 'Hit spell mengisi Focus: memulihkan mana, barrier, dan mempercepat seluruh cooldown. Juga menghemat mana secara eksponensial.', max: 14, minLevel: 3, characters: ['sorcerer'] },
    { id: 'infinityMastery', kind: 'SORCERER', icon: '∞', name: 'Infinity Mastery', desc: 'Mana, barrier, efisiensi, dan mitigasi Infinity meningkat. Radius Infinity tetap kecil agar tidak menjadi benteng satu layar.', max: 20, minLevel: 12, characters: ['sorcerer'], requiresSkill: 'nova' },
    { id: 'cursedReservoir', kind: 'SORCERER', icon: '💧', name: 'Cursed Reservoir', desc: 'Mana maksimum dan regenerasi bertambah; kelebihan mana mempercepat pemulihan barrier.', max: 12, minLevel: 6, characters: ['sorcerer'] },
    { id: 'reversalTechnique', kind: 'SORCERER', icon: '♻️', name: 'Reversal Technique', desc: 'Semua basic Red memberi heal, mana, barrier; Red aktif memberi sustain dan damage reduction lebih besar.', max: 12, minLevel: 6, characters: ['sorcerer'] },
    { id: 'spatialCompression', kind: 'SORCERER', icon: '🌀', name: 'Spatial Compression', desc: 'Blue menjadi jauh lebih besar dan kuat, menunda tembakan/ability serta memberi guard saat menangkap musuh.', max: 12, minLevel: 6, characters: ['sorcerer'] },
    { id: 'convergence', kind: 'SORCERER', icon: '🔵🔴', name: 'Convergence', desc: 'Blue lalu Red membuat target rentan terhadap Purple.', max: 6, minLevel: 12, characters: ['sorcerer'] },
    { id: 'limitlessCycle', kind: 'SORCERER', icon: '♾️', name: 'Limitless Cycle', desc: 'Mesin scaling Sorcerer: hemat mana, percepat cooldown, memperkuat Focus, Domain, dan refund combo Blue → Red → Purple.', max: 20, minLevel: 4, characters: ['sorcerer'] },
    { id: 'limitlessBody', kind: 'SORCERER', icon: '💠', name: 'Limitless Vessel', desc: 'Damage spell membangun Cursed Guard; saat terluka, sebagian damage dikonversi menjadi mana. Scaling dengan diminishing returns.', max: 20, minLevel: 4, characters: ['sorcerer'] },
    { id: 'necromancy', kind: 'NECROMANCER', icon: '☠️', name: 'Necromancy', desc: 'Shadow Army mendapat HP, damage, attack speed, soul gain, dan peluang mayat berkualitas tinggi.', max: 20, minLevel: 3, characters: ['necromancer'] },
    { id: 'armyCapacity', kind: 'NECROMANCER', icon: '♟️', name: 'Soul Legion Logistics', desc: 'Memperluas jangkauan Arise, memperkuat HP, healer, Guard, dan Soul Assimilation. Kapasitas Legion tumbuh mengikuti wave (10 di awal, penuh 150 di wave 30).', max: 18, minLevel: 3, characters: ['necromancer'] },
    { id: 'shadowEvolution', kind: 'NECROMANCER', icon: '🗡️', name: 'Shadow Training', desc: 'Meningkatkan damage, HP, rank, dan ketahanan semua kelas Shadow tanpa mengubah rasio summon 30/30/20/20.', max: 15, minLevel: 5, characters: ['necromancer'] },
    { id: 'soulFurnace', kind: 'NECROMANCER', icon: '🟢', name: 'Soul Furnace', desc: 'Meningkatkan maksimum Soul, regenerasi Soul, dan Soul dari kill.', max: 20, minLevel: 4, characters: ['necromancer'] },
    { id: 'graveWard', kind: 'NECROMANCER', icon: '🛡️', name: 'Grave Ward', desc: 'Shadow Army berbagi pertahanan dengan Monarch; mode Guard semakin efektif memblok projectile.', max: 12, minLevel: 6, characters: ['necromancer'] },
    { id: 'monarchCommand', kind: 'NECROMANCER', icon: '👑', name: 'Sovereign Command', desc: 'Memperkuat buff Assault, Guard, Hunt, Commander aura, serta durasi Shadow Monarch.', max: 18, minLevel: 8, characters: ['necromancer'] },
    { id: 'blackFlashMastery', kind: 'FIGHTER', icon: '⚫', name: 'Black Flash Mastery', desc: 'Chance dasar naik sampai 20%; setelah cap tercapai damage Black Flash terus scaling dengan batas taktis.', max: 20, minLevel: 3, characters: ['fighter'] },
    { id: 'reinforcedShield', kind: 'FIGHTER', icon: '🛡️', name: 'Reinforced Shield Layer', desc: 'Tambah maksimum Shield Layer dan percepat regenerasinya. Satu layer selalu menahan tepat satu hit.', max: 18, minLevel: 3, characters: ['fighter'] },
    { id: 'magneticCore', kind: 'FIGHTER', icon: '🧲', name: 'Magnetic Core', desc: 'Radius Magnetic Force meningkat, cooldown turun secara terbatas, dan tarikan menjadi lebih kuat.', max: 16, minLevel: 5, characters: ['fighter'] },
    { id: 'jackpotFever', kind: 'FIGHTER', icon: '🎰', name: 'Jackpot Fever', desc: 'Durasi dan seluruh buff Jackpot Domain meningkat hingga batas taktis.', max: 18, minLevel: 6, characters: ['fighter'] },
    { id: 'berserkerSpirit', kind: 'FIGHTER', icon: '🔥', name: 'Berserker Spirit', desc: 'Semakin rendah HP, semakin tinggi damage, attack speed, movement, dan healing.', max: 20, minLevel: 4, characters: ['fighter'] },
    { id: 'neverGiveUp', kind: 'FIGHTER', icon: '♾️', name: 'Never Give Up', desc: 'Scaling waktu dengan batas taktis: damage, healing, Black Flash, dan Shield regeneration meningkat memakai diminishing returns.', max: 20, minLevel: 4, characters: ['fighter'] },
    { id: 'barrageMastery', kind: 'GUARDIAN', icon: '👊', name: 'Infinite Barrage', desc: 'Jumlah pukulan, damage, multi-target, finisher, dan heal INFINITE ORA meningkat.', max: 20, minLevel: 3, characters: ['guardian'] },
    { id: 'guardianDash', kind: 'GUARDIAN', icon: '💨', name: 'Combat Dash', desc: 'Cooldown dash turun, jarak naik, damage tabrakan dan Sync yang diperoleh meningkat.', max: 18, minLevel: 3, characters: ['guardian'] },
    { id: 'astralForce', kind: 'GUARDIAN', icon: '🌌', name: 'Astral Force', desc: 'Ukuran Guardian, range serangan, dan radius ledakan meningkat hingga batas taktis.', max: 18, minLevel: 5, characters: ['guardian'] },
    { id: 'synchronizationMastery', kind: 'GUARDIAN', icon: '🔗', name: 'Synchronization', desc: 'Kapasitas Sync, gain per hit, bonus damage, attack speed, dan Perfect Sync meningkat.', max: 20, minLevel: 4, characters: ['guardian'] },
    { id: 'manifestation', kind: 'GUARDIAN', icon: '🗿', name: 'Perfect Manifestation', desc: 'Durasi, damage reduction, regen, attack speed, ukuran, dan agresivitas Astral Guardian meningkat.', max: 18, minLevel: 7, characters: ['guardian'] },
    { id: 'endlessSlashes', kind: 'CURSED KING', icon: '////', name: 'Precision Dismantle', desc: 'Meningkatkan ketepatan basic slash, durasi Grid, dan efektivitas Anatomy Mark tanpa menambah spam slash berlebihan.', max: 16, minLevel: 3, characters: ['cursedking'] },
    { id: 'curseEnergyMastery', kind: 'CURSED KING', icon: '👑', name: 'Cursed Efficiency', desc: 'Menaikkan kapasitas dan efisiensi Curse Energy serta mempercepat chant secara terbatas.', max: 16, minLevel: 3, characters: ['cursedking'] },
    { id: 'divineFlameMastery', kind: 'CURSED KING', icon: '🔥', name: 'Furnace Control', desc: 'Meningkatkan radius segel, bonus per Anatomy Mark, dan burn zone Furnace secara bertahap.', max: 16, minLevel: 5, characters: ['cursedking'] },
    { id: 'shrineMastery', kind: 'CURSED KING', icon: '⛩️', name: 'Shrine Territory', desc: 'Meningkatkan radius, durasi, jumlah tebasan, damage, healing, dan dominasi Malevolent Shrine.', max: 14, minLevel: 7, characters: ['cursedking'] },
    { id: 'kingsBody', kind: 'CURSED KING', icon: '🩸', name: "King's Body", desc: 'Tambah HP, armor, stabilitas saat setup, dan sedikit recovery setelah combo taktis berhasil.', max: 16, minLevel: 4, characters: ['cursedking'] },
    { id: 'techReactor', kind: 'ENGINEER', icon: '⚡', name: 'Tech Reactor', desc: 'Tech Energy maksimum, gain, dan kekuatan seluruh teknologi meningkat.', max: 20, minLevel: 3, characters: ['engineer'] },
    { id: 'factoryExpansion', kind: 'ENGINEER', icon: '🏭', name: 'Factory Expansion', desc: 'Tambah kapasitas turret dan mempercepat evolusinya hingga Omega Turret.', max: 18, minLevel: 3, characters: ['engineer'] },
    { id: 'droneNetwork', kind: 'ENGINEER', icon: '🤖', name: 'Drone Network', desc: 'Tambah kapasitas drone, attack speed, pickup AI, dan repair power.', max: 18, minLevel: 3, characters: ['engineer'] },
    { id: 'heavyIndustry', kind: 'ENGINEER', icon: '🚜', name: 'Heavy Industry', desc: 'Vehicle mendapat HP, armor, damage, regenerasi, dan evolusi lebih cepat.', max: 18, minLevel: 5, characters: ['engineer'] },
    { id: 'satelliteArray', kind: 'ENGINEER', icon: '🛰️', name: 'Satellite Array', desc: 'Tambah jumlah satelit, laser, missile, EMP, dan orbital bombardment.', max: 16, minLevel: 6, characters: ['engineer'] },
    { id: 'quantumAI', kind: 'ENGINEER', icon: '🧠', name: 'Quantum AI', desc: 'Summon memprioritaskan boss/elite, menembak lebih cepat, dan menghindari overkill.', max: 16, minLevel: 7, characters: ['engineer'] },
    { id: 'nanoSwarm', kind: 'ENGINEER', icon: '🧬', name: 'Nano Swarm', desc: 'Repair speed, blueprint recovery, Nano Forge aura, dan self-replication meningkat.', max: 18, minLevel: 7, characters: ['engineer'] },
    { id: 'hyperProduction', kind: 'ENGINEER', icon: '⏩', name: 'Hyper Production', desc: 'Cooldown pembangunan turun dan Mobile War Factory memproduksi lebih cepat.', max: 18, minLevel: 9, characters: ['engineer'] },
    { id: 'omegaProtocol', kind: 'ENGINEER', icon: '💠', name: 'Omega Protocol', desc: 'Scaling dengan diminishing returns untuk HP, damage, attack speed, armor, radius, dan range seluruh teknologi.', max: 20, minLevel: 12, characters: ['engineer'] },
    { id: 'genesis_unlock', kind: 'DOMAIN', icon: '🌌', name: 'V — GENESIS PROTOCOL', desc: 'Buka WAR FACTORY MODE sekitar 16–24 detik: overclock teknologi dan mempercepat produksi secara terbatas.', max: 6, characters: ['engineer'] },
    { id: 'domain_unlock', kind: 'DOMAIN', icon: '🌌', name: 'V — INFINITE VOID', desc: 'Buka atau tingkatkan Domain Expansion khusus Sorcerer.', max: 6, characters: ['sorcerer'] },
    { id: 'monarch_unlock', kind: 'DOMAIN', icon: '🌑', name: 'V — SHADOW MONARCH', desc: 'Buka ultimate Necromancer: mass Arise, evolusi army, dan sovereign buff sementara.', max: 6, characters: ['necromancer'] },
    { id: 'laststand_unlock', kind: 'DOMAIN', icon: '♾️', name: 'V — LAST STAND', desc: 'Buka ultimate otomatis Invincible Fighter: tidak dapat mati, damage menjadi Shield, lalu seluruh Shield meledak.', max: 6, characters: ['fighter'] },
    { id: 'astral_unlock', kind: 'DOMAIN', icon: '⏱️', name: 'V — ASTRAL OVERDRIVE', desc: 'Buka ultimate Guardian: time stop dan dua sumber damage terpisah.', max: 6, characters: ['guardian'] },
    { id: 'shrine_unlock', kind: 'DOMAIN', icon: '⛩️', name: 'V — MALEVOLENT SHRINE', desc: 'Buka Domain tanpa barrier dengan radius raksasa, tebasan cepat, damage early tinggi, heal, dan kontrol penuh wilayah.', max: 6, characters: ['cursedking'] },
    { id: 'skill_nova', kind: 'ACTIVE', icon: '☀️', name: 'Q — Skill I', desc: 'Buka atau tingkatkan skill aktif Q.', max: 12 },
    { id: 'skill_singularity', kind: 'ACTIVE', icon: '🕳️', name: 'E — Skill II', desc: 'Buka atau tingkatkan skill aktif E.', max: 12 },
    { id: 'skill_overdrive', kind: 'ACTIVE', icon: '🔥', name: 'F — Skill III', desc: 'Buka atau tingkatkan skill aktif F.', max: 12 },
    { id: 'skill_tempest', kind: 'ACTIVE', icon: '⚡', name: 'C — Skill IV', desc: 'Buka atau tingkatkan skill aktif C.', max: 12 },
    { id: 'boss_reactor', kind: 'BOSS RELIC', icon: '🔴', name: 'Predator Reactor', desc: '+6% damage dan +3% kekuatan skill.', max: 50 },
    { id: 'boss_adaptation', kind: 'BOSS RELIC', icon: '🟢', name: 'Adaptive Plating', desc: '+6% HP maksimum dan +1,5% armor.', max: 50 },
    { id: 'boss_velocity', kind: 'BOSS RELIC', icon: '🔵', name: 'Temporal Drive', desc: '+4% speed dan -2% cooldown skill.', max: 50 },
    { id: 'ascension', kind: 'ASCENSION', icon: '🌌', name: 'Slow Ascension', desc: 'Damage/HP/speed naik dengan diminishing returns, plus crit dan cooldown reduction yang terus terakumulasi.', max: 100, minLevel: 22 }
  ];

  function resolveUpgrade(upgrade) {
    if (!upgrade.id.startsWith('skill_')) return upgrade;
    const def = getSkillDef(upgrade.id.slice(6));
    const current = game?.player?.upgrades?.[upgrade.id] || 0;
    return {
      ...upgrade,
      icon: def.icon,
      name: current > 0 ? `${def.key} — ${def.label}` : `BUKA ${def.key} — ${def.label}`,
      desc: current > 0 ? `${def.desc} Meningkatkan efektivitas dan sedikit mengurangi cooldown.` : `${def.desc} Skill baru akan dipasang pada tombol ${def.key}.`
    };
  }

  const LEGACY_BOSS_DEFS = [
    { kind: 'titan', name: 'VOID TITAN', role: 'DUELIST', color: '#ff4d6d', speed: 55, damage: 18, hp: 950, r: 56 },
    { kind: 'storm', name: 'STORM SOVEREIGN', role: 'BULLET ARCHITECT', color: '#6ff6ff', speed: 72, damage: 16, hp: 900, r: 56 },
    { kind: 'hive', name: 'NECRO HIVE', role: 'PLAGUE CORE', color: '#6cf5a2', speed: 44, damage: 17, hp: 1150, r: 62 },
    { kind: 'chrono', name: 'CHRONO REAPER', role: 'ASSASSIN', color: '#a875ff', speed: 84, damage: 19, hp: 980, r: 56 },
    { kind: 'dragon', name: 'ABYSS DRAGON', role: 'AREA TYRANT', color: '#ffb84d', speed: 88, damage: 21, hp: 1250, r: 66 }
  ];

  const HERO_ECHO_DEFS = [
    { kind: 'ship', character: 'ship', name: 'NOVA ECHO', role: 'RANGED HERO COPY', color: '#6ff6ff', speed: 66, hp: 1850, r: 48 },
    { kind: 'tank', character: 'tank', name: 'AEGIS ECHO', role: 'FORTRESS HERO COPY', color: '#ffb84d', speed: 48, hp: 2400, r: 58 },
    { kind: 'shadow', character: 'shadow', name: 'SHADOW ECHO', role: 'ASSASSIN HERO COPY', color: '#bb86ff', speed: 76, hp: 1650, r: 43 },
    { kind: 'sorcerer', character: 'sorcerer', name: 'SORCERER ECHO', role: 'LIMITLESS HERO COPY', color: '#79a9ff', speed: 57, hp: 1750, r: 49 },
    { kind: 'necromancer', character: 'necromancer', name: 'MONARCH ECHO', role: 'SHADOW ARMY COMMANDER', color: '#7dff9b', speed: 54, hp: 2050, r: 52 },
    { kind: 'fighter', character: 'fighter', name: 'JACKPOT ECHO', role: 'IMMORTAL MELEE BRAWLER', color: '#ff5577', speed: 70, hp: 2350, r: 50 },
    { kind: 'guardian', character: 'guardian', name: 'ASTRAL ECHO', role: 'DUAL-WARRIOR BOSS KILLER', color: '#63e7ff', speed: 74, hp: 1950, r: 47 },
    { kind: 'engineer', character: 'engineer', name: 'IRON ARCHITECT ECHO', role: 'FUTURE WAR COMMANDER', color: '#62e8ff', speed: 52, hp: 2250, r: 54 }
  ];

  const CURSED_KING_BOSS_DEF = { kind:'cursedking', character:'cursedking', name:'CURSED KING', role:'THE KING OF CALAMITY · ADAPTIVE RAID BOSS', color:'#ff243f', speed:82, hp:4300, r:62 };

  // ==========================================================================
  // BOSS RUSH — penyusun daftar 100 lawan.
  //
  // Diacak tiap run, TAPI tidak acak buta: rank menentukan jenis lawan yang boleh
  // muncul, dan sejak Rank A sistem lebih memilih identitas yang SUDAH PERNAH
  // dikalahkan lalu menaikkan evolusinya. Itulah yang membuat boss ke-58 terasa
  // seperti "boss yang dulu gw lawan, tapi sekarang jauh lebih mengerikan" tanpa
  // satu pun skrip khusus — murni dari daftar yang menyusun dirinya sendiri.
  function bossRushShuffle(list, rng) {
    const out = list.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }

  function bossRushBuildRoster(rng = Math.random) {
    const roster = [];
    const legacy = LEGACY_BOSS_DEFS.map(d => ({ source:'legacy', key:d.kind, def:d }));
    const heroes = HERO_ECHO_DEFS.map(d => ({ source:'hero', key:d.kind, def:d }));
    // Identitas yang sudah dipakai, beserta berapa kali — jadi dasar evolusi.
    const seen = new Map();
    const bump = (key) => { const n = (seen.get(key) || 0) + 1; seen.set(key, n); return n; };

    // Kolam kandidat per rank. Bawah = legacy, tengah = campur, atas = hero+fusi.
    const poolFor = (rank) => {
      if (rank === 'F' || rank === 'E') return legacy;
      if (rank === 'D' || rank === 'C') return legacy.concat(heroes.slice(0, 4));
      return heroes.concat(legacy);
    };

    let bag = [];
    let fusionBag = null;
    const draw = (rank) => {
      if (!bag.length) bag = bossRushShuffle(poolFor(rank), rng);
      return bag.pop();
    };

    for (let index = 1; index <= BOSS_RUSH_TOTAL; index++) {
      const band = bossRushRankFor(index);

      // Boss 100 selalu TRUE CURSED KING. Ini satu-satunya slot yang tidak diacak.
      if (index === BOSS_RUSH_TOTAL) {
        roster.push({
          index, rank:band.rank, arche:band.arche, source:'cursedking', key:'cursedking',
          name:'TRUE CURSED KING', role:'FINAL FORM · THE END OF ALL RUNS',
          evolution:3, fusion:null, power:band.power
        });
        continue;
      }

      // Cursed King juga muncul sebagai penanda tiap kelipatan 25 sebelum final,
      // supaya raja itu terasa membayangi seluruh run, bukan muncul tiba-tiba di 100.
      if (index % 25 === 0) {
        const stage = Math.min(2, Math.floor(index / 25) - 1);
        roster.push({
          index, rank:band.rank, arche:'CURSED KING', source:'cursedking', key:'cursedking',
          name:`${BOSS_RUSH_EVOLUTION_PREFIX[stage]}CURSED KING`.trim(),
          role:'THE KING OF CALAMITY', evolution:stage, fusion:null, power:band.power
        });
        bump('cursedking');
        continue;
      }

      // Rank S = wilayah FUSION. Dua identitas HERO digabung jadi satu lawan baru.
      //
      // Kandidatnya WAJIB dari HERO_ECHO_DEFS, bukan kolam campuran. Boss legacy
      // (Void Titan, Abyss Dragon, ...) tidak punya field `character`, sedangkan
      // jalur hero-echo di spawnBoss membaca CHARACTER_DEFS[def.character] — kalau
      // yang terpilih boss legacy, nilainya undefined dan spawn boss CRASH.
      if (band.rank === 'S' && index % 2 === 1 && heroes.length >= 2) {
        // Pasangan BERNAMA diutamakan. Delapan hero menghasilkan 28 kombinasi
        // sementara yang punya nama khusus cuma 10, jadi mengundi bebas membuat
        // mayoritas fusi keluar sebagai gabungan asal ("NOVA ASTRAL") dan justru
        // Iron Guardian / Limitless Calamity — yang bikin fitur ini berkesan —
        // paling jarang muncul. Sisanya baru diundi bebas setelah daftar habis.
        let a = null, b = null;
        if (!fusionBag) fusionBag = bossRushShuffle(BOSS_RUSH_FUSIONS, rng);
        while (fusionBag.length && (!a || !b)) {
          const want = fusionBag.pop();
          a = heroes.find(h => h.def.character === want.pair[0]) || null;
          b = heroes.find(h => h.def.character === want.pair[1]) || null;
        }
        if (!a || !b) {
          const shuffled = bossRushShuffle(heroes, rng);
          a = shuffled[0]; b = shuffled[1];
        }
        const ca = a.def.character, cb = b.def.character;
        if (ca && cb && ca !== cb) {
          const fused = bossRushFusionName(ca, cb);
          roster.push({
            index, rank:band.rank, arche:'FUSION BOSS', source:'fusion',
            key:`fusion:${[ca, cb].sort().join('+')}`,
            name: fused ? fused.name : `${a.def.name.split(' ')[0]} ${b.def.name.split(' ')[0]}`,
            role: fused ? fused.role : 'FUSION BOSS',
            // `base` sengaja diisi pasangan pertama: spawnBoss membangun boss dari
            // situ, lalu identitas fusi ditempelkan di atasnya.
            evolution:1, fusion:[ca, cb], power:band.power, base:a, baseB:b
          });
          bump(a.key);
          continue;
        }
      }

      // Sejak Rank A, utamakan identitas yang SUDAH dikalahkan supaya ia kembali
      // dalam bentuk yang naik tingkat — bukan lawan baru yang belum punya sejarah.
      let pick = null;
      const wantsEvolution = ['A', 'S', 'SS'].includes(band.rank);
      if (wantsEvolution && seen.size) {
        const previously = [...seen.keys()].filter(k => k !== 'cursedking');
        if (previously.length) {
          const key = previously[Math.floor(rng() * previously.length)];
          pick = legacy.concat(heroes).find(c => c.key === key) || null;
        }
      }
      if (!pick) pick = draw(band.rank);
      if (!pick) continue;

      const times = bump(pick.key);
      // Tingkat evolusi = berapa kali identitas ini sudah muncul, dibatasi tabel.
      const stage = Math.min(BOSS_RUSH_EVOLUTION_PREFIX.length - 1, times - 1);
      roster.push({
        index, rank:band.rank, arche:band.arche, source:pick.source, key:pick.key,
        name: `${BOSS_RUSH_EVOLUTION_PREFIX[stage]}${pick.def.name}`.trim(),
        role: pick.def.role, evolution:stage, fusion:null, power:band.power, base:pick
      });
    }
    return roster;
  }

  // Modifier ditarik acak, jumlah slotnya ditentukan rank. Undying & Infinite
  // Domain dikunci ke rank tinggi: keduanya mengubah aturan pertarungan, bukan
  // sekadar menaikkan angka, jadi tidak pantas muncul saat player masih belajar.
  const BOSS_RUSH_LATE_MODIFIERS = new Set(['undying', 'domain']);
  function bossRushPickModifiers(index, rng = Math.random) {
    const band = bossRushRankFor(index);
    if (band.mods <= 0) return [];
    const allowLate = ['A', 'S', 'SS', 'SSS'].includes(band.rank);
    const pool = BOSS_RUSH_MODIFIER_IDS.filter(id => allowLate || !BOSS_RUSH_LATE_MODIFIERS.has(id));
    return bossRushShuffle(pool, rng).slice(0, Math.min(band.mods, pool.length));
  }

  function bossRushActive() { return difficulty === 'bossrush'; }
  function bossRushIndex() { return clamp(game?.wave || 1, 1, BOSS_RUSH_TOTAL); }

  // ==========================================================================
  // Kenapa nomor boss TIDAK boleh dipakai langsung sebagai angka scaling.
  //
  // Kurva boss yang sudah ada (hpScale = 1.23^(n-1), damageScale = 1.095^(n-1),
  // bossApocalypseScale, dan exponentialResistance) dituning untuk SATU BOSS TIAP
  // 5 WAVE — artinya sekitar 16-20 pertemuan sepanjang seluruh run, dengan player
  // yang sempat farming 5 wave kroco di antaranya.
  //
  // Boss Rush punya 100 pertemuan beruntun tanpa farming sama sekali. Memakai
  // nomor mentahnya membuat boss ke-20 sekuat boss terakhir desain lama padahal
  // player baru level ~26. Terukur: SEMUA hero mati di boss 8-20, jadi 80% isi
  // mode-nya tidak pernah terlihat.
  //
  // Jadi nomor boss dipetakan kembali ke rentang yang memang dituning, dan
  // eskalasi khas Boss Rush datang dari pengali RANK (1.0 -> 4.3) yang memang
  // dirancang untuk 100 boss.
  const BOSS_RUSH_SCALE_SPAN = 20;
  function bossRushScaleNumber(index) {
    const i = clamp(index, 1, BOSS_RUSH_TOTAL);
    return 1 + (i - 1) * (BOSS_RUSH_SCALE_SPAN - 1) / (BOSS_RUSH_TOTAL - 1);
  }
  // `late` juga dihitung dari posisi wave SETARA, bukan nomor boss. lateWaveCount
  // mulai menyala di wave 27; kalau nomor boss dipakai mentah, seluruh efek "late
  // game" menyala di boss ke-27 dan menumpuk sampai 73 tingkat di boss ke-100.
  function bossRushLateCount(index) {
    return lateWaveCount(Math.round(bossRushScaleNumber(index) * 5));
  }

  // Jarak antar boss. Nightmare mengetat mendekati endgame (5 -> 4 -> 3 wave)
  // supaya tekanan menuju boss akhir terasa menghimpit; mode lain tetap 5.
  function bossWaveStep(wave = game?.wave || 1) {
    const d = activeDifficulty();
    if (!d.bossTighten) return 5;
    const t = clamp(wave / d.endgameWave, 0, 1);
    return t >= .72 ? 3 : t >= .40 ? 4 : 5;
  }
  // Wave Cursed King HARUS selalu ikut jadi wave boss. Tanpa cek eksplisit ini,
  // jarak boss yang mengetat (5 -> 4 -> 3) bisa meleset dari jadwal king: di
  // nightmare wave 30 tidak habis dibagi 4, jadi Cursed King-nya tidak pernah
  // spawn sama sekali. Sama untuk sulit, yang king-nya di 16/32/48/64.
  function isBossWave(wave) {
    if (wave < 5) return false;
    return isCursedKingWave(wave) || wave % bossWaveStep(wave) === 0;
  }
  // Cursed King sekarang menutup setiap chapter: wave 20/40/60/80/100.
  // Sisanya: hero echo di 10/30/50/70/90, classic boss di kelipatan 5 lainnya.
  // Cursed King menutup tiap chapter, jadi jaraknya = endgame / 5 chapter.
  // nightmare 10/20/30/40/50 · sulit 16/32/48/64/80 · normal 30/60/90/120/150.
  function cursedKingInterval() { return Math.max(4, Math.round(endgameWave() / 5)); }
  function isCursedKingWave(wave) {
    const step = cursedKingInterval();
    return wave >= step && wave % step === 0;
  }
  // Boss akhir mode ini: bentuk kelima, tepat di endgame wave.
  function isFinalBossWave(wave) { return wave === endgameWave(); }
  function isChapterFinale(wave) { return isCursedKingWave(wave); }

  // Chapter juga ikut dipadatkan: 5 chapter selalu habis tepat di endgame wave,
  // jadi nightmare melewati kelima chapter dalam 50 wave dan normal dalam 150.
  function chapterFor(rawWave = game?.wave || 1) {
    const wave = normalizedWave(rawWave);
    // Dicocokkan lewat `start` saja, dipindai dari belakang. Memakai rentang
    // start..end gagal begitu wave setara jadi pecahan: nilai 20.33 tidak masuk
    // chapter 1 (habis di 20) maupun chapter 2 (mulai 21), lalu jatuh ke ENDLESS —
    // di normal itu bikin chapter berkedip OUTBREAK -> ENDLESS -> CORRUPTION.
    for (let i = CHAPTERS.length - 1; i >= 0; i--) {
      if (wave >= CHAPTERS[i].start) return CHAPTERS[i];
    }
    return CHAPTERS[0];
  }
  function chapterIndex(wave = game?.wave || 1) { return chapterFor(wave).id; }

  // Blink Cursed King dulu spam parah: cooldown dasar 4.4/power (turun sampai ~2.1
  // detik), lalu saat Malevolent Shrine dipaksa jadi 0.55 detik — praktis teleport
  // terus-menerus dan mustahil dihindari. Sekarang jaraknya dikunci ke wave saja:
  // 18 detik di wave 20, mengetat linear sampai 3 detik di wave 100, dan tidak
  // pernah lebih cepat dari 3 detik di Endless. Phase dan Shrine TIDAK bisa
  // mempercepatnya lagi — itu bagian yang bikin dia terasa OP.
  function cursedKingBlinkCooldown(wave = game?.wave || 20) {
    // Lewat skala 100 supaya pengetatan 18s -> 3s terjadi sepanjang mode apa pun,
    // bukan cuma di run 100 wave.
    const t = clamp((normalizedWave(wave) - 20) / 80, 0, 1);
    return 18 - t * 15;
  }

  // Bentuk dipilih lewat URUTAN pertemuan, bukan nomor wave mentah. Kalau tetap
  // dicocokkan ke wave 20/40/60/80/100, maka di nightmare (king muncul di
  // 10/20/30/40/50) cuma dua bentuk yang pernah keluar dan The Fallen God tidak
  // pernah terlihat sama sekali.
  function cursedKingForm(wave) {
    const index = Math.round(wave / cursedKingInterval()) - 1;
    if (index >= 0 && index < CURSED_KING_FORMS.length) return CURSED_KING_FORMS[index];
    // Endless: terus melewati Fallen God, makin kuat tapi tetap terkendali.
    const beyond = Math.max(1, index - CURSED_KING_FORMS.length + 2);
    return { wave, power: 1.3 + beyond * .18, title: `THE FALLEN GOD · CYCLE ${beyond + 1}`, role: 'ENDLESS FORM' };
  }

  // Dipanggil sekali saat player melewati batas chapter. Ini titik tunggal di mana
  // dunia berubah — Pass berikutnya menambahkan recolor map, evolusi musuh, dan
  // soundtrack di sini tanpa menyentuh loop utama lagi.
  function enterChapter(chapter) {
    if (!game || game.chapter === chapter.id) return;
    game.chapter = chapter.id;
    game.chapterKey = chapter.key;
    game.chapterPalette = chapter;
    game.chaptersCleared = Math.max(game.chaptersCleared || 0, chapter.id - 1);

    showToast(`CHAPTER ${chapter.id} — ${chapter.name}`);
    flash = Math.max(flash, .55);
    shake = Math.max(shake, 14);
    tone(88, .55, 'sawtooth', .05, -40);
    tone(176, .42, 'triangle', .035, 120);
  }

  // --------------------------------------------------------------------------
  // KURVA MUSUH 4 FASE
  // Tiap fase tumbuh LEBIH LAMBAT dari fase sebelumnya. Ini yang mencegah stat
  // creep: di wave 100 musuh cuma ~74x HP wave 1 (dulu ~462x). Ancaman late
  // game harus datang dari AI, ability, dan counter-build — bukan HP miliaran.
  //
  //   Fase 1 (1-20)    +8.2%/wave   -> w20  ~4.4x   (sengaja pelan: hero harus
  //                                                  terasa jauh lebih cepat)
  //   Fase 2 (21-40)   +5.8%/wave   -> w40  ~13x
  //   Fase 3 (41-60)   +3.5%/wave   -> w60  ~27x
  //   Fase 4 (61-100)  +1.8%/wave   -> w100 ~55x
  //   Endless (101+)   +1.2%/wave   -> grind lambat, run tetap panjang
  // --------------------------------------------------------------------------
  function phaseGrowth(wave, rate, from, to) {
    return Math.pow(rate, Math.max(0, Math.min(wave, to) - from));
  }
  function enemyWaveCurve(rawWave = game?.wave || 1) {
    // Selalu lewat skala 100 supaya tiap mode menempuh perjalanan kekuatan yang
    // sama, hanya dalam jumlah wave yang berbeda.
    const wave = normalizedWave(rawWave);
    return {
      hp: phaseGrowth(wave, 1.082, 1, 20)
        * phaseGrowth(wave, 1.058, 20, 40)
        * phaseGrowth(wave, 1.035, 40, 60)
        * phaseGrowth(wave, 1.018, 60, 100)
        * phaseGrowth(wave, 1.012, 100, 100000),
      damage: phaseGrowth(wave, 1.048, 1, 20)
        * phaseGrowth(wave, 1.040, 20, 40)
        * phaseGrowth(wave, 1.026, 40, 60)
        * phaseGrowth(wave, 1.014, 60, 100)
        * phaseGrowth(wave, 1.008, 100, 100000)
    };
  }

  const MUTATION_POOL = ['armored', 'haste', 'berserk', 'regen', 'volatile', 'phase', 'shielded', 'vampiric'];

  function resize() {
    vw = innerWidth;
    vh = innerHeight;
    dpr = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.floor(vw * dpr);
    canvas.height = Math.floor(vh * dpr);
    canvas.style.width = `${vw}px`;
    canvas.style.height = `${vh}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function rand(min, max) { return min + Math.random() * (max - min); }
  function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }
  function softCap(value, knee = 2, rate = .30, hardCap = Infinity) {
    if (value <= knee) return value;
    return Math.min(hardCap, knee + (value - knee) * rate);
  }
  function effectiveRank(value, knee = 8, rate = .35) {
    return value <= knee ? value : knee + (value - knee) * rate;
  }
  function playerThreatScale() {
    if (!game?.player) return { hp: 1, damage: 1, spawn: 1 };
    const expected = 2 + game.wave * BALANCE.expectedLevelsPerWave;
    const lead = Math.max(0, game.player.level - expected);
    const bossLead = Math.max(0, (game.player.bossKills || 0) - Math.floor(game.wave / 10));
    return {
      hp: 1 + Math.min(.55, lead * .016 + bossLead * .040),
      damage: 1 + Math.min(.30, lead * .008 + bossLead * .022),
      spawn: 1 + Math.min(.28, lead * .008)
    };
  }

  // Hero kompleks memulai run dengan cooldown 100% lebih lama. Seiring level dan wave,
  // multiplier ini turun secara eksponensial hingga skill kembali sangat cepat di late game.
  const SCALING_COOLDOWN_HEROES = new Set(['shadow','sorcerer','necromancer','fighter','guardian','cursedking','engineer']);
  function scalingCooldownMultiplier(p = game?.player) {
    if (!p) return 1;
    // Pengali mode dan Ascended berlaku untuk SEMUA hero, termasuk yang tidak
    // ikut kurva cooldown bertahap (ship, tank) — makanya dihitung di luar guard.
    const modeMult = activeDifficulty().heroCooldown * ascendedCooldownMultiplier(p);
    if (!SCALING_COOLDOWN_HEROES.has(p.character)) return modeMult;
    const levelProgress = Math.max(0, (p.level || 1) - 1) / 42;
    const waveProgress = Math.max(0, normalizedWave(game?.wave || 1) - 1) / 60;
    const masteryProgress = Math.max(0, effectiveRank(p.characterMastery || 0)) / 65;
    const progress = 1 - Math.exp(-(levelProgress + waveProgress + masteryProgress));
    return clamp(1.25 - progress * .57, .68, 1.25) * modeMult;
  }


  // SURVIVAL TENSION 4.0 — attacks require aim in early game. Tracking unlocks
  // gradually after level 7 and reaches full strength only in late game.
  function playerHomingFactor(p = game?.player) {
    if (!p) return 1;
    const level = p.level || 1;
    if (level < 7) return 0;
    const levelPart = clamp((level - 6) / 18, 0, 1);
    const wavePart = clamp(((game?.wave || 1) - 5) / 30, 0, 1);
    return clamp(levelPart * (.72 + wavePart * .28), 0, 1);
  }

  function effectiveShadowDashCooldown(p = game?.player) {
    if (!p || p.character !== 'shadow') return p?.dashCooldown || 1;
    const levelProgress = clamp(((p.level || 1) - 1) / 76, 0, 1);
    const masteryProgress = clamp(effectiveRank(p.characterMastery || 0) / 34, 0, .30);
    const upgradeProgress = clamp((p.upgrades?.dash || 0) / 12, 0, .24);
    const eclipseBonus = p.perfectEclipseTime > 0 ? .10 : 0;
    const progress = clamp(levelProgress + masteryProgress + upgradeProgress + eclipseBonus, 0, 1);
    return Math.max(0, 5 * (1 - progress));
  }

  function xpIntensityMultiplier(level = game?.player?.level || 1) {
    if (level <= 5) return .82;
    if (level <= 7) return .94;
    if (level <= 10) return 1.06;
    return Math.min(1.24, 1.08 + (level - 10) * .004);
  }

  function nextLevelXpNeed(level, current) {
    if (level <= 5) return Math.floor(current * 1.24 + 20);
    if (level <= 7) return Math.floor(current * 1.17 + 17);
    if (level <= 10) return Math.floor(current * 1.105 + 13);
    if (level <= 25) return Math.floor(current * 1.082 + 11);
    if (level <= 45) return Math.floor(current * 1.065 + 9);
    return Math.floor(current * 1.052 + 8);
  }

  function survivalHealingMultiplier(p = game?.player) {
    if (!p) return 1;
    let mult = p.sustainSuppressionTime > 0 ? .55 : 1;
    if ((p.stationaryPressure || 0) > .65) mult *= .55;
    return mult;
  }

  function applyBreakerPressure(enemy) {
    const p = game.player;
    if (!p || !enemy?.breaker) return;
    p.sustainSuppressionTime = Math.max(p.sustainSuppressionTime || 0, 4.2);
    if (p.character === 'fighter') {
      const broken = Math.min(2, p.shieldLayers || 0);
      p.shieldLayers = Math.max(0, (p.shieldLayers || 0) - broken);
      p.shieldLayerTimer = Math.max(p.shieldLayerTimer || 0, p.shieldLayerRegen + 2.4);
      p.fighterCombatTime = 0;
      floatingText(p.x,p.y-42,`BREAKER · -${broken} SHIELD`,'#ffcf66',13);
    } else {
      p.barrier = Math.max(0, (p.barrier || 0) - Math.max(10, p.barrierMax * .28));
      if (p.character === 'sorcerer') { p.mana = Math.max(0,p.mana-p.maxMana*.13); p.infinityActive=false; }
      if (p.character === 'necromancer') p.soul = Math.max(0,p.soul-p.maxSoul*.10);
      if (p.character === 'engineer') p.techEnergy = Math.max(0,p.techEnergy-p.maxTechEnergy*.12);
      if (p.character === 'cursedking') p.curseEnergy = Math.max(0,p.curseEnergy-p.maxCurseEnergy*.10);
      floatingText(p.x,p.y-42,'SUSTAIN DISRUPTED','#ffcf66',13);
    }
    tone(135,.10,'square',.03,-45);
  }

  // Boss wave awal sengaja sangat lunak. Kekuatan baru kembali normal di mid game
  // dan berkembang agresif setelah wave 30 agar late game tetap menjadi ancaman nyata.
  function bossApocalypseScale(bossNumber = 1, late = 0) {
    const wave = bossNumber * 5;
    if (wave <= 10) {
      return {
        hp: .34 + (bossNumber - 1) * .14,
        damage: .26 + (bossNumber - 1) * .12,
        speed: .82 + (bossNumber - 1) * .04
      };
    }
    if (wave <= 30) {
      const t = (wave - 10) / 20;
      return {
        hp: .62 + t * .58,
        damage: .52 + t * .53,
        speed: .92 + t * .16
      };
    }
    // Dulu ini exponential tanpa batas dan menumpuk di ATAS scaling wave, jadi
    // boss late game jadi HP miliaran. Sekarang di-cap: kurva 4 fase yang jadi
    // sumber utama power boss, ini cuma bumper tambahan.
    const lateEncounters = Math.max(0, bossNumber - 6);
    return {
      hp: Math.min(2.60, 1.20 * Math.pow(1.045, lateEncounters)),
      damage: Math.min(1.95, 1.05 * Math.pow(1.032, lateEncounters)),
      speed: Math.min(1.62, 1.08 + lateEncounters * .018 + Math.max(0, late) * .003)
    };
  }

  function necroCoordinationMultiplier(p = game.player) {
    const count = p.necroArmy?.length || 0;
    const overflow = Math.max(0, count - 85);
    return Math.max(.62, 1 / (1 + overflow * .0042));
  }
  function distance(ax, ay, bx, by) { return Math.hypot(ax - bx, ay - by); }
  function angleTo(ax, ay, bx, by) { return Math.atan2(by - ay, bx - ax); }
  function pointSegmentDistance(px,py,x1,y1,x2,y2){
    const dx=x2-x1,dy=y2-y1;
    const len2=dx*dx+dy*dy||1;
    const t=clamp(((px-x1)*dx+(py-y1)*dy)/len2,0,1);
    return distance(px,py,x1+dx*t,y1+dy*t);
  }
  function loadHighScore() {
    try { return Number(localStorage.getItem('neonOutpostHighScore') || 0); }
    catch { return 0; }
  }
  function saveHighScore(value) {
    try { localStorage.setItem('neonOutpostHighScore', String(value)); }
    catch { /* Browser may block storage for local files; game still works. */ }
  }

  // Rekor Boss Rush. Sebelum ini game TIDAK punya meta-progression sama sekali —
  // satu-satunya yang tersimpan adalah satu angka high score. Formatnya JSON
  // supaya bisa tumbuh (title, boss tertinggi, jumlah tamat) tanpa memecah kunci
  // baru tiap kali ada yang ditambahkan.
  const BOSS_RUSH_STORAGE_KEY = 'neonOutpostBossRush';
  function loadBossRushRecord() {
    const empty = { best: 0, titles: [], clears: 0 };
    try {
      const raw = localStorage.getItem(BOSS_RUSH_STORAGE_KEY);
      if (!raw) return empty;
      const parsed = JSON.parse(raw);
      return {
        best: Number(parsed?.best) || 0,
        titles: Array.isArray(parsed?.titles) ? parsed.titles : [],
        clears: Number(parsed?.clears) || 0
      };
    } catch { return empty; }
  }
  function saveBossRushRecord(bestIndex, titleId, cleared = false) {
    try {
      const rec = loadBossRushRecord();
      rec.best = Math.max(rec.best, bestIndex || 0);
      if (titleId && !rec.titles.includes(titleId)) rec.titles.push(titleId);
      if (cleared) rec.clears += 1;
      localStorage.setItem(BOSS_RUSH_STORAGE_KEY, JSON.stringify(rec));
    } catch { /* penyimpanan diblokir: run tetap jalan, cuma tidak tercatat. */ }
  }
  function bossRushHighestTitle() {
    const rec = loadBossRushRecord();
    for (let i = BOSS_RUSH_TITLES.length - 1; i >= 0; i--) {
      if (rec.titles.includes(BOSS_RUSH_TITLES[i].id)) return BOSS_RUSH_TITLES[i];
    }
    return null;
  }
  function formatTime(seconds) {
    const s = Math.max(0, Math.floor(seconds));
    return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  }


  function lateWaveCount(wave = game?.wave || 1) {
    return Math.max(0, wave - 26);
  }

  // Seberapa besar kepadatan wave ini dinaikkan dibanding kurva aslinya. Dipakai
  // untuk menormalkan pendapatan XP supaya menambah jumlah musuh tidak otomatis
  // mempercepat leveling.
  function enemyDensityFactor(wave = game?.wave || 1) {
    // XP yang benar-benar masuk tidak naik selurus kepadatan: yang membatasi adalah
    // laju bunuh player, bukan kapasitas spawn. Terukur, kompensasi penuh (membagi
    // XP dengan faktor kepadatan mentah) justru bikin leveling terlalu lambat.
    // Terukur, divisor ini lever yang buruk: menaikkannya 1.40 -> 1.78 cuma
    // menggeser leveling 2.07 -> 1.91 (masih di dalam noise), tapi jelas
    // memperlambat bunuh boss sampai wave boss mandek ~5 menit. Jadi ditahan di
    // 1.50: cukup mengimbangi XP dari kepadatan baru tanpa melumpuhkan damage.
    if (wave <= 15) return 1.50;
    if (wave <= 20) return 1.50 - (wave - 15) * (0.18 / 5);
    return 1.32;
  }

  // Kepadatan musuh. Kurva dasarnya dipertahankan (bentuk naiknya sudah pas), tapi
  // seluruhnya dikalikan DENSITY_SCALE. Late game dulu mentok di 118 — praktis
  // sama dengan wave 15, jadi dari wave 21 ke atas jumlah musuh berhenti tumbuh
  // sama sekali. Sekarang tetap merangkak naik sampai plafon wave ~44.
  const DENSITY_SCALE = 2.25;
  // Plafon mutlak, dipagari demi perf: normal (density 1.34) kalau dibiarkan
  // mencapai 301 musuh sekaligus. Biaya update masih murah, tapi biaya GAMBAR
  // sebanyak itu belum pernah terukur di browser asli.
  const ENEMY_CAP_CEILING = 260;
  function enemyCapForWave(rawWave = game?.wave || 1) {
    // Bentuk kurva mengikuti wave setara, jadi mode pendek tidak berhenti tumbuh
    // di tengah jalan; lalu dikali `density` mode (normal paling ramai).
    const wave = normalizedWave(rawWave);
    let base;
    if (wave <= 3) base = 16 + wave * 3;
    else if (wave <= 6) base = 25 + (wave - 3) * 4;
    else if (wave <= 10) base = 37 + (wave - 6) * 5;
    else if (wave <= 15) base = 57 + (wave - 10) * 2.2;
    else if (wave <= 20) base = 68 + (wave - 15) * 1.6;
    else base = Math.min(100, 76 + (wave - 20) * 1);
    // Plafon mutlak: normal (density 1.34) kalau dibiarkan mencapai 301 musuh
    // sekaligus. Biaya update masih murah, tapi biaya GAMBAR sebanyak itu belum
    // pernah terukur di browser asli — jadi dipagari sampai ada bukti.
    const swarm = (game?.swarmTime || 0) > 0 ? SWARM_POTION_MULTIPLIER : 1;
    // Plafon perf tetap dihormati walau Swarm Potion aktif.
    return Math.min(ENEMY_CAP_CEILING * swarm,
      Math.floor(base * DENSITY_SCALE * activeDifficulty().density * swarm));
  }

  // Dengan kepadatan 2.25x, kroco menyerap damage yang dulu masuk ke boss. Terukur
  // langsung dari state game: wave 15 dengan 45 kroco -> boss turun 3.63% HP/detik;
  // wave 30 dengan 192 kroco -> 0.02% HP/detik, praktis tidak pernah mati.
  //
  // Kroco tidak dihapus (boss memang harus muncul bareng kroco, bukan di arena
  // kosong) — hanya plafonnya yang diturunkan selama boss hidup, jadi yang terjauh
  // dari player yang dilepas.
  //
  // Catatan: patokannya `game.boss`, BUKAN `game.bossMode`. bossMode tetap false
  // selama boss biasa hidup, jadi memakainya membuat batas ini tidak pernah aktif.
  // Arena boss: saat boss muncul, kroco di dalam radius ini disapu supaya
  // pertarungan dimulai bersih dan boss benar-benar jadi pusat perhatian.
  const BOSS_ARENA_RADIUS_BASE = 780;
  // Radius ikut menyusut bersama dunia. Di peta Boss Rush (2600x1800), radius 780
  // mentah menutupi hampir seluruh peta — arenanya berhenti berarti "sekitar boss"
  // dan mulai berarti "semuanya".
  function bossArenaRadius() { return BOSS_ARENA_RADIUS_BASE * worldScale; }
  function clearTrashForBossArena(boss) {
    if (!game || !boss) return;
    let cleared = 0;
    for (const e of game.enemies) {
      if (e.dead || e === boss || e.type === 'boss') continue;
      if (distance(e.x, e.y, boss.x, boss.y) > bossArenaRadius()) continue;
      // Ditandai mati langsung, BUKAN lewat killEnemy: kroco sapuan ini tidak
      // boleh memberi XP, orb, drop item, atau memicu on-kill apa pun — kalau iya,
      // tiap kemunculan boss berubah jadi panen gratis.
      e.dead = true;
      cleared++;
      if (cleared <= 40) burst(e.x, e.y, '#ff8aa2', 6, 150, 2.5);
    }
    if (cleared > 0) {
      addRingEffect(boss.x, boss.y, bossArenaRadius(), '#ff4d6d', .55, 12);
      showToast(`ARENA BOSS · ${cleared} MUSUH TERSAPU`);
      shake = Math.max(shake, 14);
      flash = Math.max(flash, .40);
      tone(60, .7, 'sawtooth', .06, 420);
    }
  }

  const BOSS_DENSITY_RELIEF = .45;
  function activeEnemyCap(wave = game?.wave || 1) {
    const cap = enemyCapForWave(wave);
    return (game?.boss && !game.boss.dead) ? Math.floor(cap * BOSS_DENSITY_RELIEF) : cap;
  }

  function applyLateWaveAscension(wave) {
    if (!game || wave <= 26) return;
    const p = game.player;
    game.lateAscensionWave ||= 26;
    while (game.lateAscensionWave < wave) {
      game.lateAscensionWave++;
      const current = game.lateAscensionWave;
      const breakthrough = current % 5 === 0;
      const weakClass = p.character === 'ship' || p.character === 'tank';

      // Catch-up kecil, bukan exponential free win.
      // PHASE-AWARE: makin jauh chapter-nya, makin sedikit damage gratis yang
      // dikasih. Di Ch4-5 pertumbuhan hampir seluruhnya utility (crit, cooldown,
      // survivability) supaya angka tidak rusak persis seperti kekhawatiran desain.
      const chapter = chapterIndex(current);
      const damageFade = chapter <= 2 ? 1 : chapter === 3 ? .60 : chapter === 4 ? .32 : .18;
      const amp = (breakthrough ? (weakClass ? .075 : .045) : (weakClass ? .026 : .014)) * damageFade;

      p.damageAmp *= 1 + amp;
      p.skillPower *= 1 + (breakthrough ? .035 : .010) * damageFade;
      p.maxHp *= breakthrough ? 1.032 : 1.012;
      p.hp = Math.min(p.maxHp, p.hp + p.maxHp * (breakthrough ? .14 : .055));
      p.armor = Math.min(.62, p.armor + (breakthrough ? .006 : .002));
      p.regen += Math.max(.012, p.maxHp * .000045);
      // xpGain di-cap: dulu compounding tiap wave selamanya.
      p.xpGain = Math.min(1.85, p.xpGain * (breakthrough ? 1.018 : 1.005));

      // Utility murni menggantikan damage di late chapter.
      if (chapter >= 3) {
        p.cooldownReduction = Math.min(.34, (p.cooldownReduction || 0) + (breakthrough ? .006 : .0018));
        p.crit = Math.min(.42, p.crit + (breakthrough ? .004 : .0012));
        if (breakthrough) p.speed *= 1.004;
      }

      if (p.character !== 'fighter') {
        p.barrierMax += Math.max(3, p.maxHp * (breakthrough ? .018 : .007));
        p.barrier = Math.min(p.barrierMax + p.maxHp * .10, p.barrier + Math.max(4, p.maxHp * (breakthrough ? .045 : .018)));
      }

      if (p.character === 'engineer') {
        p.maxTechEnergy += breakthrough ? 6 : 2;
        p.techEnergy = Math.min(p.maxTechEnergy, p.techEnergy + (breakthrough ? 18 : 6));
        p.constructionCharge = Math.min(100, p.constructionCharge + (breakthrough ? 20 : 7));
      } else if (p.character === 'ship') {
        p.fireRate = Math.max(.075, p.fireRate * (breakthrough ? .975 : .992));
        if (breakthrough && current % 10 === 0) p.pierce += 1;
      } else if (p.character === 'tank') {
        p.damageCap = Math.max(.18, p.damageCap - (breakthrough ? .006 : .0015));
        p.barrierRegen += breakthrough ? .20 : .06;
      } else if (p.character === 'shadow') {
        p.dashCooldown = Math.max(.45, p.dashCooldown - (breakthrough ? .035 : .010));
        p.bladeDamage *= breakthrough ? 1.04 : 1.012;
        p.shurikenDamage *= breakthrough ? 1.04 : 1.012;
      } else if (p.character === 'sorcerer') {
        p.maxMana += breakthrough ? 8 : 3;
        p.mana = Math.min(p.maxMana, p.mana + (breakthrough ? 18 : 7));
        p.manaRegen += breakthrough ? .14 : .045;
      } else if (p.character === 'necromancer') {
        p.maxSoul += breakthrough ? 8 : 3;
        p.soul = Math.min(p.maxSoul, p.soul + (breakthrough ? 18 : 7));
        p.armyDamageAmp *= breakthrough ? 1.035 : 1.012;
        p.armyHpAmp *= breakthrough ? 1.045 : 1.015;
      } else if (p.character === 'fighter') {
        p.shieldLayerRegen = Math.max(1.8, p.shieldLayerRegen * (breakthrough ? .96 : .992));
        if (breakthrough && p.maxShieldLayers < 8) p.maxShieldLayers++;
        p.shieldLayers = Math.min(p.maxShieldLayers, p.shieldLayers + (breakthrough ? 1 : 0));
      } else if (p.character === 'guardian') {
        p.syncCap += breakthrough ? 4 : 1;
        p.sync = Math.min(p.syncCap, p.sync + (breakthrough ? 14 : 4));
      } else if (p.character === 'cursedking') {
        p.maxCurseEnergy += breakthrough ? 5 : 2;
        p.curseEnergy = Math.min(p.maxCurseEnergy, p.curseEnergy + (breakthrough ? 14 : 5));
      }

      if (breakthrough) {
        showToast(`SURVIVAL BREAKTHROUGH · WAVE ${current}`);
        tone(540, .16, 'triangle', .035, 360);
      }
    }
  }

  function cleanupLateGameEntities() {
    if (!game) return;
    const p = game.player;
    const cap = activeEnemyCap();
    const regular = game.enemies.filter(e => !e.dead && e.type !== 'boss');
    if (regular.length > cap) {
      regular.sort((a,b) => distance(b.x,b.y,p.x,p.y) - distance(a.x,a.y,p.x,p.y));
      for (let i = 0; i < regular.length - cap; i++) regular[i].dead = true;
    }
    if (game.particles.length > 700) game.particles.splice(0, game.particles.length - 700);
    if (game.effects.length > 360) game.effects.splice(0, game.effects.length - 360);
    if (game.texts.length > 260) game.texts.splice(0, game.texts.length - 260);
    // Soul Legion dibatasi 100. Jika data lama melebihi cap, unit normal terlemah dilepas lebih dahulu.
    if(p.character==='necromancer'&&p.necroArmy?.length>necroArmyCap(p)){
      p.necroArmy.sort((a,b)=>(b.bossShadow||b.commander?1:0)-(a.bossShadow||a.commander?1:0)||(b.rank||0)-(a.rank||0)||(b.maxHp||0)-(a.maxHp||0));
      p.necroArmy.length=necroArmyCap(p);
    }
    const bulletCap = p.character === 'necromancer' ? 1150 : 1300;
    if (game.bullets.length > bulletCap) game.bullets.splice(0, game.bullets.length - bulletCap);
    if (game.corpses?.length > 260) {
      const overflowCorpses = game.corpses.splice(0, game.corpses.length - 260);
      if (p.character === 'necromancer') absorbCorpsesIntoLegion(overflowCorpses, .35, true);
    }

    // XP is never deleted just because the screen is busy: excess orbs are auto-collected.
    if (game.orbs.length > 140) {
      const overflow = game.orbs.splice(0, game.orbs.length - 140);
      const value = overflow.reduce((sum, orb) => sum + (orb.value || 0), 0);
      if (value > 0) gainXp(value);
    }
  }


  function seededRandom(seed = 123456789) {
    let value = seed >>> 0;
    return () => {
      value = (value * 1664525 + 1013904223) >>> 0;
      return value / 4294967296;
    };
  }

  function createLandmarks() {
    // Empat landmark non-outpost memakai koordinat absolut hasil tuning dunia
    // 5200x3600. Di peta yang diperkecil, koordinat mentahnya jatuh DI LUAR dunia:
    // penanda minimap tergambar di luar kotaknya dan garis penghubung di lantai
    // menunjuk ke tempat yang tidak bisa didatangi. Diskalakan bersama WORLD.
    const s = worldScale;
    return [
      { id: 'outpost', name: 'CORE OUTPOST', x: WORLD.width / 2, y: WORLD.height / 2, r: 155, color: '#6ff6ff', discovered: true },
      { id: 'crystal', name: 'CRYSTAL FROSTLAND', x: 720 * s, y: 650 * s, r: 135 * s, color: '#9f8cff', discovered: false },
      { id: 'archive', name: 'PHANTOM ARCHIVE', x: 4480 * s, y: 650 * s, r: 140 * s, color: '#ff6fb2', discovered: false },
      { id: 'relay', name: 'RELAY HUNTING GROUND', x: 760 * s, y: 2960 * s, r: 130 * s, color: '#ffb84d', discovered: false },
      { id: 'scar', name: 'TITAN SCAR', x: 4440 * s, y: 2940 * s, r: 165 * s, color: '#ff4d6d', discovered: false }
    ];
  }

  function createDecorations() {
    const rng = seededRandom(73913);
    const items = [];
    for (let i = 0; i < 190; i++) {
      items.push({
        x: 85 + rng() * (WORLD.width - 170),
        y: 85 + rng() * (WORLD.height - 170),
        r: 4 + rng() * 14,
        type: rng() < 0.24 ? 'crystal' : rng() < 0.50 ? 'wreck' : 'rock',
        rot: rng() * TAU,
        alpha: 0.22 + rng() * 0.35
      });
    }
    return items;
  }

  function pointerToWorld() {
    if (!game?.camera) return { x: pointer.x, y: pointer.y };
    return {
      x: game.camera.x + pointer.x - vw / 2,
      y: game.camera.y + pointer.y - vh / 2
    };
  }

  function updateCamera(dt, immediate = false) {
    if (!game) return;
    const halfW = Math.min(vw / 2, WORLD.width / 2);
    const halfH = Math.min(vh / 2, WORLD.height / 2);
    const targetX = clamp(game.player.x, halfW, WORLD.width - halfW);
    const targetY = clamp(game.player.y, halfH, WORLD.height - halfH);
    if (immediate) {
      game.camera.x = targetX;
      game.camera.y = targetY;
      return;
    }
    const follow = Math.min(1, dt * 7.5);
    game.camera.x += (targetX - game.camera.x) * follow;
    game.camera.y += (targetY - game.camera.y) * follow;
  }

  function spawnPointAroundPlayer(minDistance = 620, maxDistance = 940) {
    const p = game.player;
    for (let tries = 0; tries < 12; tries++) {
      const a = Math.random() * TAU;
      const d = rand(minDistance, maxDistance);
      const x = clamp(p.x + Math.cos(a) * d, WORLD.padding, WORLD.width - WORLD.padding);
      const y = clamp(p.y + Math.sin(a) * d, WORLD.padding, WORLD.height - WORLD.padding);
      if (distance(x, y, p.x, p.y) > minDistance * 0.72) return { x, y };
    }
    return {
      x: clamp(p.x + rand(-maxDistance, maxDistance), WORLD.padding, WORLD.width - WORLD.padding),
      y: clamp(p.y + rand(-maxDistance, maxDistance), WORLD.padding, WORLD.height - WORLD.padding)
    };
  }

  function currentSectorName() {
    return getRegionAt(game.player.x, game.player.y).name;
  }

  function updateExploration() {
    const region = getRegionAt(game.player.x, game.player.y);
    if (region.id !== game.currentRegionId) {
      game.currentRegionId = region.id;
      const firstVisit = !game.discoveredRegions[region.id];
      game.discoveredRegions[region.id] = true;
      if (firstVisit) game.score += 180;
      showToast(`${region.name} — THREAT ×${region.threat.toFixed(2)}${firstVisit ? ' +180' : ''}`);
      tone(420, 0.16, 'triangle', 0.03, 280);
    }
    for (const landmark of game.landmarks) {
      if (landmark.discovered) continue;
      if (distance(game.player.x, game.player.y, landmark.x, landmark.y) < landmark.r + 105) {
        landmark.discovered = true;
        game.score += 150;
        showToast(`WILAYAH DITEMUKAN: ${landmark.name} +150`);
        tone(460, 0.16, 'triangle', 0.035, 360);
      }
    }
  }

  function createGame() {
    const diff = DIFFICULTIES[difficulty];
    const character = CHARACTER_DEFS[selectedCharacter];
    const skills = {};
    const startingUpgrades = Object.create(null);
    for (const [id, def] of Object.entries(SKILL_SETS[selectedCharacter])) {
      // Necromancer memulai run dengan ARISE (Q) sudah terbuka. Tanpa pasukan ia
      // benar-benar tidak punya apa-apa, dan sejak tiap unit cuma 10% kekuatan,
      // menunggu milestone level 3 membuat early game-nya kosong.
      const startsUnlocked = selectedCharacter === 'necromancer' && id === 'nova';
      skills[id] = {
        unlocked: startsUnlocked, level: startsUnlocked ? 1 : 0,
        timer: 0, cooldown: def.baseCooldown
      };
    }
    const player = {
      character: selectedCharacter,
      characterName: character.name,
      aimMode: 'auto',
      autoAttack: false,
      characterColor: character.color,
      x: WORLD.width / 2, y: WORLD.height / 2, r: character.r,
      speed: character.speed,
      // HP dasar ikut mode: normal jauh lebih tahan, nightmare lebih rapuh.
      hp: Math.round(character.hp * activeDifficulty().heroHp),
      maxHp: Math.round(character.hp * activeDifficulty().heroHp),
      ascended: false, ascendedWave: 0,
      damage: character.damage,
      damageAmp: 1,
      fireRate: character.fireRate,
      bulletSpeed: character.bulletSpeed,
      bulletLife: character.bulletLife,
      projectiles: character.projectiles,
      spread: character.spread,
      pierce: character.pierce,
      magnet: character.magnet,
      level: 1,
      xp: 0,
      xpNeed: 110,
      xpGain: .92,
      xpBoostMultiplier: 1,
      xpBoostTimer: 0,
      orbMagnetTime: 0,
      shootTimer: 0,
      invuln: 0,
      regen: character.regen,
      healingAmp: 1,
      crit: character.crit,
      critDamage: character.critDamage,
      armor: character.armor,
      dodge: character.dodge,
      damageCap: character.damageCap,
      dashCooldown: character.dashCooldown,
      dashTimer: 0,
      dashDuration: 0,
      dashAngle: 0,
      dashPower: character.dashPower,
      orbit: character.orbit,
      explosion: character.explosion,
      lifesteal: character.lifesteal,
      chain: character.chain,
      homing: character.homing,
      frost: 0,
      execute: 0,
      barrier: character.barrier,
      barrierMax: character.barrier,
      barrierRegen: character.barrierRegen,
      barrierDelay: 0,
      rockets: character.rockets,
      rocketTimer: 0.7,
      soulHarvest: 0,
      soulPower: 0,
      thorns: character.thorns,
      ascension: 0,
      omegaCore: 0,
      skillPower: 1,
      cooldownReduction: 0,
      overheal: 0,
      characterMastery: 0,
      explosiveShots: 0,
      toughness: 0,
      nextNovaDashShot: false,
      immortalLevel: 0,
      reviveTimer: 0,
      reviveCooldown: character.reviveCooldown,
      reviveCount: 0,
      combo: 0,
      comboPeak: 0,
      comboTimer: 0,
      overdriveTime: 0,
      fortressTime: 0,
      bulwarkTime: 0,
      passivePulseTimer: 0.5,
      tempestTime: 0,
      tempestTimer: 0,
      enemySlow: 0,
      stationaryPressure: 0, sustainSuppressionTime: 0, breakerSpawnTimer: 8,
      fighterCombatTime: 0, counterCharges: 0,
      debuffSlowTimer: 0,
      debuffSlowAmount: 0,
      vx: 0, vy: 0,
      aura: 0, auraTimer: 0,
      axes: 0, shockRing: 0, shockTimer: 0,
      // Shadow systems
      stance: 'auto', bladeRange: 95, bladeArc: 1.28,
      // Shadow Blade is intentionally lethal during the opening waves.
      // It follows Shadow's manually configured damage instead of staying stuck at 11.
      bladeDamage: character.id === 'shadow' ? Math.max(26, character.damage * 0.72) : 11,
      shurikenDamage: character.id === 'shadow' ? Math.max(16, character.damage * 0.42) : 7, bladeDiscipline: 0, shurikenTechnique: 0, markMastery: 0,
      silentRecovery: 0, afterimage: 0, afterimageTimer: 0, executionRhythm: 0,
      sequenceStep: 0, sequenceTimer: 0, rhythmTime: 0, postDashTimer: 0,
      nextShurikenCritical: false,
      shadowClones: [], shadowReturnCursor: 0, shadowCloneSerial: 0,
      shadowShurikenTime: 0, shadowShurikenTick: 0, shadowDecoyTime: 0,
      shadowEnergy: 0, shadowEnergyMax: 100, perfectEclipseTime: 0,
      voidstepTime: 0, ascensionTime: 0, relay: null, dashHits: new WeakSet(),
      // Sorcerer systems
      mana: character.mana || 0, maxMana: character.mana || 0, manaRegen: character.manaRegen || 0,
      sixEyes: 0, infinityActive: false, infinityLevel: 0, infinityMastery: 0, infinityContactTime: 0,
      manaBreak: 0, freeInfinityTime: 0, infinityOverloadTime: 0,
      blueOrbitTime: 0, blueOrbitTick: 0, bluePhase: 'idle', bluePhaseTime: 0,
      blueAnchorX: 0, blueAnchorY: 0, blueAnchorDuration: 0, blueAnchorMax: 0, blueAnchorLocked: false, redModeTime: 0,
      redRecovery: 0, redRecoveryCap: 0, redRecoveryTimer: 0, basicCycle: 0,
      purpleChannel: 0, purpleAim: 0, purpleAiming: false, purpleReady: false,
      purpleInputLock: false, purpleHoldActive: false, purpleHoldTime: 0, purpleHoldTriggered: false,
      domainUnlocked: false, domainLevel: 0,
      domainCooldown: 0, domainBaseCooldown: 75, domainBurnout: 0, domainFieldId: 0,
      domainFreePurple: false, domainOverclockTime: 0,
      cursedReservoir: 0, reversalTechnique: 0, spatialCompression: 0,
      convergence: 0, limitlessCycle: 0, limitlessBody: 0, hunterProjectile: 0, limitlessStep: 0, limitlessTimer: 0,
      sixEyesCharge: 0, sixEyesFocusCount: 0, blueCaptured: new WeakSet(),
      cursedGuardPulse: 0, redGuardTime: 0, purpleGuardTime: 0,
      // Necromancer systems
      soul: character.soul || 0, maxSoul: character.maxSoul || 0, soulRegen: character.soulRegen || 0,
      necroArmy: [], armyMode: 'guard', armyCap: 150, armySerial: 0, necroThreat: null, necroThreatTime: 0,
      necromancy: 0, armyCapacity: 0, shadowEvolution: 0, soulFurnace: 0, graveWard: 0, monarchCommand: 0,
      monarchUnlocked: false, monarchLevel: 0, monarchCooldown: 0, monarchBaseCooldown: 95, monarchTime: 0,
      armyDamageAmp: .50, armyHpAmp: .50, armyAttackSpeed: 1, armyHealingAmp: 1, armyMoveSpeedAmp: 1, armyKills: 0,
      legionLevel: 1, legionXp: 0, legionXpNeed: 12, legionSoulsAbsorbed: 0, legionTrainingPower: 0,
      // Invincible Fighter systems
      brawlerCombo: 0, blackFlashMastery: 0, blackFlashPrimed: 0,
      shieldLayers: character.id === 'fighter' ? 2 : 0,
      maxShieldLayers: character.id === 'fighter' ? 2 : 0,
      shieldLayerRegen: 8, shieldLayerTimer: 8, shieldRegenBoostTime: 0,
      counterGuardTime: 0, counterHitCooldown: 0, jackpotTime: 0,
      blackFlashRushTime: 0, blackFlashRushTick: 0,
      magneticCore: 0, reinforcedShield: 0, jackpotFever: 0,
      berserkerSpirit: 0, neverGiveUp: 0, neverGiveUpStacks: 0,
      lastStandUnlocked: false, lastStandLevel: 0, lastStandCooldown: 0,
      lastStandBaseCooldown: 110, lastStandTime: 0, lastStandAbsorbed: 0,
      lastStandStoredLayers: 0,
      // Astral Guardian systems
      guardianX: WORLD.width / 2 - 38, guardianY: WORLD.height / 2 + 24,
      guardianAngle: 0, guardianScale: 1, guardianAttackTimer: 0,
      sync: 0, syncCap: 100, syncGrace: 0,
      barrageMastery: 0, guardianDash: 0, astralForce: 0,
      synchronizationMastery: 0, manifestation: 0,
      barrageHits: 0, barrageTick: 0, guardianLeapTime: 0,
      guardianLeapTargetX: WORLD.width / 2, guardianLeapTargetY: WORLD.height / 2,
      guardianManifestTime: 0, guardianDetachedTime: 0,
      astralUnlocked: false, astralLevel: 0, astralCooldown: 0,
      astralBaseCooldown: 100, astralOverdriveTime: 0, timeStopTime: 0,
      guardianTarget: null, guardianHitSet: new WeakSet(), guardianBarrageTarget: null,
      guardianAegisTime: 0, astralPulseTimer: 0, guardianKillHealing: 0,
      // Cursed King systems
      curseEnergy: 72, maxCurseEnergy: 130, curseCombatTimer: 0,
      trueKingTime: 0, trueKingBaseDuration: 5.5, cursedBasicCycle: 0,
      cursedSequenceStep: 0, cursedSequenceTimer: 0, curseFullShown: false,
      worldChantTime: 0, worldChantReadyTime: 0, worldChantLevel: 0, worldChantAngle: 0,
      dismantleGridSerial: 0, furnaceSerial: 0,
      endlessSlashes: 0, curseEnergyMastery: 0, divineFlameMastery: 0,
      shrineMastery: 0, kingsBody: 0, shrineUnlocked: false, shrineLevel: 0,
      shrineCooldown: 0, shrineBaseCooldown: 70.4, shrineTime: 0, shrineTick: 0,
      curseMarkExplosions: 0, cursedDashHits: new WeakSet(),
      cursedDashCleaveReady: false,
      divineFlameTime: 0, divineFlameLevel: 0,
      // Engineer systems
      techEnergy: character.techEnergy || 0, maxTechEnergy: character.maxTechEnergy || 0, constructionCharge: 0,
      turrets: [], drones: [], satellites: [], blueprints: [], nanoCore: null, warFactories: [],
      vehicle: null, vehicleActive: false, engineerSerial: 0, engineerRepairPulse: 0, engineerReplicationTimer: 10,
      nanoForgeCooldown: 0, nanoForgeBaseCooldown: 28, warFactoryCooldown: 0, warFactoryBaseCooldown: 42,
      genesisUnlocked: false, genesisLevel: 0, genesisCooldown: 0, genesisBaseCooldown: 90, genesisTime: 0,
      omegaIndustryTime: 0, omegaIndustryTriggered: false, techReactor: 0, factoryExpansion: 0, droneNetwork: 0,
      heavyIndustry: 0, satelliteArray: 0, quantumAI: 0, nanoSwarm: 0, hyperProduction: 0, omegaProtocol: 0,
      skills,
      upgrades: startingUpgrades
    };

    return {
      diff,
      player,
      bullets: [],
      enemies: [],
      particles: [],
      orbs: [],
      pickups: [],
      swarmTime: 0,          // sisa durasi Swarm Potion
      texts: [],
      hazards: [],
      fields: [],
      effects: [],
      corpses: [],
      time: 0,
      wave: 1,
      waveTime: 0,
      nextWave: 28,
      chapter: 1,
      chapterKey: CHAPTERS[0].key,
      chapterPalette: CHAPTERS[0],
      chaptersCleared: 0,
      spawnTimer: 0.25,
      score: 0,
      kills: 0,
      bossKills: 0,
      highScore: loadHighScore(),
      boss: null,
      bossMode: false,
      bossCooldown: 0,
      bossArena: null,
      lateAscensionWave: 26,
      cleanupTimer: 1,
      bossWavesSpawned: Object.create(null),
      camera: { x: player.x, y: player.y },
      landmarks: createLandmarks(),
      decorations: createDecorations(),
      pendingLevels: 0,
      pendingSkillRewards: 0,
      pendingSkillMilestones: [],
      pendingBossRewards: 0,
      rewardMode: 'level',
      autoUpgrade: false,
      currentUpgradeChoices: [],
      currentRegionId: 'core',
      discoveredRegions: { core: true },
      stars: Array.from({ length: 95 }, () => ({
        x: Math.random() * vw,
        y: Math.random() * vh,
        size: rand(0.4, 1.8),
        speed: rand(4, 16),
        alpha: rand(0.18, 0.75)
      }))
    };
  }

  function updateSkillLabels() {
    const characterId=state==='menu'?selectedCharacter:(game?.player?.character||selectedCharacter);
    const set=SKILL_SETS[characterId];
    const slots={nova:[ui.skillQ,ui.mobileSkillQ],singularity:[ui.skillE,ui.mobileSkillE],overdrive:[ui.skillF,ui.mobileSkillF],tempest:[ui.skillC,ui.mobileSkillC]};
    for(const [name,[desktop,mobile]] of Object.entries(slots)){
      const def=set[name];desktop.querySelector('.skill-key').textContent=def.key;desktop.querySelector('.skill-name').textContent=def.label;mobile.setAttribute('aria-label',def.label);if(state==='menu')mobile.textContent=def.key;
    }
    const sorcerer=characterId==='sorcerer';
    const necromancer=characterId==='necromancer';
    const fighter=characterId==='fighter';
    const guardian=characterId==='guardian';
    const cursedking=characterId==='cursedking';
    const engineer=characterId==='engineer';
    const hasUltimate=sorcerer||necromancer||fighter||guardian||cursedking||engineer;
    ui.skillV.classList.toggle('hidden',!hasUltimate);ui.mobileSkillV.classList.toggle('hidden',!hasUltimate);
    const ultimateLabel=necromancer?'SHADOW MONARCH':fighter?'LAST STAND':guardian?'ASTRAL OVERDRIVE':cursedking?'MALEVOLENT SHRINE':engineer?'GENESIS PROTOCOL':'INFINITE VOID';
    ui.skillV.querySelector('.skill-name').textContent=ultimateLabel;
    ui.mobileSkillV.setAttribute('aria-label',ultimateLabel);
    ui.skillR?.classList.toggle('hidden',!engineer);
    ui.skillT?.classList.toggle('hidden',!engineer);
    ui.mobileSkillR?.classList.toggle('hidden',!engineer);
    ui.mobileSkillT?.classList.toggle('hidden',!engineer);
    ui.skillHud?.classList.toggle('engineer-layout',engineer);
    ui.manaRow.classList.toggle('hidden',!(sorcerer||necromancer||cursedking||engineer));
    if(ui.resourceLabel)ui.resourceLabel.textContent=necromancer?'SOUL':cursedking?'CURSE':engineer?'TECH':'MANA';
    ui.mobileMode.classList.add('hidden');
    ui.modeRow.classList.remove('hidden');
    document.body.dataset.character=characterId;
    if(ui.characterText)ui.characterText.textContent=CHARACTER_DEFS[characterId].name;
    if(ui.characterHudText)ui.characterHudText.textContent=CHARACTER_DEFS[characterId].name;
  }

  function updateAimModeUI() {
    const mode = game?.player?.aimMode || 'auto';
    const auto = mode === 'auto';
    if (ui.aimModeButton) {
      ui.aimModeButton.classList.toggle('auto', auto);
      ui.aimModeButton.classList.toggle('manual', !auto);
      ui.aimModeButton.setAttribute('aria-pressed', String(auto));
      ui.aimModeButton.title = `Tekan X untuk ganti aim mode — ${auto ? 'AUTO AIM' : 'MANUAL AIM'}`;
    }
    if (ui.aimModeLabel) ui.aimModeLabel.textContent = auto ? 'AUTO AIM' : 'MANUAL AIM';
  }

  function toggleAimMode() {
    if (state !== 'playing' || !game?.player) return;
    const p = game.player;

    // Aim Shadow tetap dikunci ke auto: kursor dipakai untuk mengarahkan dash
    // (klik kanan), jadi shuriken yang mencari target sendiri. Yang berubah, auto
    // attack tidak lagi dipaksa — klik kiri sekarang melempar shuriken manual.
    if(p.character==='shadow'){
      p.aimMode='auto';
      updateAimModeUI();
      updateAutoAttackUI();
      showToast('SHADOW · AUTO AIM · KLIK KIRI DASH · Z UNTUK IDLE/SERANG');
      tone(430,.08,'triangle',.025,140);
      return;
    }

    if (p.autoAttack) {
      p.autoAttack = false;
      updateAutoAttackUI();
    }
    p.aimMode = p.aimMode === 'auto' ? 'manual' : 'auto';
    updateAimModeUI();
    showToast(p.aimMode === 'auto' ? 'AUTO AIM AKTIF' : 'MANUAL AIM AKTIF');
    tone(p.aimMode === 'auto' ? 520 : 320, .08, 'triangle', .025, 120);
  }

  function updateAutoAttackUI() {
    const shadow=game?.player?.character==='shadow';
    // Dulu Shadow dipaksa tampil "aktif" tanpa memandang p.autoAttack, sehingga
    // tombolnya berbohong saat auto-attack sebenarnya mati. Sekarang Shadow punya
    // dua mode nyata, jadi labelnya mengikuti state sebenarnya.
    const active=!!game?.player?.autoAttack;
    if (ui.autoAttackButton) {
      ui.autoAttackButton.classList.toggle('active', active);
      ui.autoAttackButton.classList.toggle('inactive', !active);
      ui.autoAttackButton.setAttribute('aria-pressed', String(active));
      ui.autoAttackButton.title=shadow
        ? `Tekan Z untuk pindah ke MODE ${active ? 'IDLE' : 'SERANG'}`
        : `Tekan Z untuk ${active ? 'mematikan' : 'mengaktifkan'} Auto Attack`;
    }
    if(ui.autoAttackLabel){
      ui.autoAttackLabel.textContent=shadow
        ?(active?'MODE SERANG':'MODE IDLE')
        :active?'AUTO ATTACK ON':'AUTO ATTACK OFF';
    }
  }

  function toggleAutoAttack() {
    if (state !== 'playing' || !game?.player) return;
    const p = game.player;

    p.autoAttack = !p.autoAttack;

    // Auto Attack selalu memakai Auto Aim agar serangan tidak ditembakkan sembarang arah.
    if (p.autoAttack) p.aimMode = 'auto';

    updateAimModeUI();
    updateAutoAttackUI();
    const shadow = p.character === 'shadow';
    showToast(shadow
      ? (p.autoAttack ? 'SHADOW · MODE SERANG' : 'SHADOW · MODE IDLE')
      : (p.autoAttack ? 'AUTO ATTACK AKTIF · AUTO AIM' : 'AUTO ATTACK DIMATIKAN'));
    tone(p.autoAttack ? 620 : 240, .09, 'triangle', .028, p.autoAttack ? 160 : -60);
  }


  function updateAutoUpgradeUI() {
    const active = !!game?.autoUpgrade;
    if (ui.autoUpgradeButton) {
      ui.autoUpgradeButton.classList.toggle('active', active);
      ui.autoUpgradeButton.classList.toggle('inactive', !active);
      ui.autoUpgradeButton.setAttribute('aria-pressed', String(active));
      ui.autoUpgradeButton.title = `Tekan U untuk ${active ? 'mematikan' : 'mengaktifkan'} Auto Upgrade`;
    }
    if (ui.autoUpgradeLabel) ui.autoUpgradeLabel.textContent = active ? 'AUTO UPGRADE ON' : 'AUTO UPGRADE OFF';
  }

  function autoUpgradeScore(upgrade) {
    const p = game.player;
    const id = upgrade.id;
    let score = Math.random() * 4;

    // Skill unlock dan ultimate selalu menjadi prioritas tertinggi.
    if (id.startsWith('skill_') && !(p.upgrades[id] || 0)) score += 10000;
    else if (id === 'domain_unlock' || id === 'monarch_unlock' || id === 'laststand_unlock' || id === 'astral_unlock' || id === 'shrine_unlock' || id === 'genesis_unlock') score += 9500;
    else if (id.startsWith('skill_')) score += 700;
    else if (upgrade.kind === 'BOSS RELIC') score += 500;

    const universal = {
      damage: 160, fireRate: 150, maxHp: 110, armor: 105, regen: 90,
      cooldown: 145, omegaCore: 155, mastery: 135, homingCore: 105,
      crit: 90, barrier: 95, dash: 75, ascension: 120
    };
    score += universal[id] || 0;

    if (p.character === 'ship') {
      score += ({damage:100,fireRate:110,multi:95,homingCore:90,chain:70,mastery:85}[id]||0);
    } else if (p.character === 'tank') {
      score += ({tankToughness:220,maxHp:120,armor:115,barrier:110,blastCore:90,mastery:85}[id]||0);
    } else if (p.character === 'shadow') {
      score += ({bladeDiscipline:150,shurikenTechnique:150,markMastery:145,silentRecovery:110,executionRhythm:100,dash:135,mastery:95}[id]||0);
    } else if (p.character === 'sorcerer') {
      score += ({sixEyes:210,limitlessCycle:205,limitlessBody:190,hunterProjectile:185,reversalTechnique:165,spatialCompression:145,cursedReservoir:135,infinityMastery:120,mastery:110}[id]||0);
    } else if (p.character === 'necromancer') {
      score += ({necromancy:220,armyCapacity:215,soulFurnace:190,shadowEvolution:180,graveWard:155,monarchCommand:175,mastery:120}[id]||0);
    } else if (p.character === 'fighter') {
      score += ({blackFlashMastery:225,reinforcedShield:220,neverGiveUp:205,jackpotFever:190,berserkerSpirit:180,magneticCore:155,damage:120,fireRate:115,maxHp:105,regen:100,mastery:125}[id]||0);
    } else if (p.character === 'guardian') {
      score += ({synchronizationMastery:225,barrageMastery:215,guardianDash:195,astralForce:185,manifestation:180,damage:125,fireRate:120,crit:110,mastery:130}[id]||0);
    } else if (p.character === 'engineer') {
      score += ({techReactor:230,factoryExpansion:225,droneNetwork:220,omegaProtocol:215,quantumAI:195,nanoSwarm:190,hyperProduction:185,satelliteArray:180,heavyIndustry:175,damage:105,fireRate:100,mastery:145}[id]||0);
    }
    return score;
  }

  function selectAutoUpgrade(choices) {
    if (!choices?.length) return null;
    return [...choices].sort((a, b) => autoUpgradeScore(b) - autoUpgradeScore(a))[0];
  }

  function drainAutoRewards() {
    if (!game?.autoUpgrade || !game?.player) return;
    let guard = 0;
    while (guard++ < 100) {
      let choices = null;
      if (game.pendingSkillRewards > 0) {
        game.pendingSkillRewards--;
        const milestone = game.pendingSkillMilestones.shift() || game.player.level;
        choices = chooseSkillRewards(3, milestone);
      } else if (game.pendingBossRewards > 0) {
        game.pendingBossRewards--;
        choices = chooseBossRewards(3);
      } else if (game.pendingLevels > 0) {
        game.pendingLevels--;
        choices = chooseUpgrades(3);
      } else break;

      const picked = selectAutoUpgrade(choices);
      if (!picked) continue;
      applyUpgrade(picked.id, { auto: true });
    }
    ui.upgradeScreen.classList.remove('active');
    state = 'playing';
  }

  function toggleAutoUpgrade() {
    if (!game || (state !== 'playing' && state !== 'upgrading')) return;
    game.autoUpgrade = !game.autoUpgrade;
    updateAutoUpgradeUI();
    showToast(game.autoUpgrade ? 'AUTO UPGRADE AKTIF · GAME TIDAK AKAN PAUSE' : 'AUTO UPGRADE DIMATIKAN');
    tone(game.autoUpgrade ? 680 : 220, .10, 'triangle', .03, game.autoUpgrade ? 180 : -60);

    if (game.autoUpgrade) {
      if (state === 'upgrading' && game.currentUpgradeChoices?.length) {
        const picked = selectAutoUpgrade(game.currentUpgradeChoices);
        if (picked) applyUpgrade(picked.id, { auto: true });
      }
      drainAutoRewards();
    }
  }

  // Auto-aim dulu murni "musuh terdekat", tanpa prioritas sama sekali. Karena
  // kroco terus spawn selama encounter, boss nyaris tidak pernah jadi yang
  // terdekat — terukur cuma 0.31% HP boss per detik, jadi fight-nya molor
  // sampai 5 menit dan wave ikut mandek. Sekarang boss dianggap setengah jarak
  // aslinya, jadi ia menang selama tidak ada kroco yang jauh lebih dekat.
  // Makin kecil = boss makin diprioritaskan auto-aim. Diturunkan dari .5 karena
  // dengan kepadatan kroco yang baru, bias .5 tidak lagi cukup: boss praktis
  // tenggelam di antara kroco dan wave boss berhenti maju.
  const BOSS_AIM_BIAS = .32;
  function preferredTargetWithin(range = Infinity) {
    const p = game.player;
    let best = null, bestScore = range;
    for (const e of game.enemies) {
      if (e.dead) continue;
      const d = distance(p.x, p.y, e.x, e.y);
      if (d >= range) continue;
      const score = e.type === 'boss' ? d * BOSS_AIM_BIAS : d;
      if (score < bestScore) { bestScore = score; best = e; }
    }
    return best;
  }

  function getAttackAim(range = Infinity) {
    const p = game.player;
    if (p.aimMode === 'auto') {
      const target = preferredTargetWithin(range);
      if (target) return { x: target.x, y: target.y, target };
    }
    const point = pointerToWorld();
    return { x: point.x, y: point.y, target: null };
  }

  function resetGame() {
    // Ukuran dunia ditetapkan SEBELUM createGame(). Landmark dan dekorasi dibuat
    // di dalam createGame sebagai snapshot sekali-jalan, jadi mengubah WORLD
    // sesudahnya tidak akan pernah tercermin di keduanya.
    applyWorldScale(bossRushActive() ? BOSS_RUSH_WORLD_SCALE : 1);
    game = createGame();
    if (bossRushActive()) startBossRush();
    if(game.player.character==='shadow'){
      // Shadow mulai dalam MODE SERANG: basic attack berjalan sendiri (auto-aim +
      // auto-attack) supaya klik kiri bebas dipakai untuk spam dash. Tekan Z untuk
      // pindah ke MODE IDLE kalau mau berhenti menyerang (misalnya sedang
      // memposisikan decoy tanpa menarik aggro).
      game.player.autoAttack=true;
      game.player.aimMode='auto';
    }
    state = 'playing';
    ui.startScreen.classList.remove('active');
    ui.gameOverScreen.classList.remove('active');
    ui.pauseScreen.classList.remove('active');
    ui.upgradeScreen.classList.remove('active');
    ui.hud.classList.remove('hidden');
    ui.skillHud.classList.remove('hidden');
    ui.highScoreText.textContent = game.highScore;
    ui.mobileControls.classList.toggle('hidden', !isTouch);
    ui.mobileControls.setAttribute('aria-hidden', String(!isTouch));
    pointer.x = vw / 2 + 100;
    pointer.y = vh / 2;
    updateCamera(0, true);
    updateSkillLabels();
    updateAimModeUI();
    updateAutoAttackUI();
    updateAutoUpgradeUI();
    ui.aimModeButton?.classList.remove('hidden');
    ui.autoAttackButton?.classList.remove('hidden');
    ui.autoUpgradeButton?.classList.remove('hidden');
    const onlineMessage = game.player.character === 'necromancer'
      ? `${game.player.characterName} ONLINE — SOUL LEGION 150 · GUARD INTERCEPT · BOSS CLONE 50%`
      : game.player.character === 'sorcerer'
        ? `${game.player.characterName} ONLINE — BLUE LONG-RANGE CC · HOLD C 5s FOR MAX PURPLE`
        : game.player.character === 'fighter'
          ? `${game.player.characterName} ONLINE — 2 SHIELD LAYER · BLACK FLASH 2%`
          : game.player.character === 'guardian'
            ? `${game.player.characterName} ONLINE — ASTRAL RECOVERY · PERFECT SYNC`
            : game.player.character === 'shadow'
              ? `${game.player.characterName} ONLINE — PERFECT DECOY · SHADOW ENERGY`
              : game.player.character === 'cursedking'
                ? `${game.player.characterName} ONLINE — INVISIBLE SLASH · CURSE MARK · SHRINE`
              : game.player.character === 'engineer'
                ? `${game.player.characterName} ONLINE — INFINITE FACTORY · BUILD THE FUTURE`
              : game.player.character === 'tank'
                ? `${game.player.characterName} ONLINE — FORTRESS SYSTEM READY`
                : `${game.player.characterName} ONLINE — NOVA WEAPON READY`;
    showToast(onlineMessage);
    ensureAudio();
    tone(240, 0.08, 'sawtooth', 0.035);
  }

  function goMenu() {
    state = 'menu';
    ui.startScreen.classList.add('active');
    ui.gameOverScreen.classList.remove('active');
    ui.pauseScreen.classList.remove('active');
    ui.upgradeScreen.classList.remove('active');
    ui.hud.classList.add('hidden');
    ui.skillHud.classList.add('hidden');
    ui.bossHud.classList.add('hidden');
    ui.mobileControls.classList.add('hidden');
    ui.aimModeButton?.classList.add('hidden');
    ui.autoAttackButton?.classList.add('hidden');
    ui.autoUpgradeButton?.classList.add('hidden');
    ui.skillR?.classList.add('hidden');
    ui.skillT?.classList.add('hidden');
    ui.mobileSkillR?.classList.add('hidden');
    ui.mobileSkillT?.classList.add('hidden');
  }

  function ensureAudio() {
    if (!audioCtx) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (AudioContext) audioCtx = new AudioContext();
    }
    if (audioCtx?.state === 'suspended') audioCtx.resume();
  }

  function tone(freq, duration = 0.05, type = 'sine', volume = 0.025, slide = 0) {
    if (!audioCtx || audioCtx.state !== 'running') return;
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), now + duration);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain).connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  function showToast(text) {
    ui.toast.textContent = text;
    ui.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => ui.toast.classList.remove('show'), 1600);
  }

  function burst(x, y, color, count = 10, speed = 150, size = 3) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * TAU;
      const s = rand(speed * 0.35, speed);
      game.particles.push({
        x, y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        life: rand(0.25, 0.65),
        maxLife: 0.65,
        color,
        size: rand(size * 0.45, size * 1.5)
      });
    }
  }

  function floatingText(x, y, text, color = '#ffffff', size = 14) {
    game.texts.push({ x, y, text, color, size, life: 0.75 });
  }

  function applyEnemyMutation(enemy, mutation) {
    if (enemy.mutations.includes(mutation)) return;
    enemy.mutations.push(mutation);
    switch (mutation) {
      case 'armored': enemy.maxHp *= 1.65; enemy.hp *= 1.65; enemy.damageReduction = Math.max(enemy.damageReduction, 0.28); break;
      case 'haste': enemy.speed *= 1.38; break;
      case 'berserk': enemy.damage *= 1.55; enemy.speed *= 1.12; break;
      case 'regen': enemy.regen = enemy.maxHp * 0.018; break;
      case 'volatile': enemy.volatile = true; break;
      case 'phase': enemy.phaseMutation = true; enemy.phaseMutationTimer = rand(1.5, 3.2); break;
      case 'shielded': enemy.barrier = enemy.maxHp * 0.48; enemy.barrierMax = enemy.barrier; break;
      case 'vampiric': enemy.vampiric = 0.55; break;
    }
  }

  function spawnEnemy(forcedType = null) {
    if (game.bossMode) return;
    const living = game.enemies.reduce((n, e) => n + (!e.dead ? 1 : 0), 0);
    const enemyCap = enemyCapForWave(game.wave);
    if (living >= enemyCap) return;
    const point = spawnPointAroundPlayer();
    let { x, y } = point;
    const wave = game.wave;
    const region = getRegionAt(game.player.x, game.player.y);

    let type = forcedType;
    if (!type) {
      let candidates = region.pool.filter(t => wave >= (ENEMY_UNLOCK[t] || 1));
      if (!candidates.length) candidates = ['crawler', 'runner'];
      if (wave >= 6) candidates = candidates.concat(['runner', 'charger']);
      if (wave >= 10) candidates = candidates.concat(['encircler', 'phantom', 'leech']);
      if (wave >= 15) candidates = candidates.concat(['blinkstalker', 'warden', 'brute']);

      const melee = candidates.filter(t => !RANGED_ENEMY_TYPES.has(t));
      const ranged = candidates.filter(t => RANGED_ENEMY_TYPES.has(t));
      const rangedLiving = game.enemies.reduce((n, e) => n + (!e.dead && RANGED_ENEMY_TYPES.has(e.type) ? 1 : 0), 0);
      // Terukur: player cuma kena kontak 2-7 kali per MENIT — musuh melee mati
      // sebelum sampai. Musuh jarak jauh adalah satu-satunya sumber tekanan yang
      // tidak bisa di-kiting, jadi porsinya dinaikkan cukup besar supaya ada
      // ancaman yang konstan, bukan hanya saat player memilih untuk berhadapan.
      let rangedChance = 0;
      if (wave >= 4 && wave <= 7) rangedChance = 0.10;
      else if (wave <= 14) rangedChance = 0.20;
      else if (wave <= 24) rangedChance = 0.30;
      else rangedChance = Math.min(0.42, 0.32 + (wave - 25) * 0.004);
      const rangedCap = wave < 4 ? 0 : wave < 8 ? 1 : Math.max(2, Math.floor(enemyCap * rangedChance));
      const chooseRanged = ranged.length && rangedLiving < rangedCap && Math.random() < rangedChance;
      const pool = chooseRanged ? ranged : (melee.length ? melee : candidates);
      type = pool[Math.floor(Math.random() * pool.length)];
    }

    // Wave dan waktu dulu sama-sama menaikkan stat, jadi efeknya dobel (di menit
    // ke-30 HP musuh kena x2.8 ekstra di atas scaling wave). Sekarang waktu cuma
    // jadi tekanan tipis yang di-cap, dan kurva wave yang jadi sumber utama.
    const timePressureHp = 1 + Math.min(.45, game.time / 4200);
    const timePressureDamage = 1 + Math.min(.30, game.time / 6000);
    const waveCurve = enemyWaveCurve(wave);
    const hpScale = waveCurve.hp * timePressureHp;
    // EARLY LEVELING CURVE:
    // Wave 1-3 enemies have only 20% of their normal HP (80% weaker).
    // From wave 4 onward their HP returns gradually, reaching full strength at wave 10.
    // Boss HP is not affected because bosses are created in spawnBoss().
    // Musuh early dulu benar-benar kertas (18% HP di wave 1) — mereka mati sebelum
    // sempat menyerang, jadi tidak pernah memberi tekanan. Lantainya dinaikkan
    // supaya mereka sempat bertindak, tetap jauh lebih lemah dari wave normal.
    const earlyEnemyHpScale = wave <= 3
      ? 0.42 + (wave - 1) * .06
      : wave <= 10
        ? 0.54 + ((wave - 3) / 7) * 0.34
        : wave <= 15
          ? .88 + (wave - 10) * .024
          : 1;
    const earlyEnemyDamageScale = wave <= 3
      ? .26 + (wave - 1) * .07
      : wave <= 10
        ? .42 + ((wave - 3) / 7) * .38
        : wave <= 15
          ? .80 + (wave - 10) * .04
          : 1;
    const damageScale = waveCurve.damage * timePressureDamage;
    // Terukur: dengan kurva lama, di wave 30 pun TIDAK ADA musuh biasa yang bisa
    // mengejar player (runner tercepat 208 px/s vs Sorcerer 262). Player bisa
    // kiting tanpa batas dan kontak hanya terjadi kalau ia mau — itu sebab
    // terdalam game terasa mudah, bukan karena angka damage.
    //
    // Pengalinya global, tapi efeknya otomatis berbeda per tipe karena base-nya
    // jauh berbeda: di cap 2.05x, runner jadi 297 px/s (bisa memburu), sementara
    // tank tetap 107 px/s dan crawler 168 px/s (tetap bisa di-kiting). Jadi
    // arketipe pemburu benar-benar memburu, arketipe lambat tetap lambat.
    const speedScale = 1 + Math.min(1.22, wave * 0.032 + game.time / 1700);
    const regionThreat = region.threat * (1 + Math.max(0, wave - 12) * 0.0035);
    const earlyPowerBuff = 1;
    const earlySpeedBuff = wave <= 3 ? .84 : wave <= 6 ? .90 : wave <= 10 ? .96 : 1;
    const adaptive = playerThreatScale();
    const defs = {
      crawler: { r: 14, hp: 36, speed: 82, damage: 10, color: '#ff5e9c', xp: 12, score: 12 },
      runner: { r: 10, hp: 26, speed: 145, damage: 8, color: '#ffb84d', xp: 11, score: 15 },
      tank: { r: 22, hp: 112, speed: 52, damage: 17, color: '#a875ff', xp: 28, score: 34 },
      shooter: { r: 15, hp: 48, speed: 62, damage: 9, color: '#6ff6ff', xp: 22, score: 28, ranged: true },
      splitter: { r: 18, hp: 72, speed: 72, damage: 12, color: '#6cf5a2', xp: 26, score: 32, splits: true },
      minion: { r: 8, hp: 20, speed: 152, damage: 7, color: '#9bffe9', xp: 4, score: 5 },
      charger: { r: 17, hp: 78, speed: 74, damage: 19, color: '#ff7d66', xp: 30, score: 42, charger: true },
      bomber: { r: 16, hp: 64, speed: 82, damage: 24, color: '#ffcf4d', xp: 27, score: 40, bomber: true },
      leech: { r: 15, hp: 72, speed: 98, damage: 12, color: '#e44783', xp: 31, score: 46, leech: true },
      sniper: { r: 13, hp: 55, speed: 58, damage: 18, color: '#72b7ff', xp: 36, score: 54, sniper: true, ranged: true },
      summoner: { r: 19, hp: 122, speed: 50, damage: 11, color: '#8bff93', xp: 48, score: 72, summoner: true, ranged: true },
      warden: { r: 23, hp: 158, speed: 46, damage: 15, color: '#d89cff', xp: 55, score: 86, warden: true },
      phantom: { r: 14, hp: 70, speed: 110, damage: 16, color: '#b6a0ff', xp: 44, score: 68, phantom: true },
      frostling: { r: 13, hp: 34, speed: 94, damage: 9, color: '#9fdcff', xp: 18, score: 24, frostTouch: true },
      shardcaster: { r: 15, hp: 54, speed: 58, damage: 10, color: '#b7a6ff', xp: 27, score: 38, ranged: true, shardcaster: true },
      trapper: { r: 16, hp: 62, speed: 50, damage: 11, color: '#ff72ba', xp: 34, score: 48, ranged: true, trapper: true },
      blinkstalker: { r: 13, hp: 48, speed: 118, damage: 14, color: '#d3b7ff', xp: 33, score: 48, phantom: true, blinkstalker: true },
      encircler: { r: 11, hp: 32, speed: 126, damage: 9, color: '#ffbf66', xp: 18, score: 25, flanker: true },
      brute: { r: 25, hp: 145, speed: 62, damage: 21, color: '#ff675e', xp: 48, score: 70, brute: true },
      breaker: { r: 15, hp: 46, speed: 106, damage: 8, color: '#ffd15c', xp: 24, score: 40, breaker: true }
    };
    const d = defs[type] || defs.crawler;
    const enemy = {
      type, x, y, r: d.r,
      hp: d.hp * hpScale * game.diff.enemyHp * regionThreat * earlyEnemyHpScale * 1.42 * earlyPowerBuff * adaptive.hp,
      maxHp: d.hp * hpScale * game.diff.enemyHp * regionThreat * earlyEnemyHpScale * 1.42 * earlyPowerBuff * adaptive.hp,
      speed: d.speed * speedScale * game.diff.enemySpeed * Math.min(1.16, 0.94 + regionThreat * 0.06) * earlySpeedBuff,
      // Terukur: HP player berada di bawah 50% cuma ~2% dari durasi run. Musuh
      // praktis tidak memberi tekanan berkelanjutan — player melaju dengan HP
      // penuh lalu mati mendadak. Damage dinaikkan 1.55x supaya kontak benar-benar
      // terasa, TANPA menaikkan HP musuh (menghindari stat creep / HP sponge).
      damage: d.damage * damageScale * game.diff.enemyDamage * regionThreat * 1.12 * earlyPowerBuff * earlyEnemyDamageScale * adaptive.damage,
      color: d.color,
      // Kepadatan musuh wave 1-15 dinaikkan 1.5x, tapi XP per musuh tidak ikut
      // disesuaikan — akibatnya pendapatan XP ikut naik 1.5x dan player jadi
      // over-level (terukur 1.73 level/wave, desainnya 1.18). XP per musuh kini
      // dibagi faktor kepadatan agar total XP per wave kembali seperti semula.
      // `heroXp` mode: normal naik level lebih cepat (bagian dari fantasi jadi OP),
      // nightmare lebih lambat. Dibagi `density` mode juga, karena mode yang lebih
      // padat otomatis memberi lebih banyak XP per wave kalau tidak dinormalkan.
      xp: Math.round(d.xp * (1 + wave * 0.018) * (1 + lateWaveCount(wave) * .065)
        / enemyDensityFactor(wave) * activeDifficulty().heroXp / activeDifficulty().density),
      score: Math.round(d.score * (1 + wave * 0.035)),
      regionId: region.id,
      ranged: d.ranged || false,
      splits: d.splits || false,
      charger: d.charger || false,
      bomber: d.bomber || false,
      leech: d.leech || false,
      sniper: d.sniper || false,
      summoner: d.summoner || false,
      warden: d.warden || false,
      phantom: d.phantom || false,
      frostTouch: d.frostTouch || false,
      shardcaster: d.shardcaster || false,
      trapper: d.trapper || false,
      blinkstalker: d.blinkstalker || false,
      flanker: d.flanker || false,
      brute: d.brute || false,
      breaker: d.breaker || false,
      flankDir: Math.random() < 0.5 ? -1 : 1,
      abilityTier: 1 + Math.floor(Math.max(0, wave - 1) / 10),
      shootTimer: rand(0.8, 1.9),
      abilityTimer: rand(2.4, 5.2),
      contactTimer: 0,
      hit: 0,
      angle: Math.random() * TAU,
      dead: false,
      mutations: [],
      damageReduction: 0,
      barrier: 0,
      barrierMax: 0,
      slowTimer: 0,
      slowAmount: 0,
      elite: false
    };

    if (enemy.ranged && wave < 12) enemy.shootTimer += Math.max(0.35, 1.1 - wave * 0.06);

    const eliteChance = clamp((wave - 11) * 0.012, 0, 0.30);
    if (wave >= 12 && Math.random() < eliteChance && type !== 'minion') {
      enemy.elite = true;
      enemy.r *= 1.15;
      enemy.maxHp *= 2.15 + wave * 0.012;
      enemy.hp = enemy.maxHp;
      enemy.damage *= 1.35;
      enemy.speed *= 1.08;
      enemy.xp *= 3;
      enemy.score *= 4;
    }

    const mutationChance = clamp((wave - 14) * 0.020, 0, 0.72);
    let mutationCount = Math.random() < mutationChance ? 1 : 0;
    if (wave >= 22 && Math.random() < mutationChance * 0.50) mutationCount++;
    if (wave >= 34 && Math.random() < mutationChance * 0.34) mutationCount++;
    for (let i = 0; i < mutationCount; i++) {
      applyEnemyMutation(enemy, MUTATION_POOL[Math.floor(Math.random() * MUTATION_POOL.length)]);
    }
    game.enemies.push(enemy);
  }

  function spawnBoss() {
    // Boss Rush memakai penjadwalnya sendiri. Jalur wave biasa TIDAK bisa dipakai:
    // isBossWave() menolak wave < 5 dan yang tidak habis dibagi 5, jadi 4 dari 5
    // nomor boss tidak akan pernah spawn dan arenanya kosong sepanjang run.
    const rush = bossRushActive() ? game.bossRush?.roster?.[bossRushIndex() - 1] : null;
    if (rush) {
      if (game.boss) return;
    } else {
      if (!isBossWave(game.wave) || game.boss || game.bossWavesSpawned?.[game.wave]) return;
      game.bossWavesSpawned ||= Object.create(null);
      game.bossWavesSpawned[game.wave] = true;
    }

    // Raid boss transition: keroco tidak lagi dihapus. Boss datang ke arena yang masih hidup,
    // dan regular enemy terus spawn selama encounter berlangsung.
    game.bossMode = false;
    game.spawnTimer = Math.min(game.spawnTimer, .55);
    addRingEffect(game.player.x,game.player.y,520,'#ff4d6d',.85,12);

    // Di Boss Rush, nomor boss = game.wave langsung (1..100). Rumus wave/5 yang
    // lama akan memampatkan seluruh scaling boss jadi seperlimanya — boss ke-100
    // akan sekuat boss ke-20.
    const bossNumber = rush ? rush.index : Math.max(1, Math.floor(game.wave / 5));
    // Angka IDENTITAS (bossNumber) dan angka SCALING dipisah. Yang pertama untuk
    // nama, evolusi, XP, dan tampilan; yang kedua untuk HP/damage/kecepatan.
    // Menyatukannya adalah yang membuat mode ini mustahil dilewati boss ke-20.
    const scaleNumber = rush ? bossRushScaleNumber(rush.index) : bossNumber;
    const cursedKingEncounter = rush ? rush.source === 'cursedking' : isCursedKingWave(game.wave);
    const heroEcho = rush
      ? (rush.source === 'hero' || rush.source === 'fusion')
      : (!cursedKingEncounter && game.wave % 10 === 0);
    const late = rush ? bossRushLateCount(rush.index) : lateWaveCount(game.wave);
    const point = spawnPointAroundPlayer(560 * worldScale, 760 * worldScale);
    let def;
    let boss;

    if (cursedKingEncounter) {
      def=CURSED_KING_BOSS_DEF;
      // Bukan boss yang sama di-copy paste tiap kelipatan wave. Tiap pertemuan
      // adalah bentuk yang lebih lengkap dari raja yang sama — 30% -> 60% -> 80%
      // -> full power -> Fallen God. Power-nya diikat ke kurva 4 fase supaya
      // tidak lepas dari balancing musuh biasa.
      const form=cursedKingForm(game.wave);
      // Nomor pertemuan (1-5), bukan wave/20 hardcoded. Sejak jadwal king ikut
      // panjang mode, wave/20 meleset jauh: Fallen God di normal (wave 150) dapat
      // calamity 8 — damage reduction mentok 48% dan speed +48% — sementara Fallen
      // God di nightmare (wave 50) cuma calamity 3, jadi bos terakhir mode tersulit
      // justru lebih lemah bertahan daripada bos terakhir mode termudah.
      const calamity=Math.max(1,Math.round(game.wave/cursedKingInterval()));
      const hpScale=enemyWaveCurve(game.wave).hp*form.power*.95;
      const damageScale=enemyWaveCurve(game.wave).damage*form.power*.70;
      const adaptive=playerThreatScale();
      const apocalypse=bossApocalypseScale(scaleNumber,late);
      const cursedHpMultiplier=1.80*adaptive.hp*apocalypse.hp;
      const cursedDamageMultiplier=1.30*adaptive.damage*apocalypse.damage;
      const hp=def.hp*hpScale*game.diff.enemyHp*cursedHpMultiplier;
      boss={
        type:'boss',isHeroEcho:false,isCursedKingBoss:true,bossKind:'cursedking',bossCharacter:'cursedking',
        bossName:form.title,bossRole:form.role,kingForm:form,evolution:bossNumber,waveEncounter:bossNumber,calamity,copyPower:1,
        x:point.x,y:point.y,r:def.r+Math.min(16,(calamity-1)*3),hp,maxHp:hp,
        speed:def.speed*(1+calamity*.06)*game.diff.enemySpeed*apocalypse.speed,
        damage:CHARACTER_DEFS.cursedking.damage*damageScale*game.diff.enemyDamage*cursedDamageMultiplier,
        color:def.color,xp:1200+calamity*500,score:7000+calamity*3200,
        spawnWave:game.wave,
        shootTimer:.65,abilityTimer:2.8,flameTimer:4.5,dashTimer:cursedKingBlinkCooldown(game.wave),shrineTimer:7.5,
        shrineTime:0,shrineTick:0,markTick:0,phase:0,phaseStage:1,hit:0,dead:false,
        // Defense early di-nerf: pertemuan pertama (calamity 1) hampir tanpa damage
        // reduction supaya tidak terasa seperti tembok, lalu naik bertahap.
        damageReduction:Math.min(.48,Math.max(0,(calamity-1)*.055)),barrier:0,barrierMax:0,
        slowTimer:0,slowAmount:0,mutations:[],elite:true,angle:0,basicCycle:0,playerCurseMarks:0
      };
    } else if (heroEcho) {
      if (rush) {
        // Daftar Boss Rush sudah menentukan identitasnya jauh sebelum ini; jangan
        // diacak ulang di sini atau evolusi ("boss yang dulu gw lawan") putus.
        // Jaring pengaman terakhir: jalur ini WAJIB dapat def yang punya
        // `character`, karena di bawah ia dipakai sebagai CHARACTER_DEFS[...].
        const wanted = rush.base?.def || HERO_ECHO_DEFS.find(d => d.kind === rush.key);
        def = (wanted && wanted.character) ? wanted : HERO_ECHO_DEFS[0];
      } else {
        const choices = HERO_ECHO_DEFS.filter(item => item.kind !== game.lastHeroBoss);
        def = choices[Math.floor(Math.random() * choices.length)] || HERO_ECHO_DEFS[0];
      }
      game.lastHeroBoss = def.kind;
      const heroBase = CHARACTER_DEFS[def.character];
      const copyPower = .20;
      const hpScale = Math.pow(1.20, scaleNumber - 1) * Math.pow(1.025, late) * (1 + game.time / 2400);
      const damageScale = Math.pow(1.105, scaleNumber - 1) * Math.pow(1.018, late) * (1 + game.time / 3200);
      const adaptive=playerThreatScale();
      const apocalypse=bossApocalypseScale(scaleNumber,late);
      const echoPowerBuff = 1.25*adaptive.hp*apocalypse.hp;
      const hp = def.hp * hpScale * game.diff.enemyHp * echoPowerBuff;
      boss = {
        type:'boss', isHeroEcho:true, bossKind:def.kind, bossCharacter:def.character,
        bossName:def.name, bossRole:def.role, evolution:bossNumber, waveEncounter:bossNumber,
        copyPower, x:point.x, y:point.y, r:def.r,
        hp, maxHp:hp,
        speed:def.speed*(1+scaleNumber*.025)*game.diff.enemySpeed*1.18*apocalypse.speed,
        damage:heroBase.damage*copyPower*damageScale*game.diff.enemyDamage*(1.45*adaptive.damage)*apocalypse.damage,
        color:def.color, xp:520+bossNumber*115, score:2600+bossNumber*900,
        shootTimer:.8, abilityTimer:3.4, evolutionTimer:7.2, dashTimer:4.8,
        teleportTimer:5.4, meteorTimer:4.2, phase:0, phaseStage:1, hit:0, dead:false,
        damageReduction:Math.min(.44,.07+scaleNumber*.012), barrier:0, barrierMax:0,
        slowTimer:0, slowAmount:0, mutations:[], elite:true, angle:0, basicCycle:0
      };
    } else {
      if (rush) {
        def = rush.base?.def || LEGACY_BOSS_DEFS.find(d => d.kind === rush.key) || LEGACY_BOSS_DEFS[0];
      } else {
        const regularIndex = Math.floor((game.wave - 5) / 10);
        def = LEGACY_BOSS_DEFS[((regularIndex % LEGACY_BOSS_DEFS.length) + LEGACY_BOSS_DEFS.length) % LEGACY_BOSS_DEFS.length];
      }
      const earlyScale = clamp(.58 + (scaleNumber - 1) * .075, .58, 1);
      const hpScale = Math.pow(1.23, scaleNumber - 1) * Math.pow(1.022, late) * (1 + game.time / 2300);
      const damageScale = Math.pow(1.095, scaleNumber - 1) * Math.pow(1.017, late) * (1 + game.time / 3000);
      const adaptive=playerThreatScale();
      const apocalypse=bossApocalypseScale(scaleNumber,late);
      const classicPowerBuff = 1.00*adaptive.hp*apocalypse.hp;
      const hp = def.hp * hpScale * game.diff.enemyHp * earlyScale * classicPowerBuff;
      boss = {
        type:'boss', isHeroEcho:false, bossKind:def.kind, bossName:def.name, bossRole:def.role,
        evolution:bossNumber, waveEncounter:bossNumber,
        x:point.x, y:point.y, r:def.r, hp, maxHp:hp,
        speed:(def.speed+scaleNumber*1.25)*game.diff.enemySpeed*1.10*apocalypse.speed,
        damage:def.damage*damageScale*game.diff.enemyDamage*earlyScale*(1.00*adaptive.damage)*apocalypse.damage,
        color:def.color, xp:360+bossNumber*95, score:1800+bossNumber*720,
        shootTimer:1.1, abilityTimer:4.2, evolutionTimer:Math.max(3.2,7.2-scaleNumber*.11),
        dashTimer:5.2, teleportTimer:5.0, meteorTimer:3.6,
        phase:0, phaseStage:1, hit:0, dead:false,
        damageReduction:Math.min(.38,.035+scaleNumber*.010), barrier:0, barrierMax:0,
        slowTimer:0, slowAmount:0, mutations:[], elite:true, angle:0
      };
    }

    // Lapisan Boss Rush dipasang SESUDAH boss jadi, bukan menggantikan pembuatnya.
    // Semua AI, fase, dan skill boss yang sudah ada tetap dipakai apa adanya —
    // yang ditambah cuma identitas (nama evolusi/fusi), pengali rank, dan modifier.
    if (rush) applyBossRushIdentity(boss, rush);

    game.enemies.push(boss);
    game.boss = boss;
    game.bossArena = {x:boss.x,y:boss.y,r:bossArenaRadius(),pulse:0};
    clearTrashForBossArena(boss);
    ui.bossHud.classList.remove('hidden');
    ui.bossTitle.textContent = rush
      ? `${rush.rank === 'SSS' ? '💀' : '⚠'} BOSS ${rush.index}/${BOSS_RUSH_TOTAL} · RANK ${rush.rank} · ${boss.bossName}`
      : cursedKingEncounter
      ? `☠ CURSED KING · ${boss.bossName} · CHAPTER ${chapterFor(game.wave).id} FINALE ☠`
      : heroEcho
        ? `⚠ ${def.name} · HERO ECHO · WAVE ${game.wave} ⚠`
        : `⚠ ${def.name} · ${def.role} · EVOLUTION ${bossNumber} ⚠`;
    ui.bossPhase.textContent = rush
      ? `${bossRushRankFor(rush.index).label} · ${rush.role}${boss.rushModifiers?.length
          ? ' · ' + boss.rushModifiers.map(m => `${BOSS_RUSH_MODIFIERS[m].icon} ${BOSS_RUSH_MODIFIERS[m].name}`).join(' ')
          : ''}`
      : cursedKingEncounter
      ? `FASE 1 — ${boss.bossRole}`
      : heroEcho
        ? 'FASE 1 — EARLY FAIR · MID/LATE SCALING · KEROCO AKTIF'
        : 'FASE 1 — HEAVILY NERFED EARLY · LATE RAID SCALING';
    showToast(rush
      ? `${rush.rank === 'SSS' ? '💀' : '⚔'} BOSS ${rush.index} · ${boss.bossName}`
      : cursedKingEncounter ? `☠ ${boss.bossName} ☠` : heroEcho ? `⚠ HERO ECHO: ${def.name} ⚠` : `⚠ CLASSIC BOSS: ${def.name} ⚠`);
    tone(78,.65,'sawtooth',.075,-28);
  }

  // ==========================================================================
  // BOSS RUSH — identitas, kekuatan rank, dan modifier ditempelkan ke boss jadi.
  function applyBossRushIdentity(boss, rush) {
    const band = bossRushRankFor(rush.index);
    boss.rushIndex = rush.index;
    boss.rushRank = rush.rank;
    boss.bossName = rush.name;
    boss.bossRole = rush.role;
    boss.evolution = Math.max(1, rush.evolution + 1);
    // waveEncounter BUKAN nomor boss: ia menyetir exponentialResistance di
    // damageEnemy (batas burst per hit). Dengan nomor mentah, boss ke-100 mentok
    // di plafon resistensi .34 SEKALIGUS mendapat pengali rank 4.3x — dua lapis
    // pertahanan untuk hal yang sama, dan burst player jadi tidak berarti.
    boss.waveEncounter = bossRushScaleNumber(rush.index);

    // Pengali rank dipasang di ATAS scaling yang sudah dihitung pembuat boss.
    // HP dan damage dipisah: HP dikali penuh, damage ditahan di akar kuadratnya
    // supaya boss Rank SSS tidak membunuh dalam satu sentuhan sementara HP-nya
    // tetap terasa seperti tembok yang pantas.
    const power = band.power;
    boss.hp = boss.maxHp = boss.maxHp * power;
    boss.damage *= Math.sqrt(power);

    // Fusion: dua identitas jadi satu. HP dan ukuran naik, dan boss mewarisi
    // karakter kedua sebagai `fusionWith` supaya AI bisa meminjam mekaniknya.
    if (rush.fusion) {
      boss.fusionWith = rush.fusion[1];
      boss.isFusion = true;
      boss.hp = boss.maxHp = boss.maxHp * 1.35;
      boss.r = Math.round(boss.r * 1.12);
    }

    boss.rushModifiers = bossRushPickModifiers(rush.index);
    for (const id of boss.rushModifiers) applyBossRushModifier(boss, id);
    return boss;
  }

  // ==========================================================================
  // BOSS RUSH — penjadwal. Satu-satunya yang memajukan run.
  function createBossRushState() {
    return {
      roster: bossRushBuildRoster(),
      cleared: 0,          // berapa boss sudah tumbang
      gap: 1.4,            // jeda sebelum boss berikutnya masuk
      won: false,
      titles: [],          // title yang didapat run ini
      bestIndex: 0,
      bossCorpses: []      // identitas boss tumbang, bahan Arise Necromancer
    };
  }

  // Menyiapkan run Boss Rush. Dipanggil dari resetGame sesudah createGame().
  function startBossRush() {
    game.bossRush = createBossRushState();
    game.wave = 1;
    game.waveTime = 0;
    game.spawnTimer = Infinity;   // kroco tidak pernah datang di mode ini

    const p = game.player;
    // Necromancer diberi DUA JENDERAL sejak awal. Tanpa ini ia adalah satu-satunya
    // hero yang mustahil dimainkan di sini: seluruh pasukannya berasal dari mayat,
    // dan mayat hanya lahir dari kematian kroco yang tidak akan pernah ada.
    if (p.character === 'necromancer') {
      for (let i = 0; i < BOSS_RUSH_NECRO_GENERALS; i++) {
        const a = (i / BOSS_RUSH_NECRO_GENERALS) * TAU;
        game.corpses.push({
          x: clamp(p.x + Math.cos(a) * 90, 60, WORLD.width - 60),
          y: clamp(p.y + Math.sin(a) * 90, 60, WORLD.height - 60),
          life: 999, sourceHp: 260, quality: 3, r: 15, color: '#7dff9b', spin: 0,
          bossKind: null, bossCharacter: null, bossName: 'JENDERAL', bossRole: null, isHeroEcho: false
        });
      }
      showToast(`DUA JENDERAL MENUNGGU — TEKAN Q UNTUK MEMBANGKITKAN`);
    }

    const first = bossRushRankFor(1);
    showToast(`⚔ BOSS RUSH · ${BOSS_RUSH_TOTAL} BOSS · RANK ${first.rank} DIMULAI`);
  }

  function updateBossRush(dt) {
    const rush = game.bossRush;
    if (!rush || rush.won) return;
    if (game.boss && !game.boss.dead) return;
    rush.gap -= dt;
    if (rush.gap > 0) return;
    if (bossRushIndex() > BOSS_RUSH_TOTAL) return;
    spawnBoss();
    rush.gap = BOSS_RUSH_GAP_SECONDS;
  }

  // Dipanggil dari killEnemy saat boss tumbang. Ini pengganti SELURUH ekonomi
  // yang biasanya lahir dari kroco: XP, level, corpse, dan drop.
  function onBossRushDefeat(boss) {
    const rush = game.bossRush;
    if (!rush) return;
    const index = boss.rushIndex || bossRushIndex();
    rush.cleared++;
    rush.bestIndex = Math.max(rush.bestIndex, index);

    // Necromancer: mayat boss yang sudah dikalahkan jadi bahan bangkitan.
    // Tanpa ini Necro adalah hero kosong di mode ini — corpse HANYA lahir dari
    // kematian kroco, dan Boss Rush tidak punya kroco sama sekali.
    rush.bossCorpses.push({ name: boss.bossName, kind: boss.bossKind, character: boss.bossCharacter });
    if (game.player.character === 'necromancer') spawnBossRushCorpses(boss);

    // XP menggantikan seluruh panen kroco. Tanpa ini player mengadapi 100 boss
    // di level 1: skill Q/E/F/C tidak pernah terbuka (satu-satunya sumbernya
    // adalah level kelipatan 3), homing mati permanen, dan cap turret/proyektil
    // beku di nilai dasar. Kurvanya dipatok ke BALANCE.expectedLevelsPerWave
    // supaya level player mengikuti tempo yang diharapkan sistem lain.
    grantBossRushProgress(index);

    // Upgrade tiap 5 boss, bukan tiap boss — player harus bertahan lebih lama.
    if (index % BOSS_RUSH_UPGRADE_EVERY === 0) {
      game.pendingBossRewards += 1;
      showToast(`BOSS ${index} · ${BOSS_RUSH_UPGRADE_EVERY} BOSS TUMBANG — PILIH UPGRADE`);
    }

    grantBossRushTitle(index);

    if (index >= BOSS_RUSH_TOTAL) {
      rush.won = true;
      winBossRush();
      return;
    }
    game.wave = Math.min(BOSS_RUSH_TOTAL, index + 1);
    rush.gap = BOSS_RUSH_GAP_SECONDS;
    const next = bossRushRankFor(game.wave);
    showToast(`BOSS ${game.wave}/${BOSS_RUSH_TOTAL} · RANK ${next.rank} · ${next.label} MENDEKAT`);
  }

  // Level dinaikkan ke level yang DIHARAPKAN pada titik ini, bukan ditambah
  // sekian XP mentah. Menambah XP mentah rapuh: satu perubahan pada kurva xpNeed
  // langsung membuat player tertinggal jauh dan seluruh skill terkunci.
  function grantBossRushProgress(index) {
    const p = game.player;
    const expected = Math.max(1, Math.round(2 + index * BALANCE.expectedLevelsPerWave));
    let guard = 0;
    while (p.level < expected && guard++ < 200) gainXp(p.xpNeed - p.xp + 1);
    // Sedikit napas: boss tidak menjatuhkan orb, jadi pemulihannya diberikan
    // langsung. Nilainya kecil supaya tetap ada risiko menumpuk antar boss.
    p.hp = Math.min(p.maxHp, p.hp + p.maxHp * .10);
  }

  // Dua jenderal di awal + mayat boss sepanjang run. Ini desain yang diminta,
  // dan kebetulan tepat: ia menambal satu-satunya lubang yang membuat
  // Necromancer mustahil dimainkan di mode tanpa kroco.
  const BOSS_RUSH_NECRO_GENERALS = 2;
  function spawnBossRushCorpses(boss) {
    // Mayat boss bernilai jauh lebih tinggi dari mayat kroco: satu boss memberi
    // beberapa bibit sekaligus, dengan sourceHp besar supaya unit bangkitannya
    // sepadan dengan lawan yang akan dihadapi.
    const seeds = 4 + Math.floor((boss.rushIndex || 1) / 12);
    for (let i = 0; i < seeds; i++) {
      const a = (i / seeds) * TAU;
      game.corpses.push({
        x: clamp(boss.x + Math.cos(a) * (40 + i * 12), 60, WORLD.width - 60),
        y: clamp(boss.y + Math.sin(a) * (40 + i * 12), 60, WORLD.height - 60),
        life: 26, sourceHp: Math.max(90, boss.maxHp * .012), quality: 2,
        r: 13, color: boss.color || '#9f7', spin: 0,
        bossKind: boss.bossKind || null, bossCharacter: boss.bossCharacter || null,
        bossName: boss.bossName || null, bossRole: boss.bossRole || null,
        isHeroEcho: !!boss.isHeroEcho
      });
    }
    showToast(`MAYAT ${boss.bossName} SIAP DIBANGKITKAN — TEKAN Q`);
  }

  function grantBossRushTitle(index) {
    const found = BOSS_RUSH_TITLES.find(t => t.at === index);
    if (!found) return;
    game.bossRush.titles.push(found.id);
    saveBossRushRecord(index, found.id);
    showToast(`${found.icon} TITLE DIDAPAT — ${found.name}`);
    flash = Math.max(flash, .55);
    tone(880, .5, 'sine', .06, 700);
  }

  function applyBossRushModifier(boss, id) {
    switch (id) {
      case 'berserk':
        // +100% attack speed = semua timer serangan berjalan dua kali lebih cepat.
        boss.rushAttackRate = (boss.rushAttackRate || 1) * 2;
        break;
      case 'lightning':
        boss.rushLightningTimer = 5;
        break;
      case 'darkness':
        boss.rushDarkness = true;
        break;
      case 'vampiric':
        boss.rushVampiric = true;
        break;
      case 'shielded':
        // Lima lapis: tiap lapis menyerap sebagian HP maksimum dan harus dipecah
        // satu per satu, jadi burst besar tidak bisa melewati semuanya sekaligus.
        boss.rushShieldLayers = 5;
        boss.barrierMax = Math.max(boss.barrierMax || 0, boss.maxHp * .12);
        boss.barrier = boss.barrierMax;
        break;
      case 'undying':
        boss.rushRevivesLeft = 1;
        break;
      case 'domain':
        boss.rushDomain = true;
        boss.rushDomainRadius = Math.min(WORLD.width, WORLD.height) * .48;
        break;
    }
  }

  function spawnPickup(x, y) {
    const roll=Math.random();
    if(roll<.045)game.pickups.push({x,y,type:'med',r:10,life:14,spin:0});
    else if(roll<.070)game.pickups.push({x,y,type:'shield',r:10,life:14,spin:0});
    else if(roll<.084)game.pickups.push({x,y,type:'magnetAll',r:11,life:15,spin:0});
    else if(roll<.106)game.pickups.push({x,y,type:'xpBoost',multiplier:2,r:11,life:15,spin:0});
    else if(roll<.118)game.pickups.push({x,y,type:'xpBoost',multiplier:3,r:11,life:15,spin:0});
    else if(roll<.124)game.pickups.push({x,y,type:'xpBoost',multiplier:4,r:11,life:15,spin:0});
    else if(roll<.127)game.pickups.push({x,y,type:'xpBoost',multiplier:5,r:12,life:15,spin:0});

    // Potion memakai lemparan SENDIRI, bukan sisa peluang setelah band di atas.
    // Kalau ikut `roll` yang sama, peluang tiap potion jadi bersyarat (harus
    // meleset dari med/shield/xpBoost dulu) dan angkanya tidak lagi sama dengan
    // yang tertulis di ITEM_DEFS. Hidupnya juga lebih panjang dari pickup biasa
    // supaya tidak keburu hilang di tengah kerumunan.
    let itemRoll=Math.random();
    for(const def of Object.values(ITEM_DEFS)){
      if(itemRoll<def.chance){
        game.pickups.push({x,y,type:'item',itemType:def.id,r:12,life:22,spin:0});
        break;
      }
      itemRoll-=def.chance;
    }
  }

  function nearestEnemyWithin(range = Infinity) {
    const p = game.player;
    let best = null, bestD = range;
    for (const e of game.enemies) {
      if (e.dead) continue;
      const d = distance(p.x, p.y, e.x, e.y);
      if (d < bestD) { bestD = d; best = e; }
    }
    return best;
  }

  function gainShadowEnergy(amount, label=false) {
    const p=game.player;
    if(p.character!=='shadow'||amount<=0)return;
    const storm=p.shadowShurikenTime>0?1.7:1;
    p.shadowEnergy=Math.min(p.shadowEnergyMax,(p.shadowEnergy||0)+amount*storm);
    if(p.shadowEnergy+0.001>=p.shadowEnergyMax&&p.perfectEclipseTime<=0){
      p.shadowEnergy=0;
      p.perfectEclipseTime=7+Math.min(8,(p.markMastery||0)*.25+Math.max(1,p.skills.nova.level||1)*.18);
      p.ascensionTime=Math.max(p.ascensionTime,p.perfectEclipseTime);
      p.invuln=Math.max(p.invuln,.42);
      p.dashTimer=0;
      for(const skill of Object.values(p.skills))skill.timer=Math.max(0,skill.timer-1.5);
      addRingEffect(p.x,p.y,260+Math.max(1,p.skills.nova.level||1)*10,'#bb86ff',.72,11);
      burst(p.x,p.y,'#bb86ff',48,430,6);
      showToast(`PERFECT ECLIPSE · ${p.perfectEclipseTime.toFixed(1)}s`);
      tone(85,.55,'sawtooth',.065,650);
    }else if(label)floatingText(p.x,p.y-38,`SHADOW ENERGY ${Math.floor(p.shadowEnergy)}%`,'#d9b8ff',12);
  }

  function forceShadowDecoyAggro(duration=6) {
    const p=game.player;
    if(p.character!=='shadow'||!p.shadowClones?.length)return;
    p.shadowDecoyTime=Math.max(p.shadowDecoyTime||0,duration);
    let index=0;
    for(const enemy of game.enemies){
      if(enemy.dead||enemy.type==='boss')continue;
      const clone=p.shadowClones[index++%p.shadowClones.length];
      enemy.tauntClone=clone;
      enemy.tauntTimer=Math.max(enemy.tauntTimer||0,duration);
    }
  }

  function applyShadowMark(enemy, amount = 1) {
    if (!enemy || enemy.dead) return;
    const p = game.player;
    const threshold = enemy.type === 'boss' ? Math.max(7, 9 - (p.ascensionTime > 0 && p.skills.tempest.level >= 6 ? 1 : 0)) : Math.max(5, 6 - (p.ascensionTime > 0 && p.skills.tempest.level >= 6 ? 1 : 0));
    enemy.shadowMarks = (enemy.shadowMarks || 0) + amount;
    gainShadowEnergy(amount*(1.25+(p.markMastery||0)*.035));
    if (enemy.shadowMarks >= threshold) {
      enemy.shadowMarks = 0;
      enemy.exposedTimer = 4 + p.markMastery * 0.28;
      enemy.wasExposed = true;
      const burstRadius=64+(p.markMastery||0)*3;
      areaDamage(enemy.x,enemy.y,burstRadius,playerDamage(.30+(p.markMastery||0)*.025),{skill:true,shadowSkill:true,noCrit:true,noChain:true,knockback:20});
      gainShadowEnergy(7+(p.markMastery||0)*.35);
      floatingText(enemy.x, enemy.y - enemy.r - 10, 'ECLIPSE BURST', '#d9b8ff', 13);
      addRingEffect(enemy.x, enemy.y, enemy.r + 22, '#bb86ff', 0.35, 4);
    }
  }

  function registerShadowSequence(step) {
    const p = game.player;
    if (p.character !== 'shadow' || p.executionRhythm <= 0) return;
    const expected = ['shuriken', 'dash', 'blade', 'skill'][p.sequenceStep];
    if (step === expected && p.sequenceTimer > 0) p.sequenceStep++;
    else if (step === 'shuriken') p.sequenceStep = 1;
    else p.sequenceStep = 0;
    p.sequenceTimer = 3.2;
    if (p.sequenceStep >= 4) {
      p.rhythmTime = 3.5 + p.executionRhythm * 0.35;
      p.sequenceStep = 0;
      showToast('EXECUTION RHYTHM!');
    }
  }

  function fireShadowShuriken(target=null,forceCrit=false,damageMult=1,countBonus=0){
    const p=game.player;
    const aim=target||getAttackAim(760);
    const base=angleTo(p.x,p.y,aim.x,aim.y);
    const count=Math.min(8,1+countBonus+Math.floor((p.shurikenTechnique||0)/5));
    for(let i=0;i<count;i++){
      const a=base+(i-(count-1)/2)*.10;
      game.bullets.push({
        x:p.x+Math.cos(a)*18,y:p.y+Math.sin(a)*18,
        vx:Math.cos(a)*p.bulletSpeed,vy:Math.sin(a)*p.bulletSpeed,speed:p.bulletSpeed,
        r:5+(forceCrit?1.5:0),life:.86+p.shurikenTechnique*.028,
        damage:p.shurikenDamage*(1+p.shurikenTechnique*.075)*p.damageAmp*damageMult,
        pierce:p.pierce+(p.shurikenTechnique>=4?1:0),player:true,
        homing:Math.max(p.homing,forceCrit?1.4:0),homingRange:620,
        shadowMark:1,shadowProjectile:true,forceCrit,
        bounce:p.shurikenTechnique>=7?1:0,
        split:p.shurikenTechnique>=10?1:0,
        color:forceCrit?'#f3e7ff':'#b58cff'
      });
    }
    tone(forceCrit?760:540,.04,'triangle',.02,-80);
  }

  function shootShadow() {
    const p=game.player;
    if(p.shootTimer>0||p.dashDuration>0)return;

    const bladeRange=p.bladeRange+p.bladeDiscipline*5;
    const nearbyTarget=nearestEnemyWithin(bladeRange+28);

    // Blade selalu aktif otomatis ketika ada lawan yang mendekat.
    if(nearbyTarget){
      const asc=p.ascensionTime>0?1.25+Math.max(0,p.skills.tempest.level-1)*.05:1;
      const rhythmRate=p.rhythmTime>0?Math.max(.58,.82-p.executionRhythm*.025):1;
      p.shootTimer=Math.max(.11,.32*(p.fireRate/.42))*rhythmRate/asc;
      const base=angleTo(p.x,p.y,nearbyTarget.x,nearbyTarget.y);
      const arc=p.bladeArc+p.bladeDiscipline*.04;
      const backstab=p.postDashTimer>0;
      let hits=0;
      for(const e of game.enemies){
        if(e.dead)continue;
        const d=distance(p.x,p.y,e.x,e.y);
        if(d>bladeRange+e.r)continue;
        const ea=angleTo(p.x,p.y,e.x,e.y);
        const diff=Math.abs(((ea-base+Math.PI*3)%TAU)-Math.PI);
        if(diff<=arc*.5){
          applyShadowMark(e,2);
          damageEnemy(
            e,
            p.bladeDamage*(1+p.bladeDiscipline*.08)*(backstab?1.28:1)*p.damageAmp,
            e.x,e.y,
            {shadowBasic:true,backstab}
          );
          hits++;
        }
      }
      game.effects.push({type:'slash',x:p.x,y:p.y,angle:base,radius:bladeRange,arc,color:'#e2d2ff',life:.18,maxLife:.18});
      if(hits){
        registerShadowSequence('blade');
        echoShadowBasicFromClones('blade',nearbyTarget);
      }
      return;
    }

    p.shootTimer=p.fireRate;
    fireShadowShuriken(null,p.nextShurikenCritical,1);
    if(p.nextShurikenCritical){
      p.nextShurikenCritical=false;
      floatingText(p.x,p.y-24,'PHANTOM CRIT','#fff0b8',14);
    }
    registerShadowSequence('shuriken');
    echoShadowBasicFromClones('shuriken');
  }

  function sorcererInDomain() {
    const p=game?.player;
    return !!(p?.character==='sorcerer' && game.fields?.some(f=>f.type==='domain'&&distance(f.x,f.y,p.x,p.y)<f.r));
  }

  // Infinity sengaja menjadi lapisan ruang yang rapat di sekitar tubuh.
  // Radius tidak lagi membesar bersama level atau Domain.
  function infinityRadius(p=game.player) {
    return Math.max(48, p.r * 4.15);
  }

  function grantSorcererGuard(amount, label=false) {
    const p=game.player;
    if(p.character!=='sorcerer'||amount<=0)return;
    const bonusCap=p.maxHp*(.20+(p.limitlessBody||0)*.018+(p.infinityMastery||0)*.002);
    const cap=Math.max(p.barrierMax,p.barrierMax+bonusCap);
    p.barrier=Math.min(cap,p.barrier+amount);
    if(label&&amount>=3)floatingText(p.x,p.y-30,`GUARD +${Math.ceil(amount)}`,'#9ec8ff',12);
  }

  function triggerSixEyesFocus(force=1) {
    const p=game.player;
    if(p.character!=='sorcerer')return;
    const rank=p.sixEyes||0;
    const cycle=p.limitlessCycle||0;
    const mana=8+rank*2.2+cycle*.8+force*2;
    p.mana=Math.min(p.maxMana,p.mana+mana);
    const cd=0.45+rank*.12+cycle*.06+force*.12;
    for(const skill of Object.values(p.skills))skill.timer=Math.max(0,skill.timer-cd);
    p.domainCooldown=Math.max(0,p.domainCooldown-cd*.8);
    grantSorcererGuard(5+rank*1.5+(p.limitlessBody||0)*1.2+force*2,true);
    p.hp=Math.min(p.maxHp,p.hp+p.maxHp*(.006+rank*.0008));
    p.sixEyesFocusCount=(p.sixEyesFocusCount||0)+1;
    floatingText(p.x,p.y-46,'SIX EYES FOCUS','#c9ddff',13);
    tone(720,.07,'sine',.018,160);
  }

  function sorcererWaveManaMultiplier(wave=game?.wave||1){
    // Sorcerer sekarang langsung playable. Early cost lebih murah dan makin efisien di late game.
    const tier=Math.floor(Math.max(0,wave-1)/5);
    return Math.max(.28,.72*Math.pow(.88,tier));
  }

  // Bobot "seberapa early" permainan: 1 di wave 1, meluruh linear ke 0 di wave 20.
  // Dipakai bersama oleh seluruh surcharge early-game Sorcerer supaya semuanya
  // mendarat tepat di nilai normal pada wave yang sama.
  function sorcererEarlyRamp(wave = game?.wave || 1) {
    return clamp((20 - wave) / 19, 0, 1);
  }

  // Infinity terlalu OP di early game (bisa dinyalakan permanen tanpa risiko nyata).
  // Biaya tekanannya 2.6x di wave 1 dan normal di wave 20 — persis ekspektasi
  // "wave 20 Infinity sudah mulai irit".
  function infinityPressureCostMultiplier(wave = game?.wave || 1) {
    return 1 + 1.6 * sorcererEarlyRamp(wave);
  }

  // Early game Sorcerer dulu terlalu murah — skill bisa di-spam sejak wave 1.
  // Sekarang ada surcharge 2.2x di wave 1 yang meluruh sampai normal di wave 20.
  // Purple dan Domain dapat pengali `heavy` tambahan, tapi tetap sengaja dijaga
  // agar masih bisa di-cast dengan mana penuh (bukan dikunci total).
  function sorcererEarlyCostMultiplier(wave = game?.wave || 1) {
    return 1 + 1.2 * sorcererEarlyRamp(wave);
  }
  // Fraksi mana yang dibutuhkan Domain: 88% di wave 1, tepat 65% di wave 20.
  function domainManaFraction(wave = game?.wave || 1) {
    return .65 + .23 * sorcererEarlyRamp(wave);
  }
  // Kalau Six Eyes sudah dimiliki, seluruh cooldown skill Sorcerer naik (kecuali
  // Infinity yang memang toggle tanpa cooldown). Six Eyes Focus mengembalikan
  // cooldown terus-menerus, jadi tanpa ini kombinasinya kelewat kuat di early.
  function sorcererSixEyesCooldownPenalty(p = game?.player) {
    if (!p || p.character !== 'sorcerer' || !(p.sixEyes > 0)) return 1;
    return 1 + Math.min(.55, p.sixEyes * .055);
  }

  function manaCost(base, heavy = false) {
    const p=game.player;
    const sixEyesEfficiency=Math.pow(.91,p.sixEyes||0);
    const limitlessEfficiency=Math.pow(.965,p.limitlessCycle||0);
    const domainEfficiency=sorcererInDomain()?.28:1;
    const early=heavy
      ? 1+(sorcererEarlyCostMultiplier()-1)*1.6
      : sorcererEarlyCostMultiplier();
    return base*Math.max(.06,sixEyesEfficiency*limitlessEfficiency*domainEfficiency)*sorcererWaveManaMultiplier()*early;
  }

  function spendMana(base, ignoreSixEyes=false, heavy=false) {
    const p=game.player;
    const cost=ignoreSixEyes?base:manaCost(base,heavy);
    if (p.mana + 0.001 < cost) { showToast('MANA TIDAK CUKUP'); tone(90,.12,'square',.025,-20); return false; }
    p.mana -= cost; return true;
  }

  function sorcererProjectileCount(p=game.player) {
    // Natural progression: LV 1 = 1, LV 5 = 2, LV 10 = 3, dst. Maksimum 8.
    // Split Chamber tetap berguna sebagai bonus percepatan menuju cap.
    return Math.min(6, 1 + Math.floor(p.level / 8) + Math.max(0, (p.projectiles || 1) - 1));
  }



  function fighterLowHpPower(p=game.player) {
    if (p.character !== 'fighter') return 1;
    const missing = 1 - clamp(p.hp / Math.max(1, p.maxHp), 0, 1);
    return 1 + missing * Math.min(1.35, .22 + (p.berserkerSpirit || 0) * .035);
  }

  function fighterBlackFlashChance(p=game.player, bonus=0) {
    const masteryBase = Math.min(.18, (p.blackFlashMastery || 0) * .012);
    const timeBase = Math.min(.06, (p.neverGiveUpStacks || 0) * .0015 + (p.neverGiveUp || 0) * .002);
    const cappedBase = Math.min(.20, .02 + masteryBase + timeBase);
    const jackpot = p.jackpotTime > 0 ? .15 + (p.jackpotFever || 0) * .003 : 0;
    return Math.min(.82, cappedBase + jackpot + bonus + (p.blackFlashPrimed || 0));
  }

  function fighterHeal(amount, label=false) {
    const p=game.player;
    if(p.character!=='fighter'||amount<=0)return;
    const timeAmp=1+(p.neverGiveUpStacks||0)*.012+(p.neverGiveUp||0)*.018;
    const lowHpAmp=fighterLowHpPower(p);
    const heal=amount*p.healingAmp*timeAmp*lowHpAmp*survivalHealingMultiplier(p);
    p.hp=Math.min(p.maxHp,p.hp+heal);
    if(label&&heal>=1)floatingText(p.x,p.y-32,`HEAL +${Math.ceil(heal)}`,'#ff9bad',13);
  }

  function meleeTargetsInArc(x,y,angle,range,arc,maxTargets=Infinity) {
    const result=[];
    for(const enemy of game.enemies){
      if(enemy.dead)continue;
      const d=distance(x,y,enemy.x,enemy.y);
      if(d>range+enemy.r)continue;
      const ea=angleTo(x,y,enemy.x,enemy.y);
      const diff=Math.abs(((ea-angle+Math.PI*3)%TAU)-Math.PI);
      if(diff<=arc*.5)result.push({enemy,d});
    }
    result.sort((a,b)=>a.d-b.d);
    return result.slice(0,maxTargets).map(item=>item.enemy);
  }

  function fighterStrikeEnemy(enemy,damage,options={}) {
    const p=game.player;
    const primed=p.blackFlashPrimed||0;
    const blackFlash=!!options.forceBlackFlash||Math.random()<fighterBlackFlashChance(p,options.bonusChance||0);
    if(primed>0)p.blackFlashPrimed=0;
    const flashMult=blackFlash?(4+(p.blackFlashMastery||0)*.11):1;
    const dealt=damageEnemy(enemy,damage*flashMult,enemy.x,enemy.y,{
      skill:!!options.skill,noChain:true,
      forceCrit:blackFlash||options.forceCrit,
      noCrit:blackFlash
    });
    if(dealt>0)p.fighterCombatTime=Math.max(p.fighterCombatTime||0,2.8);
    if(options.knockback&&enemy.type!=='boss'){
      const a=angleTo(p.x,p.y,enemy.x,enemy.y);
      enemy.x+=Math.cos(a)*options.knockback;
      enemy.y+=Math.sin(a)*options.knockback;
    }
    if(options.stun)enemy.stunTimer=Math.max(enemy.stunTimer||0,options.stun*(enemy.type==='boss'?.22:1));
    if(blackFlash){
      const radius=(118+(p.blackFlashMastery||0)*4)*(p.jackpotTime>0?1.28:1);
      areaDamage(enemy.x,enemy.y,radius,damage*(1.05+(p.blackFlashMastery||0)*.055)*(p.jackpotTime>0?1.75:1),{
        skill:true,noCrit:true,noChain:true,knockback:36
      });
      fighterHeal(p.maxHp*.05,true);
      p.shieldLayerTimer=Math.max(0,p.shieldLayerTimer-(2.5+(p.blackFlashMastery||0)*.08));
      p.shieldRegenBoostTime=Math.max(p.shieldRegenBoostTime,3.2);
      p.dashTimer=Math.max(0,p.dashTimer-(.65+(p.blackFlashMastery||0)*.025));
      floatingText(enemy.x,enemy.y-enemy.r-18,'BLACK FLASH!','#ff335f',19);
      addRingEffect(enemy.x,enemy.y,radius,'#ff335f',.48,9);
      burst(enemy.x,enemy.y,'#13060a',34,390,6);
      burst(enemy.x,enemy.y,'#ff335f',24,330,4);
      shake=Math.max(shake,14);
      tone(72,.16,'square',.065,520);
    }
    return dealt;
  }

  function shootFighter() {
    const p=game.player;
    if(p.shootTimer>0||p.dashDuration>0)return;
    const aim=getAttackAim(230);
    const base=angleTo(p.x,p.y,aim.x,aim.y);
    const step=p.brawlerCombo%4;
    p.brawlerCombo=(p.brawlerCombo+1)%4;
    const jackpotRate=p.jackpotTime>0?Math.max(.42,.50-(p.jackpotFever||0)*.006):1;
    const lowRate=1/Math.max(1,fighterLowHpPower(p)*(.92+(p.berserkerSpirit||0)*.006));
    p.shootTimer=Math.max(.075,p.fireRate*jackpotRate*lowRate);
    const heavy=step===3;
    const kick=step===2;
    const range=heavy?118:kick?100:86;
    const arc=heavy?1.72:kick?1.46:1.18;
    const damage=playerDamage(heavy?1.48:kick?1.08:.88);
    const targets=meleeTargetsInArc(p.x,p.y,base,range,arc,heavy?6:kick?4:2);
    let hits=0;
    for(const enemy of targets){
      fighterStrikeEnemy(enemy,damage,{
        knockback:heavy?78:kick?38:14,
        stun:heavy?.18:kick?.08:0,
        bonusChance:heavy?.025:0
      });
      hits++;
    }
    if(heavy){
      const r=82+(p.blackFlashMastery||0)*2+(p.jackpotTime>0?34:0);
      areaDamage(p.x+Math.cos(base)*58,p.y+Math.sin(base)*58,r,playerDamage(.42)*(p.jackpotTime>0?1.75:1),{
        skill:true,noCrit:true,noChain:true,knockback:58
      });
      addRingEffect(p.x+Math.cos(base)*58,p.y+Math.sin(base)*58,r,'#ff5577',.25,5);
    }
    game.effects.push({type:'slash',x:p.x,y:p.y,angle:base,radius:range,arc,color:heavy?'#ff335f':'#ff9bad',life:.14,maxLife:.14});
    if(hits)tone(heavy?92:kick?135:175,.05,'square',.026,heavy?250:90);
  }

  function guardianKillRecovery(enemy) {
    const p=game.player;
    if(p.character!=='guardian'||!enemy)return;
    const ratio=guardianSyncRatio(p);
    let percent=enemy.type==='boss'?.03:enemy.elite?.0075:.001;
    if(enemy.type!=='boss')percent*=1+ratio*.65+(p.guardianManifestTime>0?.35:0);
    percent=Math.min(.03,percent);
    const heal=p.maxHp*percent*p.healingAmp;
    p.hp=Math.min(p.maxHp,p.hp+heal);
    p.guardianKillHealing=(p.guardianKillHealing||0)+heal;
    const cdRefund=enemy.type==='boss'?2.5:enemy.elite?.35:.035;
    for(const skill of Object.values(p.skills))skill.timer=Math.max(0,skill.timer-cdRefund);
    gainGuardianSync(enemy.type==='boss'?24:enemy.elite?5:1.5);
    if(enemy.type==='boss'||enemy.elite||game.kills%20===0)floatingText(p.x,p.y-34,`ASTRAL RECOVERY +${(percent*100).toFixed(percent<.01?2:1)}%`,'#b8f6ff',12);
  }

  function guardianSyncRatio(p=game.player) {
    return clamp((p.sync||0)/Math.max(1,p.syncCap||100),0,1);
  }

  function gainGuardianSync(amount) {
    const p=game.player;
    if(p.character!=='guardian'||amount<=0)return;
    const gain=amount*(1+(p.synchronizationMastery||0)*.055);
    p.sync=Math.min(p.syncCap,p.sync+gain);
    p.syncGrace=3.8+(p.synchronizationMastery||0)*.08;
    if(p.sync>=p.syncCap&&!(p.perfectSyncShown)){
      p.perfectSyncShown=true;
      showToast('PERFECT SYNCHRONIZATION · 100%');
      tone(610,.18,'triangle',.04,330);
    }
  }

  function guardianStrike(x,y,angle,damage,options={}) {
    const p=game.player;
    const ratio=guardianSyncRatio(p);
    const perfect=ratio>=.999;
    const scale=1+(p.astralForce||0)*.022+(p.guardianManifestTime>0?.95+(p.manifestation||0)*.018:0);
    const range=(options.range||92)*scale;
    const arc=options.arc||1.35;
    const targets=meleeTargetsInArc(x,y,angle,range,arc,options.maxTargets||5);
    let hits=0;
    for(const enemy of targets){
      const bossBonus=enemy.type==='boss'?(1.22+effectiveRank(p.barrageMastery||0)*.009):1.08;
      const dealt=damageEnemy(enemy,damage*bossBonus,enemy.x,enemy.y,{
        skill:!!options.skill,noChain:true,forceCrit:perfect||options.forceCrit
      });
      if(options.knockback&&enemy.type!=='boss'){
        const a=angleTo(x,y,enemy.x,enemy.y);
        enemy.x+=Math.cos(a)*options.knockback;
        enemy.y+=Math.sin(a)*options.knockback;
      }
      if(options.stun)enemy.stunTimer=Math.max(enemy.stunTimer||0,options.stun*(enemy.type==='boss'?.2:1));
      if(perfect||options.explosive||p.guardianManifestTime>0){
        const radius=(66+(p.astralForce||0)*3.5)*(p.guardianManifestTime>0?1.55:1);
        areaDamage(enemy.x,enemy.y,radius,dealt*(perfect?.48:p.guardianManifestTime>0?.34:.25),{skill:true,noCrit:true,noChain:true,knockback:24});
        addRingEffect(enemy.x,enemy.y,radius,'#63e7ff',.18,3);
      }
      gainGuardianSync(options.syncGain||1);
      hits++;
    }
    if(targets.length)game.effects.push({type:'slash',x,y,angle,radius:range,arc,color:perfect?'#ffffff':'#63e7ff',life:.14,maxLife:.14});
    return hits;
  }

  function shootGuardian() {
    const p=game.player;
    if(p.shootTimer>0||p.dashDuration>0)return;
    const aim=getAttackAim(260);
    const base=angleTo(p.x,p.y,aim.x,aim.y);
    const step=p.brawlerCombo%4;
    p.brawlerCombo=(p.brawlerCombo+1)%4;
    const ratio=guardianSyncRatio(p);
    const perfect=ratio>=.999;
    const manifestRate=p.guardianManifestTime>0?Math.max(.34,.58-(p.manifestation||0)*.007):1;
    const syncRate=Math.max(.52,1-ratio*(.26+(p.synchronizationMastery||0)*.006));
    p.shootTimer=Math.max(.065,p.fireRate*manifestRate*syncRate);
    const heavy=step===3;
    const kick=step===2;
    const mult=heavy?1.72:kick?1.26:.96;
    const syncPower=1+ratio*(.55+(p.synchronizationMastery||0)*.018);
    guardianStrike(p.x,p.y,base,playerDamage(mult)*syncPower,{
      range:heavy?112:kick?98:84,arc:heavy?1.65:1.28,
      maxTargets:heavy?5:3,knockback:heavy?70:kick?32:12,
      explosive:heavy||perfect,syncGain:1.2
    });
    const ga=angleTo(p.guardianX,p.guardianY,aim.x,aim.y);
    guardianStrike(p.guardianX,p.guardianY,ga,playerDamage(mult*.96)*syncPower,{
      range:heavy?126:96,arc:heavy?1.72:1.38,
      maxTargets:heavy?6:4,knockback:heavy?74:22,
      explosive:heavy||perfect,syncGain:1.05
    });
    if(heavy)addRingEffect((p.x+p.guardianX)/2,(p.y+p.guardianY)/2,78+(p.astralForce||0)*3,'#63e7ff',.24,5);
    tone(perfect?720:heavy?135:260,.045,'triangle',.024,perfect?220:70);
  }


  function curseEnergyRatio(p=game.player) {
    return clamp((p.curseEnergy||0)/Math.max(1,p.maxCurseEnergy||100),0,1);
  }

  function cursedRadius(base,p=game.player) {
    return base*(1+curseEnergyRatio(p)*.12+effectiveRank(p.curseEnergyMastery||0)*.006+(p.trueKingTime>0?.08:0));
  }

  function gainCurseEnergy(amount, combat=true, label=false) {
    const p=game.player;
    if(p.character!=='cursedking'||amount<=0)return;
    const gain=amount*(1+effectiveRank(p.curseEnergyMastery||0)*.025+effectiveRank(p.kingsBody||0)*.008);
    p.curseEnergy=Math.min(p.maxCurseEnergy,p.curseEnergy+gain);
    if(combat)p.curseCombatTimer=Math.max(p.curseCombatTimer,4.6+effectiveRank(p.curseEnergyMastery||0)*.04);
    if(label)floatingText(p.x,p.y-36,`CURSE +${Math.ceil(gain)}`,'#ff7b88',11);
    if(p.curseEnergy>=p.maxCurseEnergy-.001&&!p.curseFullShown){
      p.curseFullShown=true;
      showToast('CURSE ENERGY PENUH · SIAPKAN COMBO / DOMAIN');
      tone(92,.18,'sawtooth',.035,180);
    }
    if(p.curseEnergy<p.maxCurseEnergy*.82)p.curseFullShown=false;
  }

  function applyCurseMark(enemy,stacks=1) {
    if(!enemy||enemy.dead||game.player.character!=='cursedking')return 0;
    const before=enemy.curseMarks||0;
    enemy.curseMarks=Math.min(8,before+Math.max(0,stacks));
    if(before<3&&enemy.curseMarks>=3)floatingText(enemy.x,enemy.y-enemy.r-12,'ANATOMY EXPOSED','#ff9aa6',12);
    return enemy.curseMarks-before;
  }

  function consumeCurseMarks(enemy,maxCount=8) {
    if(!enemy||enemy.dead)return 0;
    const consumed=Math.min(maxCount,enemy.curseMarks||0);
    enemy.curseMarks=Math.max(0,(enemy.curseMarks||0)-consumed);
    return consumed;
  }

  function registerCursedSequence(step) {
    const p=game.player;
    if(p.character!=='cursedking')return;
    const expected=['grid','cleave','furnace'][p.cursedSequenceStep||0];
    if(step===expected&&(p.cursedSequenceStep===0||p.cursedSequenceTimer>0))p.cursedSequenceStep++;
    else if(step==='grid')p.cursedSequenceStep=1;
    else p.cursedSequenceStep=0;
    p.cursedSequenceTimer=6.5;
    if(p.cursedSequenceStep>=3){
      p.cursedSequenceStep=0;
      p.trueKingTime=Math.max(p.trueKingTime,5.5+effectiveRank(p.curseEnergyMastery||0)*.08);
      p.curseEnergy=Math.min(p.maxCurseEnergy,p.curseEnergy+18);
      p.skills.nova.timer=Math.max(0,p.skills.nova.timer-2.2);
      p.skills.singularity.timer=Math.max(0,p.skills.singularity.timer-2.2);
      p.hp=Math.min(p.maxHp,p.hp+p.maxHp*(.035+effectiveRank(p.kingsBody||0)*.001));
      showToast('KING’S FLOW · GRID → CLEAVE → FURNACE');
      addRingEffect(p.x,p.y,150,'#ff243f',.55,8);
      tone(70,.36,'sawtooth',.055,420);
    }
  }

  function healCursedKing(percent=.05,label=true,barrierScale=.55) {
    const p=game.player;
    if(p.character!=='cursedking'||percent<=0)return 0;
    const kingAmp=p.trueKingTime>0?1.35:1;
    const amount=p.maxHp*percent*(1+effectiveRank(p.kingsBody||0)*.012)*kingAmp*survivalHealingMultiplier(p);
    const before=p.hp;
    p.hp=Math.min(p.maxHp,p.hp+amount);
    const healed=p.hp-before;
    const overflow=Math.max(0,amount-healed);
    p.barrierMax=Math.max(p.barrierMax,p.maxHp*(.16+effectiveRank(p.kingsBody||0)*.006));
    p.barrier=Math.min(p.barrierMax+p.maxHp*.18,p.barrier+amount*barrierScale+overflow*.7);
    if(label)floatingText(p.x,p.y-38,`REVERSE CURSE +${Math.ceil(healed)}`,'#ffb0b8',13);
    return healed;
  }

  // Apakah Cursed King sedang berdiri di dalam Dismantle Territory miliknya.
  // Di dalamnya: dash 1 detik dan damage +20%.
  function inDismantleTerritory(p=game?.player){
    if(!p||p.character!=='cursedking')return false;
    return !!game.fields?.some(f=>f.type==='dismantleGrid'&&f.life>0&&distance(f.x,f.y,p.x,p.y)<f.r);
  }

  // Menempelkan burn ke musuh. DPS dan durasi mengambil nilai terbesar supaya
  // sumber api yang lebih kuat tidak tertimpa oleh yang lemah.
  function applyBurn(enemy,dps,duration){
    if(!enemy||enemy.dead||!(dps>0))return;
    enemy.burnDps=Math.max(enemy.burnDps||0,dps);
    enemy.burnTimer=Math.max(enemy.burnTimer||0,duration);
  }

  // Seberapa kuat Divine Flame saat ini. Dipakai bersama oleh basic attack,
  // ledakan projectile, dan Malevolent Shrine.
  function divineFlameState(p=game?.player){
    if(!p||p.character!=='cursedking'||!(p.divineFlameTime>0))return null;
    const level=Math.max(1,p.divineFlameLevel||1);
    const mastery=effectiveRank(p.divineFlameMastery||0);
    return {
      level,mastery,
      projectiles:Math.min(6,1+Math.floor(level/2)+Math.floor(mastery*.18)),
      burnDps:playerDamage(.055+level*.010+mastery*.0022),
      burnTime:2.6+level*.20+mastery*.07,
      zoneLife:2.4+level*.16+mastery*.06,
      zoneDamage:playerDamage(.040+level*.005+mastery*.0016)
    };
  }

  // Ledakan projectile Divine Flame: damage area, burn ke semua yang kena, lalu
  // meninggalkan zona `cursedFlame` yang membakar dan memperlambat.
  function detonateDivineFlame(b){
    const level=b.flameLevel||1,mastery=b.flameMastery||0;
    const radius=cursedRadius(140+level*11+mastery*4);
    const burnDps=playerDamage(.055+level*.010+mastery*.0022);
    const burnTime=2.6+level*.20+mastery*.07;

    areaDamage(b.x,b.y,radius,b.damage*.65,{skill:true,noCrit:true,knockback:38});
    for(const e of game.enemies){
      if(e.dead||distance(b.x,b.y,e.x,e.y)>radius+e.r)continue;
      applyBurn(e,burnDps,burnTime);
      e.slowTimer=Math.max(e.slowTimer||0,1.1);
      e.slowAmount=Math.max(e.slowAmount||0,.24+mastery*.004);
      applyCurseMark(e,1);
    }

    const zoneLife=2.4+level*.16+mastery*.06;
    game.fields.push({
      type:'cursedFlame',x:b.x,y:b.y,r:radius*.92,
      life:zoneLife,maxLife:zoneLife,tick:0,
      damage:playerDamage(.040+level*.005+mastery*.0016),
      burnDps,burnTime,level,mastery,color:'#ff8a3d'
    });

    addRingEffect(b.x,b.y,radius,'#ff8a3d',.36,7);
    burst(b.x,b.y,'#ffb066',20,240,3.4);
    shake=Math.max(shake,4);
    tone(140,.06,'sawtooth',.020,-60);
  }

  function cursedSlashLine(x1,y1,x2,y2,width,damage,options={}) {
    const p=game.player;
    let hits=0,total=0,marksConsumed=0;
    const maxTargets=options.maxTargets||Infinity;
    const candidates=[];
    for(const enemy of game.enemies){
      if(enemy.dead)continue;
      const d=pointSegmentDistance(enemy.x,enemy.y,x1,y1,x2,y2);
      if(d<=width+enemy.r)candidates.push({enemy,d,along:distance(x1,y1,enemy.x,enemy.y)});
    }
    candidates.sort((a,b)=>a.along-b.along);
    for(const item of candidates.slice(0,maxTargets)){
      const enemy=item.enemy;
      const consumed=options.consumeMarks?consumeCurseMarks(enemy,options.maxConsume||8):0;
      marksConsumed+=consumed;
      let mult=enemy.type==='boss'?(options.bossMult??.92):1;
      if(consumed)mult*=1+consumed*(options.perMark??.06);
      // ADAPTIVE: damage tambahan berdasarkan max HP target — ini yang membuatnya
      // jadi boss killer. Di-cap relatif damage dasar agar musuh kecil tidak
      // memberi angka absurd dan boss tetap tidak bisa dihapus sekali tebas.
      let bonus=0;
      if(options.hpScaling>0){
        const pct=enemy.type==='boss'?options.hpScaling*.35:options.hpScaling;
        bonus=Math.min(enemy.maxHp*pct,damage*(options.hpScalingCap??6));
      }
      const dealt=damageEnemy(enemy,damage*mult+bonus,enemy.x,enemy.y,{
        skill:!!options.skill,noChain:true,forceCrit:!!options.forceCrit,
        ignoreBarrier:!!options.ignoreBarrier,noCrit:!!options.noCrit
      });
      if(!enemy.dead&&options.burn)applyBurn(enemy,options.burn.dps,options.burn.time);
      if(!enemy.dead&&options.slow){
        enemy.slowTimer=Math.max(enemy.slowTimer||0,options.slow.time);
        enemy.slowAmount=Math.max(enemy.slowAmount||0,options.slow.amount);
      }
      if(!enemy.dead&&options.marks)applyCurseMark(enemy,options.marks);
      if(options.knockback&&enemy.type!=='boss'){
        const a=angleTo(x1,y1,x2,y2);enemy.x+=Math.cos(a)*options.knockback;enemy.y+=Math.sin(a)*options.knockback;
      }
      if(options.stun)enemy.stunTimer=Math.max(enemy.stunTimer||0,options.stun*(enemy.type==='boss'?.18:1));
      hits++;total+=dealt||0;
    }
    // Visual tebasan: bilah runcing, bukan garis lurus berlebar rata.
    const color=options.color||(p.trueKingTime>0?'#fff1f2':'#ff3b52');
    const bladeWidth=Math.max(9,width*1.15);
    const life=options.bladeLife||.26;
    const curve=options.curve??bladeWidth*.30;
    addBladeEffect(x1,y1,x2,y2,color,bladeWidth,life,curve);
    if(options.cross){
      // Tebasan enhanced: dua bilah menyilang membentuk X.
      const a=Math.atan2(y2-y1,x2-x1);
      const len=distance(x1,y1,x2,y2);
      const mx=(x1+x2)/2,my=(y1+y2)/2;
      const ca=a+(options.crossAngle||Math.PI/2.7);
      addBladeEffect(
        mx-Math.cos(ca)*len*.46,my-Math.sin(ca)*len*.46,
        mx+Math.cos(ca)*len*.46,my+Math.sin(ca)*len*.46,
        color,bladeWidth*.82,life*.92,-curve*.8
      );
    }
    if(hits)gainCurseEnergy(Math.min(5,hits*(options.energyPerHit||.38)),true);
    return {hits,total,marksConsumed};
  }

  function collapseDismantleGrid(field,level=Math.max(1,game.player.skills.singularity.level||1)) {
    if(!field||field.life<=0)return false;
    const p=game.player;
    const targets=game.enemies.filter(e=>!e.dead&&distance(field.x,field.y,e.x,e.y)<field.r+e.r);
    for(const enemy of targets){
      damageEnemy(enemy,playerDamage(.58+level*.055+effectiveRank(p.endlessSlashes||0)*.010),enemy.x,enemy.y,{skill:true,noCrit:true,noChain:true,ignoreBarrier:true});
      applyCurseMark(enemy,2);
      enemy.slowTimer=Math.max(enemy.slowTimer||0,1.1);enemy.slowAmount=Math.max(enemy.slowAmount||0,.28);
    }
    for(let n=0;n<7;n++){
      const a=n/7*TAU+game.time*.2;
      addLineEffect(field.x-Math.cos(a)*field.r,field.y-Math.sin(a)*field.r,field.x+Math.cos(a)*field.r,field.y+Math.sin(a)*field.r,'#ff5266',3,.22);
    }
    field.life=0;
    gainCurseEnergy(7+targets.length*.55,true);
    healCursedKing(.045+Math.min(.035,targets.length*.0025),true,.65);
    showToast(`DISMANTLE GRID COLLAPSE · ${targets.length} TARGET`);
    return true;
  }

  function releaseWorldCuttingSlash(skill) {
    const p=game.player;
    const level=Math.max(1,p.worldChantLevel||skill.level||1);
    const aim=getAttackAim(1900);
    const a=Number.isFinite(p.worldChantAngle)?p.worldChantAngle:angleTo(p.x,p.y,aim.x,aim.y);
    const range=cursedRadius(1450+level*52+effectiveRank(p.endlessSlashes||0)*12,p);
    const width=cursedRadius(92+level*6.5+effectiveRank(p.endlessSlashes||0)*2.5,p);
    const ox=p.x-Math.cos(a)*90,oy=p.y-Math.sin(a)*90;
    const ex=clamp(ox+Math.cos(a)*range,50,WORLD.width-50);
    const ey=clamp(oy+Math.sin(a)*range,50,WORLD.height-50);
    const result=cursedSlashLine(ox,oy,ex,ey,width,playerDamage(1.70+level*.18+effectiveRank(p.endlessSlashes||0)*.025),{
      skill:true,consumeMarks:true,maxConsume:8,perMark:.09,bossMult:1.12,ignoreBarrier:true,
      knockback:125,stun:.55,maxTargets:Infinity,energyPerHit:.16,color:'#fff8f8',forceCrit:true
    });

    // World Cut sekarang benar-benar area damage: ruang pecah berulang di sepanjang jalur.
    const impacts=6+Math.min(8,Math.floor(level/2));
    for(let i=0;i<=impacts;i++){
      const t=i/Math.max(1,impacts);
      const x=ox+(ex-ox)*t,y=oy+(ey-oy)*t;
      const radius=cursedRadius(120+level*8+(i===impacts?90:0),p);
      areaDamage(x,y,radius,playerDamage((i===impacts?1.15:.48)+level*(i===impacts?.085:.030)),{
        skill:true,noFalloff:true,noChain:true,ignoreBarrier:true,knockback:i===impacts?155:52
      });
      addRingEffect(x,y,radius,i===impacts?'#ffffff':'#ff5266',i===impacts?.58:.22,i===impacts?10:4);
    }
    for(let offset=-2;offset<=2;offset++){
      const side=offset*width*.34;
      const sx=ox+Math.cos(a+Math.PI/2)*side,sy=oy+Math.sin(a+Math.PI/2)*side;
      const tx=ex+Math.cos(a+Math.PI/2)*side,ty=ey+Math.sin(a+Math.PI/2)*side;
      addLineEffect(sx,sy,tx,ty,offset===0?'#ffffff':'#ff5266',offset===0?15:5,.34);
    }
    const cdMult=Math.pow(.95,Math.max(0,level-1))*Math.max(.56,1-p.cooldownReduction)*scalingCooldownMultiplier(p);
    // Lantai cooldown ikut turun 20% bersama baseCooldown. Kalau lantainya tetap
    // 9 detik, pemotongan 22 -> 17.6 tidak akan terasa sama sekali di level tinggi
    // karena hasil kalinya sudah lama menyentuh lantai itu.
    skill.timer=Math.max(7.2,skill.cooldown*cdMult);
    p.worldChantTime=0;p.worldChantReadyTime=0;p.worldChantLevel=0;p.worldChantAngle=NaN;
    p.shootTimer=Math.max(p.shootTimer,.30);
    p.invuln=Math.max(p.invuln,.48);
    p.dashTimer=0;
    healCursedKing(.12,true,.90);
    addRingEffect(p.x,p.y,220,'#ffffff',.58,11);shake=Math.max(shake,24);
    showToast(`WORLD CUTTING SLASH · AREA REND · ${result.marksConsumed} MARK`);
    tone(48,.78,'sawtooth',.075,760);
  }

  function shootCursedKing() {
    const p=game.player;
    if(p.shootTimer>0||p.dashDuration>0||p.worldChantTime>0)return;
    const aim=getAttackAim(560),base=angleTo(p.x,p.y,aim.x,aim.y);
    const king=p.trueKingTime>0;
    const flame=divineFlameState(p);

    // Siklus 3 langkah: dua tebasan biasa, lalu tebasan ketiga ENHANCED —
    // critical dijamin dan areanya jauh lebih besar. (Dulu siklusnya 4 langkah.)
    const enhanced=p.cursedBasicCycle===2;
    // Setelah dash, tebasan berikutnya jadi ADAPTIVE CLEAVE: critical dan damage
    // ikut menyesuaikan HP target, jadi ini jendela burst khusus lawan boss.
    const adaptive=!!p.cursedDashCleaveReady;
    p.cursedDashCleaveReady=false;
    p.cursedBasicCycle=(p.cursedBasicCycle+1)%3;
    p.shootTimer=Math.max(.14,p.fireRate*(king?.82:1)/(1+effectiveRank(p.endlessSlashes||0)*.006));

    // DIVINE FLAME aktif: basic attack berubah jadi projectile api.
    if(flame){
      const count=flame.projectiles+(enhanced?1:0)+(adaptive?1:0);
      const spread=Math.max(.045,.13-count*.008);
      const speed=760+flame.level*22;
      for(let i=0;i<count;i++){
        const a=base+(i-(count-1)/2)*spread;
        game.bullets.push({
          x:p.x+Math.cos(a)*26,y:p.y+Math.sin(a)*26,
          vx:Math.cos(a)*speed,vy:Math.sin(a)*speed,speed,
          r:11+flame.level*.9,life:.95,
          damage:playerDamage((enhanced?.86:.60)+flame.level*.055)*(adaptive?1.25:1),
          player:true,homing:.5,homingRange:520,pierce:0,
          divineFlame:true,flameLevel:flame.level,flameMastery:flame.mastery,
          forceCrit:enhanced||adaptive,
          trailTimer:0,color:'#ff8a3d'
        });
      }
      gainCurseEnergy(.6,true);
      if(adaptive)floatingText(p.x,p.y-46,'ADAPTIVE FLAME','#ffb066',12);
      else if(enhanced)floatingText(p.x,p.y-42,'ENHANCED FLAME','#ff9a4d',11);
      tone(enhanced?190:225,.045,'sawtooth',.020,120);
      return;
    }

    // Tebasan enhanced sengaja lebih panjang DAN lebih lebar dari basic biasa —
    // ini yang bikin dia menyapu musuh di samping, bukan cuma yang lurus di depan.
    const range=cursedRadius(adaptive?560:enhanced?720:510,p);
    const width=adaptive?44:enhanced?52:17;
    cursedSlashLine(p.x,p.y,p.x+Math.cos(base)*range,p.y+Math.sin(base)*range,width,
      playerDamage(adaptive?.78:enhanced?.92:.56),{
      marks:adaptive?2:enhanced?2:1,
      bossMult:adaptive?1.02:enhanced?.98:.88,
      forceCrit:enhanced||adaptive,
      maxTargets:adaptive?6:enhanced?8:4,
      energyPerHit:adaptive?.55:enhanced?.48:.30,
      knockback:enhanced?34:0,
      hpScaling:adaptive?.055+effectiveRank(p.kingsBody||0)*.0015:0,
      color:adaptive?'#ffb066':undefined,
      // Enhanced digambar sebagai dua bilah menyilang (bentuk X), basic biasa
      // cukup satu bilah tunggal.
      cross:enhanced||adaptive,
      bladeLife:enhanced?.34:adaptive?.30:.24
    });

    if(adaptive)floatingText(p.x+Math.cos(base)*65,p.y+Math.sin(base)*65-15,'ADAPTIVE CLEAVE','#ffb066',12);
    else if(enhanced)floatingText(p.x+Math.cos(base)*65,p.y+Math.sin(base)*65-15,'ENHANCED SLASH','#ff9aa6',11);
    tone(adaptive?105:enhanced?120:155,.04,'sawtooth',.021,adaptive?150:enhanced?130:70);
  }


  const ENGINEER_TURRET_NAMES = ['MK I','BURST TURRET','HEAVY MACHINE GUN','RAILGUN','PLASMA CANNON','TESLA TOWER','ANTI BOSS CANNON','OMEGA TURRET'];
  const ENGINEER_DRONE_NAMES = ['SCOUT','COMBAT','MISSILE','LASER','REPAIR','GUARDIAN','INTERCEPTOR','DEATH','QUANTUM'];
  const ENGINEER_VEHICLE_NAMES = ['BUGGY','APC','TANK','HOVER TANK','SPIDER TANK','WALKER','TITAN MECH','OMEGA TITAN'];

  function engineerTechRatio(p=game.player){
    return clamp((p.techEnergy||0)/Math.max(1,p.maxTechEnergy||100),0,1);
  }

  function engineerTechPower(p=game.player){
    const ratio=engineerTechRatio(p);
    const omegaRank=effectiveRank(p.omegaProtocol||0,8,.28);
    const omega=1+omegaRank*.026;
    const genesis=p.genesisTime>0?1.58+effectiveRank(p.genesisLevel||0)*.025:1;
    const awakening=(p.omegaIndustryTime||0)>0?1.20:1;
    return softCap((1+ratio*(.58+effectiveRank(p.techReactor||0)*.012))*omega*genesis*awakening,2.25,.30,3.15);
  }

  function engineerTurretCap(p=game.player){
    return Math.min(8,2+Math.floor(effectiveRank(p.factoryExpansion||0)/3)+Math.floor(Math.max(0,p.level-1)/24));
  }

  function engineerDroneCap(p=game.player){
    return Math.min(10,3+Math.floor(effectiveRank(p.droneNetwork||0)/3)+Math.floor(Math.max(0,p.level-1)/24));
  }

  function engineerSatelliteCap(p=game.player){
    return Math.min(4,1+Math.floor(effectiveRank(p.satelliteArray||0)/4)+Math.floor(Math.max(0,p.level-1)/45));
  }

  function engineerTier(kind='turret',p=game.player){
    const ratio=engineerTechRatio(p);
    const base=1+Math.floor((p.level-1)/8)+Math.floor(ratio*2.4)+(p.omegaIndustryTime>0?1:0);
    const mastery=kind==='turret'?Math.floor((p.factoryExpansion||0)/4):kind==='drone'?Math.floor((p.droneNetwork||0)/4):kind==='vehicle'?Math.floor((p.heavyIndustry||0)/3):Math.floor((p.satelliteArray||0)/4);
    return clamp(base+mastery,1,kind==='drone'?9:8);
  }

  function gainTechEnergy(amount,source='COMBAT',label=false){
    const p=game.player;
    if(p.character!=='engineer'||amount<=0)return;
    const gain=amount*(1+(p.techReactor||0)*.07);
    p.techEnergy=Math.min(p.maxTechEnergy,p.techEnergy+gain);
    if(label)floatingText(p.x,p.y-38,`TECH +${Math.ceil(gain)} · ${source}`,'#72ffcc',12);
    if(p.techEnergy>=p.maxTechEnergy-.001&&!p.omegaIndustryTriggered){
      p.omegaIndustryTriggered=true;
      p.omegaIndustryTime=Math.max(p.omegaIndustryTime,18+(p.omegaProtocol||0)*.35);
      p.barrier=Math.min(p.barrierMax+p.maxHp*.25,p.barrier+p.maxHp*.18+35);
      addRingEffect(p.x,p.y,320+(p.omegaProtocol||0)*8,'#62e8ff',.9,14);
      burst(p.x,p.y,'#62e8ff',58,480,6);
      showToast('OMEGA INDUSTRY · ALL TECHNOLOGY ASCENDING');
      tone(72,.75,'sawtooth',.075,720);
    }
    if(p.techEnergy<p.maxTechEnergy*.82)p.omegaIndustryTriggered=false;
  }

  function engineerPickTarget(x,y,range=Infinity,p=game.player){
    let best=null,bestScore=Infinity;
    for(const enemy of game.enemies){
      if(enemy.dead)continue;
      const d=distance(x,y,enemy.x,enemy.y);
      if(d>range+enemy.r)continue;
      const priority=enemy.type==='boss'?-900-(p.quantumAI||0)*60:enemy.elite?-320-(p.quantumAI||0)*25:0;
      const score=d+priority;
      if(score<bestScore){bestScore=score;best=enemy;}
    }
    return best;
  }

  function engineerBullet(x,y,target,damage,options={}){
    if(!target||target.dead)return;
    const a=angleTo(x,y,target.x,target.y);
    const speed=options.speed||620;
    game.bullets.push({
      x,y,vx:Math.cos(a)*speed,vy:Math.sin(a)*speed,speed,
      r:options.r||4.8,life:options.life||1.4,damage,pierce:options.pierce||0,
      player:true,homing:options.homing??1.6,homingRange:options.range||780,
      explosive:options.explosive||0,chain:options.chain||0,
      engineerSource:options.source||'technology',color:options.color||'#62e8ff',
      forceCrit:!!options.forceCrit
    });
  }

  function repairEngineerAsset(asset,amount,label=false){
    const p=game.player;
    if(!asset||asset.dead||amount<=0)return 0;
    const before=asset.hp;
    asset.hp=Math.min(asset.maxHp,asset.hp+amount*(1+(p.nanoSwarm||0)*.055));
    const repaired=asset.hp-before;
    if(label&&repaired>1)floatingText(asset.x,asset.y-20,`REPAIR +${Math.ceil(repaired)}`,'#72ffcc',11);
    return repaired;
  }

  function nearestDamagedEngineerAsset(x=game.player.x,y=game.player.y,range=Infinity){
    const p=game.player;
    const assets=[...(p.turrets||[]),...(p.drones||[]),...(p.satellites||[]),...(p.warFactories||[])];
    if(p.nanoCore)assets.push(p.nanoCore);
    if(p.vehicle)assets.push(p.vehicle);
    let best=null,bestD=range;
    for(const asset of assets){
      if(!asset||asset.dead||asset.hp>=asset.maxHp-.1)continue;
      const d=distance(x,y,asset.x??p.x,asset.y??p.y);
      if(d<bestD){bestD=d;best=asset;}
    }
    return best;
  }

  function createEngineerTurret(x,y,mini=false){
    const p=game.player;
    const cap=engineerTurretCap(p);
    if(!mini&&p.turrets.filter(t=>!t.dead).length>=cap)return null;
    if(mini&&p.turrets.filter(t=>!t.dead).length>=cap)return null;
    const tier=mini?Math.max(1,engineerTier('turret',p)-2):engineerTier('turret',p);
    const tech=engineerTechPower(p);
    const hp=(mini?75:150)*(1+tier*.24)*(1+(p.omegaProtocol||0)*.08)*tech;
    const turret={kind:'turret',id:++p.engineerSerial,x:clamp(x,45,WORLD.width-45),y:clamp(y,45,WORLD.height-45),r:mini?10:15,
      hp,maxHp:hp,tier,attackTimer:rand(.05,.25),angle:0,dead:false,mini,buildFlash:.6,upgradeProgress:0};
    p.turrets.push(turret);
    addRingEffect(turret.x,turret.y,mini?42:66,'#62e8ff',.38,5);
    return turret;
  }

  function createEngineerDrone(x=game.player.x,y=game.player.y,mini=false){
    const p=game.player;
    if(p.drones.filter(d=>!d.dead).length>=engineerDroneCap(p))return null;
    const tier=mini?Math.max(1,engineerTier('drone',p)-2):engineerTier('drone',p);
    const hp=(mini?32:62)*(1+tier*.19)*(1+(p.omegaProtocol||0)*.06)*engineerTechPower(p);
    const drone={kind:'drone',id:++p.engineerSerial,x,y,r:mini?6:8,hp,maxHp:hp,tier,attackTimer:rand(.05,.4),repairTimer:.3,
      angle:Math.random()*TAU,dead:false,mini,phase:Math.random()*TAU};
    p.drones.push(drone);
    return drone;
  }

  function createEngineerSatellite(){
    const p=game.player;
    if(p.satellites.filter(s=>!s.dead).length>=engineerSatelliteCap(p))return null;
    const tier=engineerTier('satellite',p);
    const hp=125*(1+tier*.22)*(1+(p.omegaProtocol||0)*.07)*engineerTechPower(p);
    const satellite={kind:'satellite',id:++p.engineerSerial,x:p.x,y:p.y,r:10,hp,maxHp:hp,tier,attackTimer:.2,abilityTimer:2.5,
      angle:Math.random()*TAU,dead:false};
    p.satellites.push(satellite);
    return satellite;
  }

  function createEngineerVehicle(){
    const p=game.player;
    const tier=engineerTier('vehicle',p);
    const tech=engineerTechPower(p);
    const hp=280*(1+tier*.34)*(1+(p.heavyIndustry||0)*.12)*(1+(p.omegaProtocol||0)*.08)*tech;
    p.vehicle={kind:'vehicle',id:++p.engineerSerial,x:p.x,y:p.y,r:22+tier*1.5,hp,maxHp:hp,tier,attackTimer:0,rocketTimer:1.2,dead:false};
    p.vehicleActive=true;
    showToast(`${ENGINEER_VEHICLE_NAMES[tier-1]} ONLINE · VEHICLE HP ${Math.round(hp)}`);
    addRingEffect(p.x,p.y,110+tier*7,'#62e8ff',.6,8);
  }

  function damageEngineerAsset(asset,amount,source=null){
    const p=game.player;
    if(p.character!=='engineer'||!asset||asset.dead)return;
    const armor=Math.min(.62,.08+(p.omegaProtocol||0)*.012+(asset.tier||1)*.018+(p.genesisTime>0?.22:0));
    asset.hp-=Math.max(1,amount*(1-armor));
    asset.hit=.16;
    if(asset.hp>0)return;
    asset.dead=true;
    burst(asset.x??p.x,asset.y??p.y,'#62e8ff',24,250,4);
    if(asset===p.nanoCore){
      p.nanoCore=null;
      showToast('NANO FACTORY CORE DESTROYED · BASE BONUSES OFFLINE');
      tone(92,.35,'square',.05,-50);
      return;
    }
    if(asset===p.vehicle){
      p.vehicleActive=false;
      p.vehicle=null;
      p.blueprints.push({kind:'vehicle',x:p.x,y:p.y,progress:0,need:160,maxLife:80,life:80});
      showToast('VEHICLE DESTROYED · BLUEPRINT RECOVERABLE');
      return;
    }
    if(asset.kind==='warFactory'){
      areaDamage(asset.x,asset.y,220+(asset.tier||1)*14,playerDamage(1.4+(asset.tier||1)*.22),{skill:true,noFalloff:true,knockback:120});
      addRingEffect(asset.x,asset.y,240+(asset.tier||1)*14,'#6c78ff',.65,12);
      return;
    }
    p.blueprints.push({kind:asset.kind,x:asset.x,y:asset.y,progress:0,need:asset.kind==='turret'?80:asset.kind==='satellite'?120:60,maxLife:70,life:70,mini:asset.mini});
  }

  function nearestEngineerDefenseTarget(x,y,maxRange=460){
    const p=game.player;
    if(p.character!=='engineer')return null;
    const assets=[...(p.turrets||[]),...(p.warFactories||[])];
    if(p.nanoCore)assets.push(p.nanoCore);
    if(p.vehicle&&!p.vehicleActive)assets.push(p.vehicle);
    let best=null,bestD=maxRange;
    for(const a of assets){
      if(!a||a.dead)continue;
      const d=distance(x,y,a.x,a.y);
      if(d<bestD&&d<distance(x,y,p.x,p.y)*.92){best=a;bestD=d;}
    }
    return best;
  }

  function shootEngineer(){
    const p=game.player;
    if(p.shootTimer>0||p.dashDuration>0)return;
    const vehicle=p.vehicleActive&&p.vehicle&&!p.vehicle.dead;
    const rate=vehicle?Math.max(.08,p.fireRate*.52):p.fireRate;
    p.shootTimer=rate/(p.genesisTime>0?1.75:1);
    const aim=getAttackAim(vehicle?1100:920);
    const base=angleTo(p.x,p.y,aim.x,aim.y);
    const tier=vehicle?p.vehicle.tier:1;
    const count=vehicle?Math.min(5,1+Math.floor(tier/2)):Math.min(3,p.projectiles);
    for(let i=0;i<count;i++){
      const a=base+(i-(count-1)/2)*.055;
      game.bullets.push({x:p.x+Math.cos(a)*(vehicle?30:19),y:p.y+Math.sin(a)*(vehicle?30:19),
        vx:Math.cos(a)*p.bulletSpeed*(vehicle?1.15:1),vy:Math.sin(a)*p.bulletSpeed*(vehicle?1.15:1),speed:p.bulletSpeed*(vehicle?1.15:1),
        r:vehicle?6.5:4.5,life:p.bulletLife*(vehicle?1.25:1),damage:playerDamage(vehicle?1.18+tier*.08:.88),pierce:p.pierce+(vehicle&&tier>=4?1:0),
        player:true,homing:p.homing+(vehicle?.6:0),homingRange:920,explosive:vehicle&&tier>=3?30+tier*8:0,
        engineerBasic:true,engineerSource:vehicle?'vehicle':'pulse-rifle',color:vehicle?'#a8f7ff':'#62e8ff'});
    }
    p.constructionCharge=Math.min(100,p.constructionCharge+(vehicle?5:3.5)*count);
    if(p.constructionCharge>=100){
      p.constructionCharge=0;
      const asset=nearestDamagedEngineerAsset(p.x,p.y,1400);
      if(asset){repairEngineerAsset(asset,asset.maxHp*(.22+(p.nanoSwarm||0)*.012),true);asset.upgradeProgress=(asset.upgradeProgress||0)+1;}
      else if(p.blueprints.length)p.blueprints[0].progress+=35+(p.nanoSwarm||0)*2;
      gainTechEnergy(3,'CONSTRUCTION CHARGE',true);
    }
    tone(vehicle?125:430,.045,vehicle?'sawtooth':'square',.022,vehicle?180:80);
  }

  function activateEngineerNanoForge(){
    const p=game.player;
    if(p.character!=='engineer'||p.nanoForgeCooldown>0)return;
    const aim=pointerToWorld();
    const d=Math.min(460,distance(p.x,p.y,aim.x,aim.y));
    const a=angleTo(p.x,p.y,aim.x,aim.y);
    const x=clamp(p.x+Math.cos(a)*d,70,WORLD.width-70),y=clamp(p.y+Math.sin(a)*d,70,WORLD.height-70);
    const level=1+(p.nanoSwarm||0);
    const hp=520*(1+level*.10)*(1+(p.omegaProtocol||0)*.08)*engineerTechPower(p);
    p.nanoCore={kind:'core',id:++p.engineerSerial,x,y,r:29,hp,maxHp:hp,tier:engineerTier('turret',p),pulse:0,dead:false};
    p.nanoForgeCooldown=Math.max(10,p.nanoForgeBaseCooldown*Math.pow(.96,p.hyperProduction||0)*scalingCooldownMultiplier(p));
    addRingEffect(x,y,230+(p.nanoSwarm||0)*8,'#72ffcc',.8,11);
    showToast('NANO FACTORY CORE ONLINE · DEFEND THE HEART');
  }

  function activateEngineerWarFactory(){
    const p=game.player;
    if(p.character!=='engineer'||p.warFactoryCooldown>0)return;
    const tier=engineerTier('vehicle',p);
    const hp=720*(1+tier*.28)*(1+(p.heavyIndustry||0)*.10)*engineerTechPower(p);
    const aim=pointerToWorld();
    const a=angleTo(p.x,p.y,aim.x,aim.y);
    const wf={kind:'warFactory',id:++p.engineerSerial,x:p.x+Math.cos(a)*70,y:p.y+Math.sin(a)*70,r:36+tier*2,
      hp,maxHp:hp,tier,angle:a,attackTimer:.2,dropTimer:.8,droneTimer:1.4,repairTimer:.3,life:32+(p.hyperProduction||0)*.45,dead:false};
    p.warFactories.push(wf);
    p.warFactoryCooldown=Math.max(15,p.warFactoryBaseCooldown*Math.pow(.955,p.hyperProduction||0)*scalingCooldownMultiplier(p));
    showToast('MOBILE WAR FACTORY DEPLOYED · FRONTLINE PRODUCTION');
    addRingEffect(wf.x,wf.y,170,'#6c78ff',.7,10);
  }

  function activateGenesisProtocol(){
    const p=game.player;
    if(p.character!=='engineer')return;
    if(!p.genesisUnlocked){showToast('GENESIS PROTOCOL BELUM TERBUKA — LEVEL 15');return;}
    if(p.genesisCooldown>0||p.genesisTime>0)return;
    if(p.techEnergy<p.maxTechEnergy*.65){showToast('GENESIS MEMBUTUHKAN 65% TECH ENERGY');return;}
    p.techEnergy=Math.max(0,p.techEnergy-p.maxTechEnergy*.45);
    p.genesisTime=16+Math.min(8,effectiveRank(p.genesisLevel||1)*.55+effectiveRank(p.omegaProtocol||0)*.16);
    p.genesisBaseCooldown=Math.max(62,96*Math.pow(.975,Math.max(0,p.genesisLevel-1))*Math.pow(.994,effectiveRank(p.hyperProduction||0)));
    p.genesisCooldown=p.genesisBaseCooldown*scalingCooldownMultiplier(p);
    p.omegaIndustryTime=Math.max(p.omegaIndustryTime,p.genesisTime);
    p.nanoForgeCooldown=0;p.warFactoryCooldown=0;
    for(const skill of Object.values(p.skills))skill.timer=0;
    for(const turret of p.turrets)repairEngineerAsset(turret,turret.maxHp,true);
    for(const drone of p.drones)repairEngineerAsset(drone,drone.maxHp,false);
    if(p.vehicle)repairEngineerAsset(p.vehicle,p.vehicle.maxHp,true);
    if(p.nanoCore)repairEngineerAsset(p.nanoCore,p.nanoCore.maxHp,true);
    addRingEffect(p.x,p.y,520,'#62e8ff',1.1,16);
    burst(p.x,p.y,'#62e8ff',90,640,8);
    showToast('GENESIS PROTOCOL · WAR FACTORY MODE');
    tone(52,1.0,'sawtooth',.09,920);
  }

  function activateEngineerExtra(which){
    if(state!=='playing'||game.player.character!=='engineer')return;
    if(which==='nano')activateEngineerNanoForge();
    else activateEngineerWarFactory();
  }

  function updateEngineerSystems(dt){
    const p=game.player;
    if(p.character!=='engineer')return;
    p.nanoForgeCooldown=Math.max(0,p.nanoForgeCooldown-dt*(p.genesisTime>0?2.2:1));
    p.warFactoryCooldown=Math.max(0,p.warFactoryCooldown-dt*(p.genesisTime>0?2.2:1));
    p.genesisCooldown=Math.max(0,p.genesisCooldown-dt);
    p.genesisTime=Math.max(0,p.genesisTime-dt);
    p.omegaIndustryTime=Math.max(0,p.omegaIndustryTime-dt);
    p.engineerReplicationTimer-=dt;
    const tech=engineerTechPower(p),ratio=engineerTechRatio(p);

    if(p.nanoCore&&!p.nanoCore.dead){
      p.nanoCore.pulse=(p.nanoCore.pulse||0)+dt;
      gainTechEnergy(dt*(1.0+(p.nanoSwarm||0)*.09),'NANO FORGE');
      p.hp=Math.min(p.maxHp,p.hp+p.maxHp*(.0012+(p.nanoSwarm||0)*.00005)*dt);
      p.barrier=Math.min(p.barrierMax+p.maxHp*.16,p.barrier+(1.2+(p.nanoSwarm||0)*.12)*dt);
      for(const skill of Object.values(p.skills))skill.timer=Math.max(0,skill.timer-dt*(.12+(p.hyperProduction||0)*.012));
      const damaged=nearestDamagedEngineerAsset(p.nanoCore.x,p.nanoCore.y,650+(p.nanoSwarm||0)*18);
      if(damaged)repairEngineerAsset(damaged,(8+(p.nanoSwarm||0)*1.8)*dt,false);
      for(const enemy of game.enemies){
        // CRASH NYATA: damageEngineerAsset di bawah bisa MENGHANCURKAN nanoCore di
        // tengah loop ini (p.nanoCore jadi null / dead). Penjagaan di luar loop
        // sudah tidak berlaku lagi saat itu, dan iterasi berikutnya membaca
        // p.nanoCore.x pada null -> TypeError dan game berhenti total.
        if(!p.nanoCore||p.nanoCore.dead)break;
        if(enemy.dead||enemy.type==='boss')continue;
        if(distance(enemy.x,enemy.y,p.nanoCore.x,p.nanoCore.y)<enemy.r+p.nanoCore.r+8&&enemy.contactTimer<=0){
          damageEngineerAsset(p.nanoCore,enemy.damage,enemy);enemy.contactTimer=.7;
        }
      }
    }

    for(let i=p.turrets.length-1;i>=0;i--){
      const t=p.turrets[i];if(t.dead){p.turrets.splice(i,1);continue;}
      t.hit=Math.max(0,(t.hit||0)-dt);t.buildFlash=Math.max(0,(t.buildFlash||0)-dt);
      t.tier=Math.max(t.tier,engineerTier('turret',p));
      while((t.upgradeProgress||0)>=Math.max(3,t.tier+1)&&t.tier<8){t.upgradeProgress-=Math.max(3,t.tier+1);t.tier++;t.buildFlash=.8;addRingEffect(t.x,t.y,70+t.tier*6,'#72ffcc',.45,6);floatingText(t.x,t.y-28,ENGINEER_TURRET_NAMES[t.tier-1],'#dffcff',11);}
      t.maxHp=Math.max(t.maxHp,(t.mini?75:150)*(1+t.tier*.24)*(1+(p.omegaProtocol||0)*.08)*tech);
      t.attackTimer-=dt*(p.nanoCore?1.10:1)*(p.genesisTime>0?1.65:1);
      const range=(330+t.tier*48+(p.quantumAI||0)*8)*(1+ratio*.35);
      const target=engineerPickTarget(t.x,t.y,range,p);
      if(target)t.angle=angleTo(t.x,t.y,target.x,target.y);
      if(target&&t.attackTimer<=0){
        const boss=target.type==='boss';
        const tier=t.tier;
        const damage=playerDamage((t.mini?.14:.24)+tier*.075)*(boss&&tier>=7?1.45:1)*tech;
        const count=tier>=8?3:tier>=3?2:1;
        for(let n=0;n<count;n++)engineerBullet(t.x,t.y,target,damage*(count>1?.72:1),{
          source:'turret',speed:560+tier*55,r:4+tier*.35,pierce:tier>=4?1+Math.floor(tier/3):0,
          explosive:tier>=5?24+tier*6:0,homing:tier>=6?2.8:1.25,range,color:tier>=8?'#ffffff':tier>=5?'#72ffcc':'#62e8ff',forceCrit:tier>=6&&Math.random()<.18
        });
        if(tier===6||tier===8){
          const extra=engineerPickTarget(t.x,t.y,range*.82,p);
          if(extra)areaDamage(extra.x,extra.y,70+tier*5,damage*.42,{skill:true,noCrit:true,noChain:true});
        }
        t.attackTimer=Math.max(.08,(.78-t.tier*.062)/Math.max(1,1+(p.quantumAI||0)*.035));
      }
    }

    for(let i=p.drones.length-1;i>=0;i--){
      const d=p.drones[i];if(d.dead){p.drones.splice(i,1);continue;}
      d.hit=Math.max(0,(d.hit||0)-dt);d.tier=Math.max(d.tier,engineerTier('drone',p));
      d.attackTimer-=dt*(p.genesisTime>0?1.70:1);d.repairTimer-=dt;
      const orbitRadius=80+(d.id%5)*18;
      const desiredA=game.time*(.7+d.tier*.035)+d.phase;
      let tx=p.x+Math.cos(desiredA)*orbitRadius,ty=p.y+Math.sin(desiredA)*orbitRadius;
      const pickup=game.orbs.find(o=>distance(d.x,d.y,o.x,o.y)<250)||game.pickups.find(o=>distance(d.x,d.y,o.x,o.y)<250);
      if(pickup){tx=pickup.x;ty=pickup.y;}
      const a=angleTo(d.x,d.y,tx,ty);const dist=distance(d.x,d.y,tx,ty);
      if(dist>8){const speed=(250+d.tier*18)*(1+(p.quantumAI||0)*.012);d.x+=Math.cos(a)*speed*dt;d.y+=Math.sin(a)*speed*dt;}
      for(const orb of game.orbs){if(distance(d.x,d.y,orb.x,orb.y)<28){orb.x=p.x;orb.y=p.y;}}
      for(const pickupObj of game.pickups){if(distance(d.x,d.y,pickupObj.x,pickupObj.y)<30){pickupObj.x=p.x;pickupObj.y=p.y;}}
      const target=engineerPickTarget(d.x,d.y,520+d.tier*35,p);
      if(target&&d.attackTimer<=0){
        const damage=playerDamage(.09+d.tier*.035)*tech;
        if(d.tier>=4)engineerBullet(d.x,d.y,target,damage,{source:'drone',speed:760,homing:3.2,range:760,explosive:d.tier>=8?35:0,color:d.tier>=9?'#ffffff':'#72ffcc'});
        else damageEnemy(target,damage,target.x,target.y,{skill:true,noChain:true,engineerSource:'drone'});
        d.attackTimer=Math.max(.12,.86-d.tier*.065-(p.quantumAI||0)*.012);
      }
      if(d.repairTimer<=0){const asset=nearestDamagedEngineerAsset(d.x,d.y,260+d.tier*18);if(asset)repairEngineerAsset(asset,4+d.tier*1.1,false);d.repairTimer=.65;}
    }

    for(let i=p.satellites.length-1;i>=0;i--){
      const sat=p.satellites[i];if(sat.dead){p.satellites.splice(i,1);continue;}
      sat.tier=Math.max(sat.tier,engineerTier('satellite',p));sat.angle+=dt*(.35+sat.tier*.02);
      const center=p.nanoCore||p;sat.x=center.x+Math.cos(sat.angle)*(190+(sat.id%3)*42);sat.y=center.y+Math.sin(sat.angle)*(190+(sat.id%3)*42);
      sat.attackTimer-=dt*(p.genesisTime>0?1.80:1);sat.abilityTimer-=dt;
      const target=engineerPickTarget(sat.x,sat.y,950+sat.tier*65,p);
      if(target&&sat.attackTimer<=0){
        const damage=playerDamage(.18+sat.tier*.07)*tech*(target.type==='boss'?1.18:1);
        addLineEffect(sat.x,sat.y,target.x,target.y,sat.tier>=7?'#ffffff':'#62e8ff',2+sat.tier*.35,.12);
        damageEnemy(target,damage,target.x,target.y,{skill:true,noChain:true,engineerSource:'satellite',forceCrit:sat.tier>=6&&Math.random()<.22});
        if(sat.tier>=3&&Math.random()<.28)areaDamage(target.x,target.y,55+sat.tier*8,damage*.42,{skill:true,noCrit:true,noChain:true});
        sat.attackTimer=Math.max(.12,.82-sat.tier*.075-(p.quantumAI||0)*.01);
      }
      if(target&&sat.abilityTimer<=0&&sat.tier>=4){
        const radius=95+sat.tier*14;
        areaDamage(target.x,target.y,radius,playerDamage(.42+sat.tier*.12)*tech,{skill:true,noCrit:true,noChain:true,knockback:35});
        for(const e of game.enemies){if(!e.dead&&distance(e.x,e.y,target.x,target.y)<radius){e.stunTimer=Math.max(e.stunTimer||0,.22+(sat.tier>=6?.25:0));}}
        addRingEffect(target.x,target.y,radius,'#6c78ff',.35,7);
        sat.abilityTimer=Math.max(1.2,4.6-sat.tier*.38);
      }
    }

    if(p.vehicle&&!p.vehicle.dead){
      const v=p.vehicle;v.tier=Math.max(v.tier,engineerTier('vehicle',p));
      if(p.vehicleActive){v.x=p.x;v.y=p.y;p.barrier=Math.min(p.barrierMax+p.maxHp*.18,p.barrier+.45*dt);}
      else{
        v.attackTimer-=dt;const target=engineerPickTarget(v.x,v.y,760,p);
        if(target&&v.attackTimer<=0){engineerBullet(v.x,v.y,target,playerDamage(.62+v.tier*.12)*tech,{source:'vehicle',speed:650,homing:1.5,explosive:45+v.tier*9,pierce:v.tier>=5?2:0,r:7,color:'#a8f7ff'});v.attackTimer=Math.max(.18,.72-v.tier*.045);}
      }
      if(p.nanoCore||p.genesisTime>0)repairEngineerAsset(v,v.maxHp*(.006+(p.heavyIndustry||0)*.0005)*dt,false);
    }

    for(let i=p.warFactories.length-1;i>=0;i--){
      const wf=p.warFactories[i];if(wf.dead){p.warFactories.splice(i,1);continue;}
      wf.life-=dt;wf.attackTimer-=dt*(p.genesisTime>0?1.55:1);wf.dropTimer-=dt*(p.genesisTime>0?1.60:1);wf.droneTimer-=dt*(p.genesisTime>0?1.60:1);
      const target=engineerPickTarget(wf.x,wf.y,1300,p);
      if(target){wf.angle=angleTo(wf.x,wf.y,target.x,target.y);wf.x+=Math.cos(wf.angle)*(80+wf.tier*6)*dt;wf.y+=Math.sin(wf.angle)*(80+wf.tier*6)*dt;}
      if(target&&wf.attackTimer<=0){engineerBullet(wf.x,wf.y,target,playerDamage(.72+wf.tier*.14)*tech,{source:'war-factory',speed:520,homing:2.0,explosive:70+wf.tier*11,pierce:1,r:9,color:'#6c78ff'});wf.attackTimer=.55;}
      if(wf.dropTimer<=0){createEngineerTurret(wf.x+rand(-55,55),wf.y+rand(-55,55),true);wf.dropTimer=Math.max(.8,3.2-(p.hyperProduction||0)*.08);}
      if(wf.droneTimer<=0){createEngineerDrone(wf.x,wf.y,true);wf.droneTimer=Math.max(1.1,4.0-(p.hyperProduction||0)*.09);}
      for(const e of game.enemies){if(e.dead||distance(wf.x,wf.y,e.x,e.y)>wf.r+e.r)continue;damageEnemy(e,playerDamage(.25+wf.tier*.05)*dt*4,e.x,e.y,{skill:true,noChain:true,engineerSource:'war-factory'});if(e.type!=='boss'){e.x+=Math.cos(wf.angle)*70*dt;e.y+=Math.sin(wf.angle)*70*dt;}}
      if(wf.life<=0||wf.hp<=0){areaDamage(wf.x,wf.y,260+wf.tier*18,playerDamage(2.2+wf.tier*.35)*tech,{skill:true,noFalloff:true,knockback:160});addRingEffect(wf.x,wf.y,280+wf.tier*18,'#6c78ff',.8,14);burst(wf.x,wf.y,'#62e8ff',60,520,7);wf.dead=true;}
    }

    for(let i=p.blueprints.length-1;i>=0;i--){
      const bp=p.blueprints[i];bp.life-=dt;
      const nearCore=p.nanoCore&&distance(bp.x,bp.y,p.nanoCore.x,p.nanoCore.y)<700;
      const droneNear=p.drones.some(d=>!d.dead&&distance(bp.x,bp.y,d.x,d.y)<240);
      if(nearCore||droneNear)bp.progress+=dt*(5+(p.nanoSwarm||0)*1.3+(p.genesisTime>0?12:0));
      if(bp.progress>=bp.need){
        if(bp.kind==='turret')createEngineerTurret(bp.x,bp.y,!!bp.mini);
        else if(bp.kind==='drone')createEngineerDrone(bp.x,bp.y,!!bp.mini);
        else if(bp.kind==='satellite')createEngineerSatellite();
        else if(bp.kind==='vehicle')createEngineerVehicle();
        addRingEffect(bp.x,bp.y,72,'#72ffcc',.45,6);p.blueprints.splice(i,1);gainTechEnergy(4,'BLUEPRINT REBUILT');continue;
      }
      if(bp.life<=0)p.blueprints.splice(i,1);
    }

    if(p.engineerReplicationTimer<=0){
      const full=ratio>=.98;const chance=Math.min(.38,.08+effectiveRank(p.nanoSwarm||0)*.012+effectiveRank(p.omegaProtocol||0)*.006+(p.genesisTime>0?.12:0));
      if(full&&Math.random()<chance){
        const roll=Math.random();let spawned=null;
        if(roll<.45)spawned=createEngineerDrone();
        else if(roll<.82)spawned=createEngineerTurret(p.x+rand(-180,180),p.y+rand(-180,180),true);
        else spawned=createEngineerSatellite();
        if(spawned){gainTechEnergy(2,'SELF REPLICATION');floatingText(spawned.x,spawned.y-22,'SELF REPLICATION','#ffffff',12);}
      }
      p.engineerReplicationTimer=Math.max(3.5,10-(p.nanoSwarm||0)*.18-(p.genesisTime>0?4:0));
    }

    if(p.genesisTime>0){
      gainTechEnergy(dt*1.5,'GENESIS');
      if(Math.random()<dt*.16)createEngineerDrone(p.x,p.y,true);
      if(Math.random()<dt*.09)createEngineerTurret(p.x+rand(-220,220),p.y+rand(-220,220),true);
    }
  }

  function activateMalevolentShrine() {
    const p=game.player;
    if(p.character!=='cursedking')return;
    if(!p.shrineUnlocked){showToast('MALEVOLENT SHRINE BELUM TERBUKA — LEVEL 15');return;}
    if(p.shrineCooldown>0||p.shrineTime>0)return;
    const required=p.maxCurseEnergy*.42;
    if(p.curseEnergy<required){showToast('MALEVOLENT SHRINE MEMBUTUHKAN 42% CURSE ENERGY');return;}
    const level=Math.max(1,p.shrineLevel||1),mastery=effectiveRank(p.shrineMastery||0);
    p.shrineBaseCooldown=Math.max(33.6,54.4*Math.pow(.955,level-1)*Math.pow(.990,mastery));
    p.shrineCooldown=p.shrineBaseCooldown*scalingCooldownMultiplier(p);
    p.shrineTime=Math.min(20,12+level*.72+mastery*.20);
    p.shrineTick=0;
    p.curseEnergy=Math.max(0,p.curseEnergy-required);
    p.curseCombatTimer=p.shrineTime+4;
    p.trueKingTime=Math.max(p.trueKingTime,p.shrineTime*.62);
    healCursedKing(.16,true,1.20);
    p.invuln=Math.max(p.invuln,.80);
    p.dashTimer=0;
    for(const skill of Object.values(p.skills))skill.timer=Math.max(0,skill.timer-2.5-level*.18);
    game.fields=game.fields.filter(f=>f.type!=='malevolentShrine');
    const radius=cursedRadius(720+level*38+mastery*8,p);
    game.fields.push({type:'malevolentShrine',x:p.x,y:p.y,radiusBase:radius,r:radius,life:p.shrineTime,maxLife:p.shrineTime,tick:0,markTick:0,level,mastery,color:'#ff243f'});
    areaDamage(p.x,p.y,radius*.82,playerDamage(1.30+level*.16),{skill:true,noFalloff:true,ignoreBarrier:true,knockback:95});
    addRingEffect(p.x,p.y,radius,'#ff243f',1.0,18);
    burst(p.x,p.y,'#2a050b',84,620,7);
    showToast('DOMAIN EXPANSION: MALEVOLENT SHRINE · KING OF CALAMITY');
    tone(42,1.0,'sawtooth',.085,820);
  }


  function guardianTimeStopActive() {
    return !!(game?.player?.character==='guardian'&&(game.player.timeStopTime||0)>0);
  }

  function updateGuardianPartner(dt) {
    const p=game.player;
    if(p.character!=='guardian')return;
    p.guardianAttackTimer=Math.max(0,(p.guardianAttackTimer||0)-dt);
    const detached=p.astralOverdriveTime>0||p.guardianLeapTime>0;
    const scale=1+(p.astralForce||0)*.022+(p.guardianManifestTime>0?.95+(p.manifestation||0)*.018:0);
    p.guardianScale=scale;
    if(detached){
      let target=p.guardianTarget;
      if(!target||target.dead||distance(p.guardianX,p.guardianY,target.x,target.y)>1200){
        target=nearestEnemyFrom(p.guardianX,p.guardianY,p.astralOverdriveTime>0?1600:900);
        p.guardianTarget=target;
      }
      let tx=p.guardianLeapTime>0?p.guardianLeapTargetX:(target?.x??p.x);
      let ty=p.guardianLeapTime>0?p.guardianLeapTargetY:(target?.y??p.y);
      if(target){tx=target.x;ty=target.y;}
      const a=angleTo(p.guardianX,p.guardianY,tx,ty);
      p.guardianAngle=a;
      const speed=(p.guardianManifestTime>0?540:410)*(1+(p.manifestation||0)*.012);
      const d=distance(p.guardianX,p.guardianY,tx,ty);
      if(d>55){
        p.guardianX=clamp(p.guardianX+Math.cos(a)*speed*dt,40,WORLD.width-40);
        p.guardianY=clamp(p.guardianY+Math.sin(a)*speed*dt,40,WORLD.height-40);
      }
      if(target&&distance(p.guardianX,p.guardianY,target.x,target.y)<150*scale&&p.guardianAttackTimer<=0){
        const ratio=guardianSyncRatio(p);
        guardianStrike(p.guardianX,p.guardianY,a,playerDamage(1.02+ratio*.68)*(p.astralOverdriveTime>0?1.62:1),{
          skill:true,range:112,arc:1.55,maxTargets:p.guardianManifestTime>0?8:5,
          knockback:42,explosive:true,forceCrit:p.astralOverdriveTime>0,syncGain:1.6
        });
        p.guardianAttackTimer=Math.max(.055,.26/(1+ratio*.72+(p.guardianManifestTime>0?.85:0)));
      }
    }else{
      const aim=pointerToWorld();
      const a=angleTo(p.x,p.y,aim.x,aim.y);
      const back=a+Math.PI;
      const tx=p.x+Math.cos(back)*48+Math.cos(back+Math.PI/2)*22;
      const ty=p.y+Math.sin(back)*48+Math.sin(back+Math.PI/2)*22;
      const follow=Math.min(1,dt*(9+(p.synchronizationMastery||0)*.08));
      p.guardianX+=(tx-p.guardianX)*follow;
      p.guardianY+=(ty-p.guardianY)*follow;
      p.guardianAngle=a;
      p.guardianTarget=null;
    }
  }

  function activateLastStand(auto=false) {
    const p=game.player;
    if(p.character!=='fighter')return false;
    if(!p.lastStandUnlocked){if(!auto)showToast('LAST STAND BELUM TERBUKA — LEVEL 15');return false;}
    if(p.lastStandCooldown>0||p.lastStandTime>0)return false;
    if(!auto&&p.hp>p.maxHp*.35){showToast('LAST STAND OTOMATIS AKTIF DI BAWAH 20% HP');return false;}
    p.lastStandBaseCooldown=Math.max(72,118*Math.pow(.97,Math.max(0,p.lastStandLevel-1))*Math.pow(.996,effectiveRank(p.neverGiveUp||0)));
    p.lastStandCooldown=p.lastStandBaseCooldown*scalingCooldownMultiplier(p);
    p.lastStandTime=Math.min(12,8+p.lastStandLevel*.35);
    p.lastStandAbsorbed=0;
    p.lastStandStoredLayers=p.shieldLayers;
    p.hp=Math.max(1,p.hp);
    p.invuln=Math.max(p.invuln,.35);
    addRingEffect(p.x,p.y,230+p.lastStandLevel*16,'#ff335f',.8,12);
    burst(p.x,p.y,'#ff335f',52,440,6);
    showToast('LAST STAND · DEATH DENIED');
    tone(62,.7,'sawtooth',.08,720);
    return true;
  }

  function activateAstralOverdrive() {
    const p=game.player;
    if(p.character!=='guardian')return;
    if(!p.astralUnlocked){showToast('ASTRAL OVERDRIVE BELUM TERBUKA — LEVEL 15');return;}
    if(p.astralCooldown>0||p.astralOverdriveTime>0)return;
    p.astralBaseCooldown=Math.max(48,100*Math.pow(.947,Math.max(0,p.astralLevel-1))*Math.pow(.993,p.manifestation||0));
    p.astralCooldown=p.astralBaseCooldown*scalingCooldownMultiplier(p);
    p.astralOverdriveTime=14+Math.min(10,p.astralLevel*.45);
    p.timeStopTime=Math.min(12,2+p.astralLevel*1.15);
    p.guardianLeapTime=0;
    p.guardianDetachedTime=p.astralOverdriveTime;
    p.sync=p.syncCap;
    p.syncGrace=p.astralOverdriveTime+2;
    p.guardianAegisTime=p.astralOverdriveTime;
    p.astralPulseTimer=0;
    p.hp=Math.min(p.maxHp,p.hp+p.maxHp*(.22+p.astralLevel*.012));
    p.barrierMax=Math.max(p.barrierMax,p.maxHp*.30+30);
    p.barrier=Math.min(p.barrierMax+p.maxHp*.15,p.barrier+p.maxHp*.28+25);
    p.dashTimer=0;
    for(const skill of Object.values(p.skills))skill.timer=0;
    p.invuln=Math.max(p.invuln,1.0);
    addRingEffect(p.x,p.y,390+p.astralLevel*22,'#63e7ff',1.0,12);
    burst(p.x,p.y,'#63e7ff',64,500,6);
    showToast(`ASTRAL OVERDRIVE · TIME STOP ${p.timeStopTime.toFixed(1)}s`);
    tone(88,.85,'triangle',.075,680);
  }

  // Necromancer bertahan lewat JUMLAH dan pergantian cepat, bukan lewat pasukan
  // kecil yang masing-masing kuat. HP dan damage dipisah karena keduanya memainkan
  // peran berbeda: HP rendah bikin unit tetap sekali-pakai dan harus terus diisi
  // ulang, sedangkan damage menentukan apakah gerombolannya berguna.
  //
  // BONUS HP EARLY DIHAPUS (dulu 200% di wave 1 -> 70% di wave 40).
  // Bonus itu ada HANYA untuk menambal plafon awal yang mungil: wave 1 cuma 10
  // unit, jadi tiap unit dibuat dua kali lebih tebal. Sekarang plafonnya rata 100
  // sejak wave 1, dan dua kompensasi itu bertumpuk ke arah yang salah:
  //
  //   - wave 1  jadi 100 unit x 200% = 10x lebih kuat dari sebelumnya
  //   - wave 40 jadi 100 unit x  70% = cuma 1.5x lebih kuat
  //
  // Artinya pasukan paling perkasa justru di wave 1 lalu MELEMAH terus sampai
  // wave 40 — persis kebalikan dari yang dibutuhkan, karena musuhnya menguat.
  // Dengan plafon rata, peluruhan ini tidak lagi punya alasan hidup: 1.0 datar.
  const NECRO_SUMMON_DAMAGE_POWER = .456;
  function necroSummonHpPower(wave = game?.wave || 1) {
    return 1;
  }

  // Musuh memperlakukan player dan Legion SETARA: yang dikejar adalah yang paling
  // dekat, tanpa batas wave. Sebelumnya pasukan selalu menang selama wave 1-25,
  // yang membuat player praktis tak tersentuh selama pasukan masih berdiri.
  // Necromancer butuh waktu membangun pasukan sebelum bisa berbuat apa-apa —
  // hero lain langsung menembak sejak detik pertama. Jadi khusus dia, wave 1-10
  // memberi ruang bernapas: frekuensi spawn musuh dipotong 70%.
  //
  // Pemulihannya dilandaikan di wave 8-10, bukan dilepas mendadak di wave 11.
  // Tanpa itu ada tebing: frekuensi melompat 3.3x dalam satu wave, dan wave 11
  // akan terasa seperti dinding padahal tidak ada yang berubah pada musuhnya.
  const NECRO_EARLY_SPAWN_REDUCTION = .70;
  const NECRO_EARLY_SPAWN_LAST_WAVE = 10;
  function necroEarlySpawnMultiplier(p = game?.player, wave = game?.wave || 1) {
    if (!p || p.character !== 'necromancer' || wave > NECRO_EARLY_SPAWN_LAST_WAVE) return 1;
    const full = 1 - NECRO_EARLY_SPAWN_REDUCTION;          // .30 = 30% frekuensi
    if (wave <= 7) return full;
    const t = (wave - 7) / (NECRO_EARLY_SPAWN_LAST_WAVE - 7 + 1);   // 8,9,10 -> naik ke 1
    return full + (1 - full) * t;
  }

  const LEGION_AGGRO_RANGE = 520;
  function nearestLegionTarget(x, y, maxRange = LEGION_AGGRO_RANGE) {
    const p = game?.player;
    if (!p || p.character !== 'necromancer') return null;
    // Player ikut bersaing sebagai kandidat: unit Legion hanya dipilih kalau ia
    // benar-benar lebih dekat daripada player.
    let best = null, bestD = Math.min(maxRange, distance(x, y, p.x, p.y));
    for (const ally of p.necroArmy || []) {
      if (!ally || ally.dead) continue;
      const d = distance(x, y, ally.x, ally.y);
      if (d < bestD) { bestD = d; best = ally; }
    }
    return best;
  }
  const NECRO_ARMY_CAP_MAX = 150;
  const NECRO_ARMY_CAP_BASE = 100;
  function necroArmyCap(p=game.player, wave=game?.wave||1) {
    // Plafon RATA 100 dari wave 1 sampai wave 50 — tangga awal (10/20/30/40/65)
    // dibuang seluruhnya. Sesudah wave 50 baru memanjat ke 150.
    const cap = wave <= 50
      ? NECRO_ARMY_CAP_BASE
      : NECRO_ARMY_CAP_BASE + Math.min(NECRO_ARMY_CAP_MAX - NECRO_ARMY_CAP_BASE, (wave - 50) * 2);
    return Math.floor(cap);
  }

  function syncNecroLegionToGlobalPower(heal=false, healRatio=.08) {
    const p=game?.player;
    if(!p||p.character!=='necromancer')return;
    const damageAmp=Math.max(.0001,p.armyDamageAmp||1);
    const hpAmp=Math.max(.0001,p.armyHpAmp||1);
    for(const ally of p.necroArmy||[]){
      if(!ally||ally.dead)continue;
      if(!Number.isFinite(ally.sharedArmyDamageAmp))ally.sharedArmyDamageAmp=damageAmp;
      if(!Number.isFinite(ally.sharedArmyHpAmp))ally.sharedArmyHpAmp=hpAmp;
      const damageRatio=damageAmp/Math.max(.0001,ally.sharedArmyDamageAmp);
      const hpRatio=hpAmp/Math.max(.0001,ally.sharedArmyHpAmp);
      if(Math.abs(damageRatio-1)>.00001){
        ally.damage*=damageRatio;
        ally.sharedArmyDamageAmp=damageAmp;
      }
      if(Math.abs(hpRatio-1)>.00001){
        ally.maxHp*=hpRatio;
        ally.hp=Math.min(ally.maxHp,ally.hp*hpRatio);
        ally.sharedArmyHpAmp=hpAmp;
      }
      ally.legionLevel=p.legionLevel||1;
      if(heal)ally.hp=Math.min(ally.maxHp,ally.hp+ally.maxHp*healRatio);
    }
  }

  function absorbCorpsesIntoLegion(corpses, efficiency=1, quiet=false) {
    const p=game?.player;
    if(!p||p.character!=='necromancer'||!corpses?.length)return {count:0,xp:0,levels:0};
    let trainingPower=0;
    for(const corpse of corpses){
      if(!corpse)continue;
      const base=corpse.isBoss?28:corpse.elite?6:1;
      trainingPower+=(base+(corpse.quality||0)*.65)*efficiency;
    }
    if(trainingPower<=0)return {count:0,xp:0,levels:0};

    const xp=Math.max(1,Math.round(trainingPower));
    p.legionSoulsAbsorbed=(p.legionSoulsAbsorbed||0)+corpses.length;
    p.legionTrainingPower=(p.legionTrainingPower||0)+trainingPower;
    p.legionXp=(p.legionXp||0)+xp;
    p.legionLevel=Math.max(1,p.legionLevel||1);
    p.legionXpNeed=Math.max(12,p.legionXpNeed||12);

    // Setiap Soul memberi pertumbuhan kecil langsung; semua unit lama dan baru menerima multiplier yang sama.
    let damageMult=1+Math.min(.14,trainingPower*.00115);
    let hpMult=1+Math.min(.17,trainingPower*.00145);
    let attackMult=1+Math.min(.055,trainingPower*.00042);
    let healMult=1+Math.min(.08,trainingPower*.00065);
    let moveMult=1+Math.min(.035,trainingPower*.00022);
    let levels=0;
    while(p.legionXp>=p.legionXpNeed){
      p.legionXp-=p.legionXpNeed;
      p.legionLevel++;
      levels++;
      p.legionXpNeed=Math.round(10+p.legionLevel*4+Math.pow(p.legionLevel,1.18)*1.6);
      damageMult*=1.04;
      hpMult*=1.05;
      attackMult*=1.018;
      healMult*=1.035;
      moveMult*=1.008;
      if(p.legionLevel%5===0){
        p.maxSoul+=3;
        p.soul=Math.min(p.maxSoul,p.soul+8);
        p.damageAmp*=1.01;
      }
    }

    p.armyDamageAmp=(p.armyDamageAmp||1)*damageMult;
    p.armyHpAmp=(p.armyHpAmp||1)*hpMult;
    p.armyAttackSpeed=(p.armyAttackSpeed||1)*attackMult;
    p.armyHealingAmp=(p.armyHealingAmp||1)*healMult;
    p.armyMoveSpeedAmp=(p.armyMoveSpeedAmp||1)*moveMult;
    syncNecroLegionToGlobalPower(true,Math.min(.30,.04+levels*.055));

    for(const ally of p.necroArmy||[]){
      ally.legionLevel=p.legionLevel;
      if(levels>0&&p.legionLevel%3===0)ally.rank=Math.max(ally.rank||0,Math.floor(p.legionLevel/3));
    }

    if(!quiet){
      const levelText=levels?` · LEVEL UP ×${levels}`:'';
      showToast(`SOUL ASSIMILATION ×${corpses.length} · LEGION LV.${p.legionLevel}${levelText}`);
      floatingText(p.x,p.y-42,`LEGION +${xp} XP`,'#b7ffd0',14);
      addRingEffect(p.x,p.y,150+Math.min(240,trainingPower*3),'#7dff9b',.48,7);
      tone(levels?520:250,.18,'triangle',.032,levels?260:90);
    }
    return {count:corpses.length,xp,levels};
  }

  function spendSoul(cost, quiet=false) {
    const p=game.player;
    if(p.character!=='necromancer')return false;
    if(p.soul+0.001<cost){if(!quiet){showToast('SOUL TIDAK CUKUP');tone(82,.12,'square',.025,-18);}return false;}
    p.soul-=cost;
    return true;
  }

  function corpseRole(enemy) {
    if(enemy.type==='boss')return 'boss';
    if(enemy.brute||enemy.warden||enemy.type==='tank'||enemy.type==='charger')return 'heavy';
    if(enemy.ranged||enemy.sniper||enemy.summoner||enemy.shardcaster||enemy.trapper)return 'ranged';
    return 'melee';
  }

  function spawnCorpseFromEnemy(enemy) {
    const p=game.player;
    if(p.character!=='necromancer')return;
    const quality=(enemy.elite?2:0)+(enemy.type==='boss'?4:0)+(enemy.lastNecroSource==='basic'?1:0);
    const corpse={
      x:enemy.x,y:enemy.y,r:Math.max(7,Math.min(26,enemy.r*.62)),
      sourceType:enemy.type,role:corpseRole(enemy),elite:!!enemy.elite,isBoss:enemy.type==='boss',quality,
      sourceHp:enemy.maxHp,sourceDamage:enemy.damage,sourceSpeed:enemy.speed,sourceR:enemy.r,
      bossKind:enemy.bossKind||null,bossCharacter:enemy.bossCharacter||null,
      bossName:enemy.bossName||null,bossRole:enemy.bossRole||null,isHeroEcho:!!enemy.isHeroEcho,
      color:enemy.color,
      life:enemy.type==='boss'?180:70+Math.min(45,(p.necromancy||0)*.65),
      maxLife:enemy.type==='boss'?180:115
    };
    game.corpses.push(corpse);
    if(game.corpses.length>320){
      const overflow=game.corpses.splice(0,game.corpses.length-320);
      absorbCorpsesIntoLegion(overflow,.35,true);
    }
  }

  function necroUnitType(corpse, forceType=null) {
    if(forceType)return forceType;
    const p=game.player;
    if(corpse?.isBoss){
      // 50% kemungkinan membangkitkan Boss Clone asli dengan statistik dan pola skill boss.
      const roll=Math.random();
      if(roll<.50)return 'bossClone';
      if(roll<.625)return 'bossFighter';
      if(roll<.750)return 'bossTank';
      if(roll<.875)return 'bossRanger';
      return 'bossHealer';
    }

    const roll=Math.random();
    if(roll<.30)return 'fighter';
    if(roll<.60)return 'tank';
    if(roll<.80)return 'ranger';
    return 'healer';
  }

  function createNecroAlly(corpse, forceType=null) {
    const p=game.player;
    p.armyCap=necroArmyCap(p);
    const type=necroUnitType(corpse,forceType);
    if(p.necroArmy.length>=p.armyCap){
      const incomingElite=!!corpse?.isBoss||!!corpse?.elite||type==='commander';
      if(!incomingElite)return null;
      const replaceable=p.necroArmy
        .filter(a=>!a.dead&&!a.bossShadow&&!a.commander)
        .sort((a,b)=>(a.rank||0)-(b.rank||0)||(a.maxHp||0)-(b.maxHp||0)||(a.damage||0)-(b.damage||0));
      const weakest=replaceable[0];
      if(!weakest)return null;
      const idx=p.necroArmy.indexOf(weakest);
      if(idx>=0)p.necroArmy.splice(idx,1);
      burst(weakest.x,weakest.y,weakest.color,14,190,3);
      floatingText(weakest.x,weakest.y-18,'ELITE REPLACEMENT','#b7ffd0',11);
    }
    const defs={
      fighter:{r:11,hp:72,damage:.36,speed:180,range:34,cooldown:.66,color:'#57d77d'},
      tank:{r:16,hp:185,damage:.23,speed:132,range:42,cooldown:.92,color:'#3f9f61',tank:true},
      ranger:{r:10,hp:50,damage:.29,speed:164,range:490,cooldown:1.02,color:'#82e7a0',ranged:true},
      healer:{r:10,hp:58,damage:.08,speed:155,range:430,cooldown:1.08,color:'#b7ffd0',ranged:true,healer:true},
      commander:{r:16,hp:340,damage:.74,speed:172,range:350,cooldown:.76,color:'#d0a7ff',ranged:true,commander:true},
      bossFighter:{r:24,hp:1,damage:1,speed:170,range:62,cooldown:.58,color:'#8dff9e',bossShadow:true,bossFighter:true},
      bossTank:{r:30,hp:1,damage:1,speed:112,range:72,cooldown:1.05,color:'#65c982',bossShadow:true,bossTank:true,tank:true},
      bossRanger:{r:23,hp:1,damage:1,speed:142,range:620,cooldown:.72,color:'#a7ffc0',bossShadow:true,bossRanger:true,ranged:true},
      bossClone:{r:28,hp:1,damage:1,speed:145,range:520,cooldown:.72,color:'#d0a7ff',bossShadow:true,bossClone:true,ranged:true},
      bossHealer:{r:25,hp:1,damage:.1,speed:135,range:620,cooldown:.82,color:'#e2ffe9',bossShadow:true,bossHealer:true,healer:true,ranged:true}
    };
    const d=defs[type]||defs.fighter;
    const logistics=p.armyCapacity||0;
    const commonHpAmp=(1+(p.necromancy||0)*.055)*(1+logistics*.025)*(p.armyHpAmp||1)*(p.monarchTime>0?1.35:1);
    let hp,damage,r=d.r,speed=d.speed,range=d.range,cooldown=d.cooldown;

    if(corpse?.isBoss){
      const sourceHp=Math.max(1,corpse.sourceHp||650);
      const sourceDamage=Math.max(1,corpse.sourceDamage||playerDamage(1));
      const sourceSpeed=Math.max(60,corpse.sourceSpeed||d.speed);
      if(type==='bossClone'){
        // Clone mempertahankan statistik utama boss sebelum mati.
        hp=sourceHp*commonHpAmp;
        damage=sourceDamage*(1+(p.necromancy||0)*.025)*(p.armyDamageAmp||1);
        speed=sourceSpeed;
        r=Math.max(d.r,corpse.sourceR||d.r);
      }else if(type==='bossTank'){
        hp=sourceHp*.82*commonHpAmp;
        damage=sourceDamage*.48*(p.armyDamageAmp||1);
        speed=sourceSpeed*.72;
      }else if(type==='bossRanger'){
        hp=sourceHp*.48*commonHpAmp;
        damage=sourceDamage*.78*(p.armyDamageAmp||1);
        speed=sourceSpeed*.88;
      }else if(type==='bossHealer'){
        hp=sourceHp*.62*commonHpAmp;
        damage=sourceDamage*.18*(p.armyDamageAmp||1);
        speed=sourceSpeed*.78;
      }else{
        hp=sourceHp*.58*commonHpAmp;
        damage=sourceDamage*.92*(p.armyDamageAmp||1);
        speed=sourceSpeed*.95;
      }
    }else{
      const sourceHp=Math.min(300,Math.sqrt(Math.max(1,corpse?.sourceHp||40))*3.4);
      hp=(d.hp+sourceHp)*commonHpAmp;
      damage=playerDamage(d.damage)*(1+(p.necromancy||0)*.04)*(1+logistics*.012)*(p.armyDamageAmp||1);
    }

    // Summon dilemahkan 90% (tersisa 10%). Diterapkan di satu titik ini, setelah
    // SEMUA cabang tipe unit selesai menghitung — kalau ditempel per-cabang, unit
    // baru yang ditambahkan nanti akan luput dari nerf tanpa ketahuan.
    // Kompensasinya: jumlah pasukan naik ke 150 dan Arise jauh lebih sering.
    hp *= necroSummonHpPower();
    damage *= NECRO_SUMMON_DAMAGE_POWER;

    const ally={
      id:++p.armySerial,type,x:corpse?.x??p.x,y:corpse?.y??p.y,r,
      hp,maxHp:hp,damage,
      speed:speed*(1+Math.min(.38,(p.necromancy||0)*.008)),range,cooldown,
      attackTimer:rand(.05,.45),healTimer:rand(.2,.8),abilityTimer:rand(1.2,2.8),specialTimer:rand(2.0,4.4),
      thinkTimer:0,target:null,color:corpse?.isBoss?(corpse.color||d.color):d.color,
      ranged:!!d.ranged&&!(type==='bossClone'&&['titan','chrono','dragon','fighter','guardian','cursedking'].includes(corpse?.bossKind||corpse?.bossCharacter)),healer:!!d.healer,tank:!!d.tank,
      commander:!!d.commander,bossShadow:!!d.bossShadow,bossFighter:!!d.bossFighter,
      bossTank:!!d.bossTank,bossRanger:!!d.bossRanger,bossClone:!!d.bossClone,bossHealer:!!d.bossHealer,
      bossKind:corpse?.bossKind||null,bossCharacter:corpse?.bossCharacter||null,
      bossName:corpse?.bossName||null,bossRole:corpse?.bossRole||null,isHeroEcho:!!corpse?.isHeroEcho,
      rank:corpse?.quality||0,legionLevel:p.legionLevel||1,
      sharedArmyDamageAmp:p.armyDamageAmp||1,sharedArmyHpAmp:p.armyHpAmp||1,
      hit:0,hurtTimer:0,angle:0,slot:p.necroArmy.length,dead:false
    };
    p.necroArmy.push(ally);
    burst(ally.x,ally.y,ally.color,ally.bossShadow?28:14,ally.bossShadow?300:180,ally.bossShadow?5:3);
    addRingEffect(ally.x,ally.y,(ally.bossShadow?70:34)+ally.r,ally.color,ally.bossShadow?.62:.34,ally.bossShadow?8:4);
    if(ally.bossShadow)floatingText(ally.x,ally.y-ally.r-18,`${(ally.bossName||'BOSS').toUpperCase()} → ${type.replace('boss','SHADOW ')}`,'#e2ffe9',15);
    return ally;
  }

  function raiseNearbyCorpses(level=1, free=false, maximum=null) {
    const p=game.player;
    p.armyCap=necroArmyCap(p);
    const logistics=p.armyCapacity||0;
    const fullAtCast=p.necroArmy.length>=p.armyCap;
    const radius=(620+level*70+(p.necromancy||0)*10+logistics*14)*(fullAtCast?1.35:1);
    const summonLimit=maximum??(3+level*2+Math.floor((p.necromancy||0)/3)+Math.floor(logistics/2));
    const candidates=game.corpses
      .filter(c=>distance(p.x,p.y,c.x,c.y)<=radius)
      .sort((a,b)=>(b.isBoss-a.isBoss)||(b.quality-a.quality)||distance(p.x,p.y,a.x,a.y)-distance(p.x,p.y,b.x,b.y));
    let raised=0;
    const fullyAbsorbed=[];
    const raisedTraining=[];

    for(const corpse of candidates){
      const atCap=p.necroArmy.length>=p.armyCap;
      if(!atCap&&raised>=summonLimit)break;
      const cost=corpse.isBoss?38:corpse.elite?5:2;

      if(atCap){
        const canReplace=corpse.isBoss||corpse.elite;
        let ally=null;
        const paidForReplacement=canReplace&&!free&&spendSoul(cost,true);
        if(canReplace&&(free||paidForReplacement))ally=createNecroAlly(corpse);
        if(!ally&&paidForReplacement)p.soul=Math.min(p.maxSoul,p.soul+cost);
        if(ally){
          raised++;
          raisedTraining.push(corpse);
        }else{
          // Army penuh: corpse biasa, elite yang gagal mengganti, dan boss yang tidak terbayar
          // tetap di-Arise sebagai Soul Assimilation tanpa biaya.
          fullyAbsorbed.push(corpse);
        }
        const idx=game.corpses.indexOf(corpse);
        if(idx>=0)game.corpses.splice(idx,1);
        continue;
      }

      if(!free&&!spendSoul(cost,true))continue;
      const ally=createNecroAlly(corpse);
      if(!ally){
        if(!free)p.soul=Math.min(p.maxSoul,p.soul+cost);
        fullyAbsorbed.push(corpse);
      }else{
        raised++;
        raisedTraining.push(corpse);
      }
      const idx=game.corpses.indexOf(corpse);
      if(idx>=0)game.corpses.splice(idx,1);
    }

    // Soul yang menjadi unit tetap memberi sedikit XP; Soul ekstra saat cap penuh memberi training penuh.
    if(raisedTraining.length)absorbCorpsesIntoLegion(raisedTraining,.20,true);
    const assimilation=fullyAbsorbed.length?absorbCorpsesIntoLegion(fullyAbsorbed,1,false):{count:0,xp:0,levels:0};
    const processed=raised+assimilation.count;
    if(processed>0){
      if(raised&&assimilation.count){
        showToast(`ARISE +${raised} · ASSIMILATE ×${assimilation.count} · SOUL LEGION ${p.necroArmy.length}/${p.armyCap}`);
      }else if(raised){
        showToast(`ARISE! SOUL LEGION +${raised} · ${p.necroArmy.length}/${p.armyCap} · LV.${p.legionLevel}`);
      }
      tone(115,.34,'sawtooth',.045,310);
    }
    return processed;
  }

  function damageNecroAlly(ally,amount) {
    if(!ally||ally.dead||amount<=0)return;
    const p=game.player;
    const guard=p.armyMode==='guard'?Math.max(.48,.78-(p.graveWard||0)*.018):1;
    const monarch=p.monarchTime>0?.62:1;
    ally.hp-=amount*guard*monarch;
    ally.hit=.12;
  }

  function findExchangeAlly() {
    const p=game.player,point=pointerToWorld();
    let best=null,bestD=520;
    for(const ally of p.necroArmy){
      if(ally.dead)continue;
      const d=distance(point.x,point.y,ally.x,ally.y);
      if(d<bestD){bestD=d;best=ally;}
    }
    if(!best){
      let far=-1;
      for(const ally of p.necroArmy){const d=distance(p.x,p.y,ally.x,ally.y);if(d>far){far=d;best=ally;}}
    }
    return best;
  }

  function performShadowExchange(level=1) {
    const p=game.player,ally=findExchangeAlly();
    if(!ally)return false;
    const ox=p.x,oy=p.y;
    p.x=clamp(ally.x,60,WORLD.width-60);p.y=clamp(ally.y,60,WORLD.height-60);
    ally.x=ox;ally.y=oy;
    const radius=95+level*14;
    areaDamage(ox,oy,radius,playerDamage(.45+level*.12),{skill:true,noFalloff:true,knockback:42});
    areaDamage(p.x,p.y,radius*1.18,playerDamage(.62+level*.15),{skill:true,noFalloff:true,knockback:55});
    p.hp=Math.min(p.maxHp,p.hp+p.maxHp*(.055+level*.008));
    p.barrier=Math.min(p.barrierMax+p.maxHp*.18,p.barrier+12+level*5);
    p.invuln=Math.max(p.invuln,.42+level*.025);
    for(const unit of p.necroArmy){
      if(distance(unit.x,unit.y,p.x,p.y)>850){
        const a=Math.random()*TAU,rr=rand(80,260);unit.x=p.x+Math.cos(a)*rr;unit.y=p.y+Math.sin(a)*rr;
      }
    }
    addLineEffect(ox,oy,p.x,p.y,'#17261b',16,.34);addLineEffect(ox,oy,p.x,p.y,'#7dff9b',4,.36);
    return true;
  }

  function cycleArmyMode(level=1) {
    const p=game.player,modes=['assault','guard','hunt'];
    p.armyMode=modes[(modes.indexOf(p.armyMode)+1)%modes.length];
    const label=p.armyMode==='assault'?'ASSAULT · DAMAGE':p.armyMode==='guard'?'GUARD · PROTECT':'HUNT · MAP CLEAR';
    showToast(`MONARCH COMMAND: ${label}`);
    addRingEffect(p.x,p.y,130+level*12,p.armyMode==='guard'?'#9be8b0':p.armyMode==='assault'?'#d0a7ff':'#7dff9b',.42,6);
  }

  function summonOrEvolveCommander(level=1) {
    const p=game.player;
    const candidates=p.necroArmy.filter(a=>!a.dead&&!a.commander&&!a.bossShadow);
    let commander=null;

    if(candidates.length){
      // Arise Commander tidak menambah unit. Satu Legion acak dikorbankan dan dinaikkan menjadi Commander.
      commander=candidates[Math.floor(Math.random()*candidates.length)];
      const oldType=commander.type;
      commander.type='commander';
      commander.commander=true;
      commander.ranged=true;
      commander.healer=false;
      commander.tank=false;
      commander.color='#d0a7ff';
      commander.range=Math.max(350,commander.range||0);
      commander.maxHp*=2.10+level*.055;
      commander.hp=commander.maxHp;
      commander.damage*=1.82+level*.045;
      commander.cooldown=Math.max(.30,(commander.cooldown||.76)*.68);
      commander.speed=Math.max(commander.speed||0,172+level*2);
      commander.r=Math.min(25,Math.max(16,commander.r+3));
      commander.rank=Math.max(1,(commander.rank||0)+1);
      commander.attackTimer=0;
      floatingText(commander.x,commander.y-commander.r-16,`${oldType.toUpperCase()} → COMMANDER`,'#e4caff',14);
      addRingEffect(commander.x,commander.y,105+level*5,'#d0a7ff',.62,8);
      showToast('ARISE COMMANDER · 1 RANDOM LEGION REPLACED');
    }else{
      // Jika seluruh pasukan yang tersisa sudah Commander/Boss Shadow, evolusikan satu Commander acak.
      const commanders=p.necroArmy.filter(a=>!a.dead&&a.commander);
      if(!commanders.length)return false;
      commander=commanders[Math.floor(Math.random()*commanders.length)];
      commander.rank++;
      commander.maxHp*=1.14+level*.010;commander.hp=commander.maxHp;
      commander.damage*=1.12+level*.008;commander.cooldown=Math.max(.28,commander.cooldown*.92);
      commander.r=Math.min(26,commander.r+1);
      showToast(`COMMANDER EVOLUTION · RANK ${commander.rank}`);
    }
    for(const ally of p.necroArmy)ally.hp=Math.min(ally.maxHp,ally.hp+ally.maxHp*(.12+level*.008));
    return true;
  }

  function activateShadowMonarch() {
    const p=game.player;
    if(state!=='playing'||p.character!=='necromancer')return;
    if(!p.monarchUnlocked){showToast('SHADOW MONARCH BELUM TERBUKA — LEVEL 15');return;}
    if(p.monarchCooldown>0)return;
    const cost=Math.min(p.maxSoul*.62,55+p.monarchLevel*3);
    if(!spendSoul(cost))return;
    p.monarchBaseCooldown=Math.max(52,95*Math.pow(.945,Math.max(0,p.monarchLevel-1))*Math.pow(.99,p.monarchCommand||0));
    p.monarchCooldown=p.monarchBaseCooldown*scalingCooldownMultiplier(p);
    p.monarchTime=Math.min(34,18+p.monarchLevel*2+(p.monarchCommand||0)*.35);
    p.armyCap=necroArmyCap(p);
    raiseNearbyCorpses(Math.max(4,p.skills.nova.level||1),true,18+p.monarchLevel*5+Math.floor((p.armyCapacity||0)/2));
    for(const ally of p.necroArmy){
      ally.maxHp*=1.12;ally.hp=ally.maxHp;ally.damage*=1.10;ally.attackTimer=0;
      if(!ally.commander&&!ally.bossShadow&&Math.random()<Math.min(.5,.12+p.monarchLevel*.06)){
        ally.damage*=1.18;ally.maxHp*=1.16;ally.hp=ally.maxHp;ally.rank++;
      }
    }
    p.hp=Math.min(p.maxHp,p.hp+p.maxHp*.30);p.barrier=Math.min(p.barrierMax+p.maxHp*.25,p.barrier+30+p.maxHp*.18);p.invuln=1.1;
    addRingEffect(p.x,p.y,430+p.monarchLevel*25,'#7dff9b',.9,12);burst(p.x,p.y,'#7dff9b',65,450,6);
    showToast(`SHADOW MONARCH · SOUL LEGION ${p.necroArmy.length}/100 · LV.${p.legionLevel}`);tone(58,.9,'sawtooth',.075,620);
  }

  function shootNecromancer() {
    const p=game.player;
    if(p.shootTimer>0||p.dashDuration>0)return;
    p.shootTimer=p.fireRate;
    const aim=getAttackAim(900),base=angleTo(p.x,p.y,aim.x,aim.y);
    const count=Math.min(4,p.projectiles);
    const spacing=count===1?0:.085;
    for(let i=0;i<count;i++){
      const a=base+(i-(count-1)/2)*spacing;
      game.bullets.push({
        x:p.x+Math.cos(a)*19,y:p.y+Math.sin(a)*19,
        vx:Math.cos(a)*p.bulletSpeed,vy:Math.sin(a)*p.bulletSpeed,speed:p.bulletSpeed,
        r:6,life:p.bulletLife,damage:playerDamage(.94+(p.necromancy||0)*.018),pierce:p.pierce,
        player:true,homing:1.2+p.homing+(p.necromancy||0)*.035,homingRange:820+(p.necromancy||0)*18,
        necroSource:'basic',soulMark:1,color:'#7dff9b'
      });
    }
    tone(235,.05,'triangle',.02,-70);
  }

  function updateCorpses(dt) {
    const faded=[];
    for(let i=game.corpses.length-1;i>=0;i--){
      const corpse=game.corpses[i];corpse.life-=dt;
      if(corpse.life<=0){
        faded.push(corpse);
        game.corpses.splice(i,1);
      }
    }
    // Fallback anti-mubazir: Soul yang terlalu lama tidak dipanggil tetap masuk ke Legion Training 25%.
    if(faded.length&&game.player.character==='necromancer')absorbCorpsesIntoLegion(faded,.25,true);
  }

  function necroSampleTarget(ally,enemies,range=Infinity) {
    if(!enemies.length)return null;
    let best=null,bestD=range;
    const samples=Math.min(14,enemies.length);
    const seed=(ally.id*17+Math.floor(game.time*3))%enemies.length;
    for(let n=0;n<samples;n++){
      const enemy=enemies[(seed+n*7)%enemies.length];
      if(!enemy||enemy.dead)continue;
      const d=distance(ally.x,ally.y,enemy.x,enemy.y);
      if(d<bestD){bestD=d;best=enemy;}
    }
    return best;
  }

  function fireNecroAllyProjectile(ally,target,count=1,spread=.12,options={}) {
    if(!target||target.dead)return;
    const base=angleTo(ally.x,ally.y,target.x,target.y);
    const speed=options.speed||520;
    for(let i=0;i<count;i++){
      const a=base+(i-(count-1)/2)*spread;
      game.bullets.push({
        x:ally.x+Math.cos(a)*(ally.r+3),y:ally.y+Math.sin(a)*(ally.r+3),
        vx:Math.cos(a)*speed,vy:Math.sin(a)*speed,speed,
        r:options.r||5,life:options.life||2.4,damage:options.damage||ally.damage,
        pierce:options.pierce||0,player:true,homing:options.homing||0,
        homingRange:options.homingRange||720,explosive:options.explosive||0,
        necroSource:'army',color:options.color||ally.color
      });
    }
  }

  function healNecroTarget(ally,target,amount,label='HEAL') {
    if(!target||amount<=0)return 0;
    const isPlayer=target===game.player;
    const missing=Math.max(0,target.maxHp-target.hp);
    const healed=Math.min(missing,amount);
    if(healed<=0)return 0;
    target.hp+=healed;
    addLineEffect(ally.x,ally.y,target.x,target.y,ally.bossHealer?'#ffffff':'#b7ffd0',ally.bossHealer?6:3,.28);
    addRingEffect(target.x,target.y,(target.r||14)+18,ally.color,.26,3);
    floatingText(target.x,target.y-(target.r||14)-12,`${label} +${Math.ceil(healed)}`,'#caffd8',12);
    return healed;
  }

  function updateNecroBossCloneAbility(ally,dt,target,damageMult=1) {
    if(!ally.bossClone||!target||target.dead)return;
    ally.abilityTimer-=dt;
    ally.specialTimer-=dt;
    const kind=ally.bossKind||ally.bossCharacter||'titan';
    if(ally.abilityTimer<=0){
      if(kind==='titan'){
        areaDamage(target.x,target.y,115+ally.r,ally.damage*.72*damageMult,{skill:true,noFalloff:true,knockback:65});
        addRingEffect(target.x,target.y,125+ally.r,ally.color,.42,7);
      }else if(kind==='storm'){
        const living=game.enemies.filter(e=>!e.dead).slice(0,12);
        for(const enemy of living)fireNecroAllyProjectile(ally,enemy,1,0,{speed:300,damage:ally.damage*.48*damageMult,homing:1.1,color:'#8ffcff'});
      }else if(kind==='hive'){
        areaDamage(ally.x,ally.y,210,ally.damage*.42*damageMult,{skill:true,noFalloff:true});
        ally.hp=Math.min(ally.maxHp,ally.hp+ally.maxHp*.045);
        for(const unit of game.player.necroArmy){if(!unit.dead&&distance(unit.x,unit.y,ally.x,ally.y)<260)unit.hp=Math.min(unit.maxHp,unit.hp+unit.maxHp*.025);}
      }else if(kind==='chrono'||kind==='shadow'){
        const ox=ally.x,oy=ally.y,a=angleTo(ally.x,ally.y,target.x,target.y);
        ally.x=clamp(target.x-Math.cos(a)*80,60,WORLD.width-60);ally.y=clamp(target.y-Math.sin(a)*80,60,WORLD.height-60);
        addLineEffect(ox,oy,ally.x,ally.y,ally.color,8,.30);
        areaDamage(target.x,target.y,95+ally.r,ally.damage*.85*damageMult,{skill:true,noFalloff:true,knockback:38});
      }else if(kind==='dragon'){
        const targets=game.enemies.filter(e=>!e.dead).slice(0,8);
        for(const enemy of targets){areaDamage(enemy.x,enemy.y,72,ally.damage*.46*damageMult,{skill:true,noFalloff:true});addRingEffect(enemy.x,enemy.y,74,'#ffb84d',.28,4);}
      }else if(kind==='ship'){
        fireNecroAllyProjectile(ally,target,5,.10,{speed:610,damage:ally.damage*.38*damageMult,pierce:1,homing:.65,color:'#8ffcff'});
      }else if(kind==='tank'){
        fireNecroAllyProjectile(ally,target,3,.15,{speed:390,damage:ally.damage*.55*damageMult,explosive:88,color:'#ffb84d'});
        ally.hp=Math.min(ally.maxHp,ally.hp+ally.maxHp*.035);
      }else if(kind==='sorcerer'){
        fireNecroAllyProjectile(ally,target,3,.11,{speed:460,damage:ally.damage*.72*damageMult,explosive:105,homing:1.4,color:'#b567ff'});
      }else if(kind==='necromancer'){
        fireNecroAllyProjectile(ally,target,4,.14,{speed:430,damage:ally.damage*.52*damageMult,homing:1.8,explosive:48,color:'#7dff9b'});
        for(const unit of game.player.necroArmy){if(!unit.dead&&distance(unit.x,unit.y,ally.x,ally.y)<330)unit.hp=Math.min(unit.maxHp,unit.hp+unit.maxHp*.03);}
      }else if(kind==='fighter'){
        areaDamage(target.x,target.y,120,ally.damage*1.05*damageMult,{skill:true,noFalloff:true,knockback:82});
        burst(target.x,target.y,'#ff335f',25,330,4);shake=Math.max(shake,6);
      }else if(kind==='guardian'){
        for(let n=0;n<12;n++)areaDamage(target.x+rand(-55,55),target.y+rand(-55,55),42,ally.damage*.16*damageMult,{skill:true,noFalloff:true});
        addRingEffect(target.x,target.y,145,'#63e7ff',.42,7);
      }else if(kind==='cursedking'){
        const a=angleTo(ally.x,ally.y,target.x,target.y);
        for(let n=0;n<10;n++){
          const aa=a+(n-4.5)*.07;
          const x2=ally.x+Math.cos(aa)*760,y2=ally.y+Math.sin(aa)*760;
          addLineEffect(ally.x,ally.y,x2,y2,'#ff5266',4,.20);
          for(const enemy of game.enemies){if(!enemy.dead&&pointSegmentDistance(enemy.x,enemy.y,ally.x,ally.y,x2,y2)<30+enemy.r)damageEnemy(enemy,ally.damage*.22*damageMult,enemy.x,enemy.y,{skill:true,noChain:true,ignoreBarrier:true});}
        }
        areaDamage(target.x,target.y,160,ally.damage*.75*damageMult,{skill:true,noFalloff:true,knockback:80});
      }else{
        fireNecroAllyProjectile(ally,target,3,.13,{damage:ally.damage*.55*damageMult,homing:1.0,explosive:50});
      }
      ally.abilityTimer=Math.max(1.2,3.4-(ally.rank||0)*.08);
    }
    if(ally.specialTimer<=0){
      // Evolution pulse meniru fase/skill besar boss tanpa menyerang Necromancer.
      areaDamage(target.x,target.y,150+ally.r,ally.damage*.70*damageMult,{skill:true,noFalloff:true,knockback:55});
      addRingEffect(target.x,target.y,160+ally.r,ally.color,.55,9);
      ally.specialTimer=Math.max(3.5,6.2-(ally.rank||0)*.10);
    }
  }

  function updateNecroArmy(dt) {
    const p=game.player;
    if(p.character!=='necromancer')return;
    p.armyCap=necroArmyCap(p);
    if(p.necroArmy.length>p.armyCap)p.necroArmy.length=p.armyCap;
    syncNecroLegionToGlobalPower();
    p.soul=Math.min(p.maxSoul,p.soul+(p.soulRegen+(p.soulFurnace||0)*.045)*dt);
    p.monarchCooldown=Math.max(0,p.monarchCooldown-dt);
    p.monarchTime=Math.max(0,p.monarchTime-dt);
    p.necroThreatTime=Math.max(0,(p.necroThreatTime||0)-dt);
    if(p.necroThreatTime<=0||p.necroThreat?.dead)p.necroThreat=null;

    const livingEnemies=game.enemies.filter(e=>!e.dead);
    const commander=p.necroArmy.find(a=>a.commander&&!a.dead);
    const commandAura=commander?1.12+Math.min(.42,(p.monarchCommand||0)*.015+commander.rank*.025):1;
    const logistics=p.armyCapacity||0;
    const modeDamage=p.armyMode==='assault'?1.30+(p.skills.overdrive.level||0)*.035:p.armyMode==='hunt'?1.10:1;
    const modeDefense=p.armyMode==='guard'?Math.max(.34,.68-(p.skills.overdrive.level||0)*.026-(p.graveWard||0)*.014-logistics*.004):1;
    const monarchPower=p.monarchTime>0?1.65+(p.monarchLevel||0)*.05:1;
    const guardThreat=(p.armyMode==='guard'&&p.necroThreat&&!p.necroThreat.dead)
      ?p.necroThreat
      :p.armyMode==='guard'?nearestEnemyFrom(p.x,p.y,900+logistics*15):null;

    let injuredAlly=null,injuredRatio=1;
    for(const unit of p.necroArmy){
      if(unit.dead||unit.healer)continue;
      const ratio=unit.hp/Math.max(1,unit.maxHp);
      if(ratio<injuredRatio){injuredRatio=ratio;injuredAlly=unit;}
    }

    for(let i=p.necroArmy.length-1;i>=0;i--){
      const ally=p.necroArmy[i];
      if(ally.dead||ally.hp<=0){burst(ally.x,ally.y,ally.color,ally.bossShadow?22:10,160,3);p.necroArmy.splice(i,1);continue;}
      ally.hit=Math.max(0,(ally.hit||0)-dt);
      ally.attackTimer=Math.max(0,ally.attackTimer-dt*(p.armyAttackSpeed||1)*(p.monarchTime>0?1.45:1));
      ally.healTimer=Math.max(0,(ally.healTimer||0)-dt*(1+logistics*.018));
      ally.thinkTimer-=dt;ally.hurtTimer=Math.max(0,(ally.hurtTimer||0)-dt);
      if(distance(ally.x,ally.y,p.x,p.y)<420)ally.hp=Math.min(ally.maxHp,ally.hp+ally.maxHp*(.003+(p.graveWard||0)*.00022+logistics*.00008)*dt);

      if(ally.healer){
        const healTarget=p.hp<p.maxHp*.995?p:injuredAlly;
        if(healTarget){
          const d=distance(ally.x,ally.y,healTarget.x,healTarget.y);
          ally.angle=angleTo(ally.x,ally.y,healTarget.x,healTarget.y);
          if(d<=ally.range+(healTarget.r||14)){
            if(ally.healTimer<=0){
              const bossAmp=ally.bossHealer?3.3:1;
              const amount=(p.maxHp*(.018+(p.necromancy||0)*.0007+logistics*.0009)+ally.damage*.10)*bossAmp*(p.monarchTime>0?1.35:1)*(p.armyHealingAmp||1);
              healNecroTarget(ally,healTarget,amount,ally.bossHealer?'BOSS HEAL':'SHADOW HEAL');
              ally.healTimer=Math.max(.28,ally.cooldown/(1+logistics*.018)/(p.monarchTime>0?1.35:1));
            }
          }else{
            const a=ally.angle,speed=ally.speed*(p.armyMode==='guard'?1.18:1)*(p.armyMoveSpeedAmp||1);
            ally.x=clamp(ally.x+Math.cos(a)*speed*dt,40,WORLD.width-40);
            ally.y=clamp(ally.y+Math.sin(a)*speed*dt,40,WORLD.height-40);
          }
        }else if(distance(ally.x,ally.y,p.x,p.y)>160){
          const a=angleTo(ally.x,ally.y,p.x,p.y),move=ally.speed*(p.armyMoveSpeedAmp||1);ally.x+=Math.cos(a)*move*dt;ally.y+=Math.sin(a)*move*dt;
        }
        continue;
      }

      if(ally.thinkTimer<=0||!ally.target||ally.target.dead){
        if(p.armyMode==='guard'&&guardThreat)ally.target=guardThreat;
        else{
          const search=p.armyMode==='hunt'?1700:p.armyMode==='assault'?1050:700;
          ally.target=necroSampleTarget(ally,livingEnemies,search);
        }
        ally.thinkTimer=rand(.20,.42);
      }
      if(p.armyMode==='guard'&&guardThreat)ally.target=guardThreat;

      let target=ally.target;
      let desiredX=p.x,desiredY=p.y;
      if(p.armyMode==='guard'){
        if(target&&!target.dead){
          const a=angleTo(p.x,p.y,target.x,target.y);
          const lane=(ally.id%13-6)*14;
          desiredX=p.x+Math.cos(a)*(75+(ally.tank||ally.bossTank?35:0))+Math.cos(a+Math.PI/2)*lane;
          desiredY=p.y+Math.sin(a)*(75+(ally.tank||ally.bossTank?35:0))+Math.sin(a+Math.PI/2)*lane;
        }else{
          const formationIndex=ally.id%150,perRing=25;
          const ring=1+Math.floor(formationIndex/perRing),slot=formationIndex%perRing,angle=game.time*(.16+ring*.012)+slot/perRing*TAU;
          desiredX=p.x+Math.cos(angle)*(60+ring*34);desiredY=p.y+Math.sin(angle)*(60+ring*34);
          target=null;
        }
        if(distance(ally.x,ally.y,p.x,p.y)>850){
          const a=Math.random()*TAU,rr=rand(75,220);ally.x=p.x+Math.cos(a)*rr;ally.y=p.y+Math.sin(a)*rr;
        }
      }else if(!target){
        const angle=(ally.id%29)/29*TAU;desiredX=p.x+Math.cos(angle)*(130+(ally.id%6)*30);desiredY=p.y+Math.sin(angle)*(130+(ally.id%6)*30);
      }

      if(target&&!target.dead){
        ally.angle=angleTo(ally.x,ally.y,target.x,target.y);
        const d=distance(ally.x,ally.y,target.x,target.y);
        updateNecroBossCloneAbility(ally,dt,target,modeDamage*commandAura*monarchPower);
        if(d<=ally.range+target.r){
          if(ally.attackTimer<=0){
            const damage=ally.damage*modeDamage*commandAura*monarchPower*necroCoordinationMultiplier(p);
            if(ally.bossRanger){
              fireNecroAllyProjectile(ally,target,3,.11,{speed:610,damage:damage*.48,pierce:2,homing:1.5,explosive:68,color:ally.color});
            }else if(ally.ranged){
              fireNecroAllyProjectile(ally,target,ally.commander?2:1,.10,{speed:ally.commander?560:520,damage,pierce:ally.commander?1:0,homing:ally.commander?2.2:.8,explosive:ally.commander?38:0,color:ally.color});
            }else{
              damageEnemy(target,damage,target.x,target.y,{skill:true,noChain:true,necroSource:'army'});
              if(ally.tank||ally.bossFighter||ally.bossTank||ally.bossShadow){
                const radius=ally.bossShadow?92+ally.r:52+ally.r;
                areaDamage(target.x,target.y,radius,damage*(ally.bossFighter?.68:ally.bossTank?.42:.34),{skill:true,noCrit:true,noChain:true,knockback:ally.bossFighter?52:24});
                addRingEffect(target.x,target.y,radius,ally.color,.22,3);
              }
            }
            ally.attackTimer=Math.max(.16,ally.cooldown/(p.armyAttackSpeed||1)/(p.monarchTime>0?1.45:1));
          }
        }else if(p.armyMode==='guard'){
          const leash=720+logistics*14;
          const targetFromPlayer=distance(p.x,p.y,target.x,target.y);
          if(targetFromPlayer<=leash){
            const interceptAngle=angleTo(p.x,p.y,target.x,target.y);
            const standOff=ally.ranged?Math.min(ally.range*.72,260):Math.max(28,target.r+ally.r+12);
            desiredX=target.x-Math.cos(interceptAngle)*standOff;
            desiredY=target.y-Math.sin(interceptAngle)*standOff;
          }
        }else{
          desiredX=target.x;desiredY=target.y;
        }
        if(d<ally.r+target.r+4&&ally.hurtTimer<=0){damageNecroAlly(ally,target.damage*.40*modeDefense);ally.hurtTimer=.68;}
      }

      const desiredDistance=distance(ally.x,ally.y,desiredX,desiredY);
      if((!target||p.armyMode==='guard'||distance(ally.x,ally.y,target.x,target.y)>ally.range+target.r)&&desiredDistance>16){
        const a=angleTo(ally.x,ally.y,desiredX,desiredY);
        const speed=ally.speed*(p.armyMode==='hunt'?1.20:p.armyMode==='guard'&&guardThreat?1.28:1)*(p.monarchTime>0?1.22:1)*(p.armyMoveSpeedAmp||1);
        ally.x=clamp(ally.x+Math.cos(a)*speed*dt,40,WORLD.width-40);
        ally.y=clamp(ally.y+Math.sin(a)*speed*dt,40,WORLD.height-40);ally.angle=a;
      }
    }
  }

  function shootSorcerer() {
    const p=game.player;
    if (p.shootTimer>0 || p.dashDuration>0 || p.purpleAiming) return;
    // Basic attack Sorcerer sengaja lambat (fireRate .42 -> .62), tapi tiap dash
    // membuka jendela 0.5 detik dengan kecepatan tembak 2.5x. Jadi ada ritme
    // "dash lalu burst", bukan sekadar menahan klik terus-menerus.
    p.shootTimer = (p.dashRushTime||0) > 0 ? p.fireRate/2.5 : p.fireRate;

    const aim=getAttackAim(880);
    const base=angleTo(p.x,p.y,aim.x,aim.y);
    p.basicCycle=(p.basicCycle+1)%3;
    const forcedRed=p.redModeTime>0;
    const red=forcedRed || p.basicCycle===0;
    const redLevel=Math.max(1,p.skills.overdrive.level||1);
    const domain=sorcererInDomain();
    const count=sorcererProjectileCount(p);
    const hunter=p.hunterProjectile||0;
    const spacing=Math.max(.026,.105-count*.0055);
    const perProjectile=count===1?1:.82+Math.min(.13,hunter*.012);
    const dmg=playerDamage(red?(1.20+redLevel*.055):(.88+effectiveRank(p.spatialCompression||0)*.008))*(domain?1.08:1)*perProjectile*(1+effectiveRank(hunter)*.010);
    const homingPower=.38+p.homing+hunter*.92+(red?.16:.42)+(domain?.45:0);
    const homingRange=760+hunter*90+p.homing*55+(domain?220:0);

    for(let i=0;i<count;i++){
      const a=base+(i-(count-1)/2)*spacing;
      game.bullets.push({
        x:p.x+Math.cos(a)*18,y:p.y+Math.sin(a)*18,
        vx:Math.cos(a)*p.bulletSpeed,vy:Math.sin(a)*p.bulletSpeed,speed:p.bulletSpeed,
        r:(red?8:6)+Math.min(2,hunter*.08),life:p.bulletLife*(domain?1.25:1)*(1+hunter*.012),
        damage:dmg,pierce:p.pierce+(red&&p.skills.overdrive.level>=4?1:0)+Math.floor(hunter/8),
        player:true,homing:homingPower,homingRange,azure:!red,redAttack:red,sorcererBasic:true,
        explosive:red?92+redLevel*28+Math.pow(redLevel,1.34)*11+(domain?70:0)+hunter*3:0,
        color:red?'#ff4f6d':'#4f8fff'
      });
    }
    tone(red?170:390,.045,red?'sawtooth':'sine',.02,red?160:80);
  }

  function castPurple(level, extra=false) {
    const p=game.player;
    const count=level>=10?3:level>=7?2:1;
    const base=p.purpleAim;
    for(let i=0;i<count;i++){
      const a=i===0?base:base+i*TAU/count;
      const main=i===0;
      const speed=500+level*24;
      game.bullets.push({x:p.x+Math.cos(a)*30,y:p.y+Math.sin(a)*30,
        vx:Math.cos(a)*speed,vy:Math.sin(a)*speed,speed,
        r:(20+level*2.5)*2.35,life:1.55,damage:playerDamage((3.0+level*.48)*4*(main?1:.42)),pierce:99,
        player:true,homing:0,purple:true,purpleMain:main,purpleLevel:level,trailTimer:0,color:'#b567ff'});
    }
    addRingEffect(p.x,p.y,145+level*16,'#c77dff',.62,11);

    // Purple kini murni sebagai senjata penghancur. Ia tidak lagi memberikan Infinity gratis.
    // Distorsi setelah Purple justru membuat biaya Infinity dua kali lipat selama 10 detik.
    p.domainCooldown=Math.max(0,p.domainCooldown*.78-5);
    p.freeInfinityTime=0;
    p.infinityOverloadTime=Math.max(p.infinityOverloadTime||0,10);
    p.purpleGuardTime=Math.max(p.purpleGuardTime,2.5+level*.18);
    p.hp=Math.min(p.maxHp,p.hp+p.maxHp*(.035+level*.0025));
    grantSorcererGuard(10+level*3+p.maxHp*.035,true);
    p.invuln=Math.max(p.invuln,.42);
    // Setelah Purple, basic attack kembali otomatis. Cast Purple mematikan auto
    // attack saat masuk mode aim, jadi tanpa ini player harus menyalakannya lagi
    // secara manual tiap kali selesai menembak Purple.
    p.autoAttack=true;
    p.aimMode='auto';
    updateAimModeUI();
    updateAutoAttackUI();
    showToast('PURPLE RELEASED · MAXIMUM DESTRUCTION · AUTO ATTACK AKTIF');
    shake=Math.max(shake,18);
  }

  function beginPurpleHold(source='input') {
    if(state!=='playing'||game?.player?.character!=='sorcerer')return false;
    const p=game.player,skill=p.skills.tempest,def=getSkillDef('tempest','sorcerer');
    if(!skill?.unlocked){showToast(`${def.label} BELUM TERBUKA — CAPAI SKILL MILESTONE`);return true;}
    if(p.purpleAiming){showToast('PURPLE SUDAH DALAM AIM MODE');return true;}
    if(skill.timer>0){showToast(`PURPLE COOLDOWN ${skill.timer.toFixed(1)}s`);return true;}
    if(p.purpleHoldActive)return true;
    p.purpleHoldActive=true;p.purpleHoldTime=0;p.purpleHoldTriggered=false;p.purpleHoldSource=source;
    showToast('HOLD PURPLE · 5.0s UNTUK MAXIMUM EXPLOSION');
    tone(110,.16,'sine',.025,55);
    return true;
  }

  function castMaximumPurpleExplosion() {
    const p=game.player,skill=p.skills.tempest,level=Math.max(1,skill.level||1),def=getSkillDef('tempest','sorcerer');
    if(!p.purpleHoldActive||p.purpleHoldTriggered||skill.timer>0)return false;
    const freeDomain=sorcererInDomain()&&p.domainFreePurple;
    const cost=(def.manaCost||45)*1.55;
    if(!freeDomain&&!spendMana(cost,false,true)){
      p.purpleHoldActive=false;p.purpleHoldTime=0;p.purpleHoldTriggered=false;
      showToast('MAXIMUM PURPLE GAGAL · MANA TIDAK CUKUP');
      return false;
    }
    if(freeDomain)p.domainFreePurple=false;
    const cdMult=Math.pow(.95,Math.max(0,level-1))*Math.max(.62,1-p.cooldownReduction)*scalingCooldownMultiplier(p);
    skill.timer=skill.cooldown*cdMult*1.35*(sorcererInDomain()?.52:1)*sorcererSixEyesCooldownPenalty(p);
    p.purpleHoldTriggered=true;p.purpleHoldActive=false;p.purpleHoldTime=PURPLE_HOLD_SECONDS;
    const radius=Math.min(1850,760+level*70+Math.pow(level,1.22)*24+effectiveRank(p.spatialCompression||0)*18);
    // Purple blast ikut naik 300% (x4) sejalan dengan Purple biasa.
    const damage=playerDamage((4.6+level*.72+effectiveRank(p.limitlessCycle||0)*.045)*4);
    purpleAnnihilationBurst(p.x,p.y,radius,damage,level,true);
    game.fields.push({type:'purpleVoid',x:p.x,y:p.y,r:radius*.46,life:3.8+level*.10,maxLife:3.8+level*.10,tick:0,damage:damage*.075,color:'#a855f7'});
    for(const enemy of game.enemies){
      if(enemy.dead||distance(p.x,p.y,enemy.x,enemy.y)>radius+enemy.r)continue;
      enemy.stunTimer=Math.max(enemy.stunTimer||0,enemy.type==='boss'?.38:1.8+level*.05);
      enemy.slowTimer=Math.max(enemy.slowTimer||0,3.2);
      enemy.slowAmount=Math.max(enemy.slowAmount||0,.72);
    }
    p.infinityOverloadTime=Math.max(p.infinityOverloadTime||0,15);
    p.purpleGuardTime=Math.max(p.purpleGuardTime,4+level*.2);
    p.invuln=Math.max(p.invuln,.75);
    grantSorcererGuard(20+level*5+p.maxHp*.08,true);
    addRingEffect(p.x,p.y,radius,'#e0b8ff',1.25,24);
    burst(p.x,p.y,'#ffffff',100,760,10);
    showToast('MAXIMUM PURPLE · 5 SECOND HOLD · CATASTROPHIC EXPLOSION');
    shake=Math.max(shake,30);tone(46,1.1,'sawtooth',.09,980);
    return true;
  }

  function releasePurpleHold() {
    const p=game?.player;
    if(!p||p.character!=='sorcerer'||!p.purpleHoldActive)return false;
    const triggered=p.purpleHoldTriggered;
    p.purpleHoldActive=false;
    const held=p.purpleHoldTime||0;
    p.purpleHoldTime=0;
    if(triggered)return true;
    if(held<PURPLE_HOLD_SECONDS)activateSkill('tempest');
    return true;
  }

  function activateDomain() {
    const p=game.player;
    if(state!=='playing')return;
    if(p.character==='necromancer'){activateShadowMonarch();return;}
    if(p.character==='fighter'){activateLastStand(false);return;}
    if(p.character==='guardian'){activateAstralOverdrive();return;}
    if(p.character==='cursedking'){activateMalevolentShrine();return;}
    if(p.character==='engineer'){activateGenesisProtocol();return;}
    if(p.character!=='sorcerer')return;
    if(!p.domainUnlocked){showToast('INFINITE VOID BELUM TERBUKA — LEVEL 15');return;}
    if(p.domainCooldown>0||p.domainBurnout>0)return;
    // Domain jauh lebih boros di early (88% mana di wave 1) dan mengendur ke 65%
    // di wave 20. Cooldown dasarnya tetap panjang tapi lantainya turun 42 -> 30
    // detik supaya di mid game sudah terasa enak dipakai berulang.
    const domainFraction=domainManaFraction();
    if(p.mana<p.maxMana*domainFraction){showToast(`DOMAIN MEMBUTUHKAN ${Math.round(domainFraction*100)}% MANA`);return;}
    p.mana-=p.maxMana*domainFraction;
    p.domainBaseCooldown=Math.max(30,75*Math.pow(.94,Math.max(0,p.domainLevel-1))*Math.pow(.985,p.limitlessCycle||0));
    p.domainCooldown=p.domainBaseCooldown*scalingCooldownMultiplier(p)*sorcererSixEyesCooldownPenalty(p);
    p.domainFieldId++;
    const duration=Math.min(22,14+p.domainLevel*1.15);
    p.domainOverclockTime=duration;
    p.domainFreePurple=true;
    p.freeInfinityTime=0;
    p.infinityActive=false;
    p.manaBreak=0;
    p.hp=Math.min(p.maxHp,p.hp+p.maxHp*(.05+p.domainLevel*.004)*survivalHealingMultiplier(p));
    grantSorcererGuard(p.maxHp*(.07+p.domainLevel*.007)+10,true);
    p.invuln=Math.max(p.invuln,.45);
    for(const skill of Object.values(p.skills))skill.timer*=.65;
    game.fields.push({type:'domain',id:p.domainFieldId,x:p.x,y:p.y,r:360+p.domainLevel*22,
      life:duration,maxLife:duration,tick:0,color:'#8a78ff'});
    showToast('DOMAIN EXPANSION: INFINITE VOID · INFINITY TERKUNCI');
    tone(70,.8,'sawtooth',.07,600);
  }

  // Cursed King memukul 3x lebih keras (+200%) sejak wave 10 dan seterusnya.
  //
  // Dipisah jadi fungsi sendiri, BUKAN ditambahkan ke `activePower` di dalam
  // playerDamage, karena activePower lewat softCap(1.65, .30, 2.35) — dan
  // activePower Cursed King sudah mepet plafon itu dari curse energy + True King
  // + shrine + territory. Kalau +200% dimasukkan ke sana, yang benar-benar keluar
  // cuma sekitar +20%, dan buffnya praktis tidak terasa.
  const CURSED_KING_LATE_WAVE = 10;
  const CURSED_KING_LATE_DAMAGE = 3;
  function cursedKingLateDamage(p = game?.player, wave = game?.wave || 1) {
    if (!p || p.character !== 'cursedking' || wave < CURSED_KING_LATE_WAVE) return 1;
    return CURSED_KING_LATE_DAMAGE;
  }

  function playerDamage(multiplier = 1) {
    const p = game.player;
    const skillLevel = p.skills.overdrive.level;
    let activePower = 1;
    if (p.character === 'ship' && p.overdriveTime > 0) activePower = 1.14 + skillLevel * .025;
    else if (p.character === 'tank' && p.fortressTime > 0) activePower = 1.10 + skillLevel * .018;
    else if (p.character === 'shadow') {
      if (p.ascensionTime > 0) activePower = 1.18 + Math.max(0, p.skills.tempest.level - 1) * .032;
      if (p.perfectEclipseTime > 0) activePower *= 1.20;
    } else if (p.character === 'sorcerer') {
      const inside = game.fields?.some(f => f.type === 'domain' && distance(f.x, f.y, p.x, p.y) < f.r);
      if (inside) activePower = 1.36;
      if (p.domainBurnout > 0) activePower *= .84;
    } else if (p.character === 'necromancer' && p.monarchTime > 0) {
      activePower = 1.20 + effectiveRank(p.monarchLevel || 0) * .018;
    } else if (p.character === 'fighter') {
      activePower = softCap(fighterLowHpPower(p) * (1 + effectiveRank(p.neverGiveUpStacks || 0, 12, .18) * .010), 1.65, .25, 2.05);
      if (p.jackpotTime > 0) activePower *= 1.12 + effectiveRank(p.jackpotFever || 0) * .006;
      if (p.lastStandTime > 0) activePower *= 1.20 + effectiveRank(p.lastStandLevel || 0) * .012;
    } else if (p.character === 'guardian') {
      const ratio = guardianSyncRatio(p);
      activePower = 1 + ratio * (.38 + effectiveRank(p.synchronizationMastery || 0) * .008);
      if (p.guardianManifestTime > 0) activePower *= 1.20 + effectiveRank(p.manifestation || 0) * .009;
      if (p.astralOverdriveTime > 0) activePower *= 1.30 + effectiveRank(p.astralLevel || 0) * .012;
    } else if (p.character === 'cursedking') {
      const ratio = curseEnergyRatio(p);
      activePower = 1.18 + ratio * (.30 + effectiveRank(p.curseEnergyMastery || 0) * .008);
      if (p.trueKingTime > 0) activePower *= 1.32 + effectiveRank(p.curseEnergyMastery || 0) * .006;
      const shrine=game.fields?.find(f=>f.type==='malevolentShrine'&&f.life>0);
      if (shrine&&distance(p.x,p.y,shrine.x,shrine.y)<shrine.r) activePower *= 1.28;
      // Buff Dismantle Territory: +20% damage selama berdiri di dalamnya.
      if (inDismantleTerritory(p)) activePower *= 1.20;
    }

    const rawGrowth = (1 + Math.min(.75, p.soulPower || 0)) * p.damageAmp * p.skillPower;
    const growth = softCap(rawGrowth, 2.15, .28, 4.80);
    activePower = softCap(activePower, 1.65, .30, 2.35);
    const comboPower = p.character === 'ship' ? 1 + Math.min(.50, p.combo * (.0032 + p.characterMastery * .00012)) : 1;
    const mastery = p.character === 'tank' ? 1 + effectiveRank(p.characterMastery || 0) * .018 : 1;
    const classBudget = BALANCE.heroDamage[p.character] || 1;
    // Lewat wave setara: bantuan early game harus menutupi porsi perjalanan yang
    // sama di tiap mode, bukan 20 wave mentah (yang di nightmare = 40% seluruh run).
    const wave = normalizedWave(game?.wave || 1);
    const earlyHeroBoost = wave<=3?1.38:wave<=6?1.30:wave<=10?1.20:wave<=20?1.08:1;
    // POWER POTION dikalikan DI LUAR softCap(activePower). Kalau ikut masuk ke
    // dalam softcap, "2x damage" hasilnya cuma sekitar 1.2x karena activePower
    // sudah mepet plafon 2.35 dari buff karakter — janjinya tidak akan ditepati.
    const itemPower = (p.itemPowerTime || 0) > 0 ? ITEM_POWER_MULTIPLIER : 1;
    return p.damage * growth * activePower * comboPower * mastery * classBudget
      * earlyHeroBoost * activeDifficulty().heroDamage * ascendedDamageMultiplier(p)
      * itemPower * cursedKingLateDamage(p) * multiplier;
  }

  // ==========================================================================
  // ASCENDED — hadiah karena mengalahkan boss akhir mode ini.
  //
  // Bukan buff sekali lompat: musuh terus tumbuh sesudah endgame wave, jadi buff
  // tetap yang tidak ikut tumbuh pasti kesusul dan run tetap berakhir. Yang ini
  // ikut naik tiap wave supaya "bertahan selama-lamanya" benar-benar mungkin,
  // tapi tetap lebih lambat dari kurva musuh — jadi masih ada tekanan.
  const ASCENDED_BASE_DAMAGE = 1.80;
  const ASCENDED_DAMAGE_PER_WAVE = .020;
  function ascendedWaves(p = game?.player) {
    if (!p?.ascended) return 0;
    return Math.max(0, (game?.wave || 1) - (p.ascendedWave || 0));
  }
  function ascendedDamageMultiplier(p = game?.player) {
    if (!p?.ascended) return 1;
    return ASCENDED_BASE_DAMAGE * (1 + ascendedWaves(p) * ASCENDED_DAMAGE_PER_WAVE);
  }
  function ascendedCooldownMultiplier(p = game?.player) {
    if (!p?.ascended) return 1;
    return Math.max(.55, .75 - ascendedWaves(p) * .002);
  }

  function grantAscension() {
    const p = game?.player;
    if (!p || p.ascended) return;
    p.ascended = true;
    p.ascendedWave = game.wave;
    p.maxHp = Math.round(p.maxHp * 1.60);
    p.hp = p.maxHp;
    p.barrierMax = Math.max(p.barrierMax || 0, p.maxHp * .25);
    p.barrier = p.barrierMax;
    p.regen = (p.regen || 0) + p.maxHp * .004;
    // Semua skill naik satu tingkat.
    for (const skill of Object.values(p.skills || {})) {
      if (skill && typeof skill.level === 'number') skill.level += 1;
    }
    showToast(`⁂ ASCENDED — ${activeDifficulty().label} DITAKLUKKAN`);
    flash = Math.max(flash, .85);
    shake = Math.max(shake, 22);
    tone(140, 1.1, 'sawtooth', .075, 520);
    tone(280, .9, 'triangle', .05, 340);
  }

  function shoot() {
    const p = game.player;
    if (p.character === 'shadow') return shootShadow();
    if (p.character === 'sorcerer') return shootSorcerer();
    if (p.character === 'necromancer') return shootNecromancer();
    if (p.character === 'fighter') return shootFighter();
    if (p.character === 'guardian') return shootGuardian();
    if (p.character === 'cursedking') return shootCursedKing();
    if (p.character === 'engineer') return shootEngineer();
    if (p.shootTimer > 0 || p.dashDuration > 0) return;
    const overdriveLevel = p.skills.overdrive.level;
    const shipComboRate = p.character === 'ship' ? Math.max(0.72, 1 - p.combo * 0.00125) : 1;
    const activeRate = p.character === 'ship' && p.overdriveTime > 0
      ? Math.max(0.64, 0.84 - overdriveLevel * 0.026)
      : p.character === 'tank' && p.fortressTime > 0
        ? Math.max(0.72, 0.90 - overdriveLevel * 0.020)
        : 1;
    p.shootTimer = Math.max(0.018, p.fireRate * activeRate * shipComboRate);

    const aim = getAttackAim(900);
    const base = angleTo(p.x, p.y, aim.x, aim.y);
    const novaDashShot=p.character==='ship'&&p.nextNovaDashShot;
    const activeBonus = p.character === 'ship' && p.overdriveTime > 0 && overdriveLevel >= 4 ? 1 : 0;
    const comboBonus = p.character === 'ship' ? Math.min(2, Math.floor(p.combo / 90)) : 0;
    const count = Math.min(p.character === 'ship' ? 8 : 5, p.projectiles + activeBonus + comboBonus);
    const spacing = count === 1 ? 0 : Math.max(0.032, p.spread - count * 0.0022);
    for (let i = 0; i < count; i++) {
      const offset = (i - (count - 1) / 2) * spacing;
      const a = base + offset;
      const tankShot = p.character === 'tank';
      const shipNovaRound = !tankShot && p.combo >= 110;
      game.bullets.push({
        x: p.x + Math.cos(a) * (tankShot ? 25 : 18),
        y: p.y + Math.sin(a) * (tankShot ? 25 : 18),
        vx: Math.cos(a) * p.bulletSpeed,
        vy: Math.sin(a) * p.bulletSpeed,
        speed: p.bulletSpeed,
        r: tankShot ? 8 + Math.min(3, p.explosiveShots * 0.25) : 4 + Math.min(3, p.ascension * 0.055),
        life: p.bulletLife,
        damage: playerDamage(
          tankShot?1.0+p.explosiveShots*.03:
          novaDashShot?1.55:1
        ),
        pierce: p.pierce,
        player: true,
        forceCrit:novaDashShot,
        novaDashShot,
        homing: p.homing,
        chain: p.chain,
        frost: p.frost,
        explosive:tankShot
          ?42+p.explosiveShots*7+p.characterMastery+(p.toughness||0)*3
          :novaDashShot
            ?105+p.characterMastery*4+p.skills.nova.level*8
            :shipNovaRound?18+p.characterMastery*.6:0,
        color: tankShot ? '#ffb84d' : p.overdriveTime > 0 ? '#fff0a6' : '#8ffcff'
      });
    }
    if(novaDashShot){
      p.nextNovaDashShot=false;
      floatingText(p.x,p.y-26,'NOVA DASH ROUND','#fff0a6',14);
    }
    burst(p.x + Math.cos(base) * 20, p.y + Math.sin(base) * 20, p.character === 'tank' ? '#ffb84d' : p.overdriveTime > 0 ? '#ffcf66' : '#6ff6ff', p.character === 'tank' ? 9 : 5, 110, 3);
    tone(p.character === 'tank' ? 175 : p.overdriveTime > 0 ? 620 : 470, p.character === 'tank' ? 0.07 : 0.035, p.character === 'tank' ? 'sawtooth' : 'square', 0.02, 90);
  }

  function enemyShoot(enemy, count = 1, spread = 0.18, options = {}) {
    const p = game.player;
    const base = options.angle ?? angleTo(enemy.x, enemy.y, p.x, p.y);
    const speed = options.speed || (enemy.type === 'boss' ? 285 : 250);
    for (let i = 0; i < count; i++) {
      const a = base + (i - (count - 1) / 2) * spread;
      game.bullets.push({
        x: enemy.x + Math.cos(a) * (enemy.r + 3),
        y: enemy.y + Math.sin(a) * (enemy.r + 3),
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        speed,
        r: options.r || (enemy.type === 'boss' ? 7 : 5),
        life: options.life || 3.4,
        damage: options.damage || enemy.damage * (enemy.type === 'boss' ? 0.56 : 0.72),
        pierce: 0,
        player: false,
        bossProjectile: enemy.type === 'boss',
        homing: options.homing || 0,
        explosive: options.explosive || 0,
        slow: options.slow || 0,
        color: options.color || (enemy.type === 'boss' ? enemy.color : '#ffb84d'),
        enemySource: enemy
      });
    }
  }

  function nearestEnemy() {
    let best = null;
    let bestD = Infinity;
    for (const e of game.enemies) {
      if (e.dead) continue;
      const d = (e.x - game.player.x) ** 2 + (e.y - game.player.y) ** 2;
      if (d < bestD) { bestD = d; best = e; }
    }
    return best;
  }

  function addLineEffect(x1, y1, x2, y2, color = '#6ff6ff', width = 3, life = 0.16) {
    game.effects.push({ type: 'line', x1, y1, x2, y2, color, width, life, maxLife: life });
  }

  // Tebasan berbentuk bilah. `curve` memberi lengkungan (0 = simetris lurus,
  // makin besar makin menyerupai sabit). `core` adalah warna isi bilahnya.
  function addBladeEffect(x1, y1, x2, y2, color = '#ff3b52', width = 20, life = .26, curve = 0, core = '#0b0004') {
    game.effects.push({ type: 'blade', x1, y1, x2, y2, color, width, life, maxLife: life, curve, core });
  }

  function addRingEffect(x, y, radius, color = '#6ff6ff', life = 0.45, width = 5) {
    game.effects.push({ type: 'ring', x, y, radius, color, width, life, maxLife: life });
  }

  function areaDamage(x, y, radius, damage, options = {}) {
    let totalDamage = 0;
    for (const enemy of game.enemies) {
      if (enemy.dead) continue;
      const d = distance(x, y, enemy.x, enemy.y);
      if (d <= radius + enemy.r) {
        const falloff = options.noFalloff ? 1 : Math.max(0.45, 1 - d / (radius * 1.6));
        totalDamage += damageEnemy(enemy, damage * falloff, enemy.x, enemy.y, { ...options, noChain: true }) || 0;
        if (options.knockback && enemy.type !== 'boss') {
          const a = angleTo(x, y, enemy.x, enemy.y);
          enemy.x += Math.cos(a) * options.knockback;
          enemy.y += Math.sin(a) * options.knockback;
        }
      }
    }
    return totalDamage;
  }


  function purpleAnnihilationBurst(x, y, radius, damage, level = 1, main = true) {
    const p = game.player;
    let defeated = 0;
    for (const enemy of game.enemies) {
      if (enemy.dead || distance(x, y, enemy.x, enemy.y) > radius + enemy.r) continue;
      let hitDamage = damage;
      if (enemy.type === 'boss') {
        const phaseCap = enemy.maxHp * Math.min(.14, .075 + level * .006);
        hitDamage = Math.min(phaseCap, damage * (main ? 1.85 : .55));
      } else if (main) {
        const maxChunk = enemy.maxHp * Math.min(.82, .48 + level * .025);
        hitDamage = Math.max(damage, maxChunk);
      }
      const wasAlive = !enemy.dead;
      damageEnemy(enemy, hitDamage, enemy.x, enemy.y, {
        skill: true, purple: true, purpleMain: main, noCrit: true, noChain: true
      });
      if (wasAlive && enemy.dead) defeated++;
    }
    addRingEffect(x, y, radius, '#d59cff', 1.0, 20);
    addRingEffect(x, y, radius * .68, '#ffffff', .68, 12);
    addRingEffect(x, y, radius * .34, '#f2dcff', .42, 8);
    burst(x, y, '#b567ff', 82, 620, 8);
    shake = Math.max(shake, 21);
    if (main) {
      const life = Math.min(10, 5.5 + level * .32);
      game.fields.push({
        type:'purpleVoid', x, y, r:radius*.66, life, maxLife:life, tick:0,
        damage:playerDamage(.18+level*.040), pull:260+level*22, level, color:'#b567ff'
      });
      p.mana = Math.min(p.maxMana, p.mana + Math.min(14, defeated * .65 + level * .7));
      p.hp = Math.min(p.maxHp, p.hp + p.maxHp * Math.min(.055, .012 + defeated * .001));
      grantSorcererGuard(6 + level * 1.5 + defeated * .35, false);
      floatingText(x, y - 28, defeated > 0 ? `PURPLE DEFEATED ×${defeated}` : 'VOID FIELD', '#f3d7ff', 18);
    }
  }

  function getBlueScaling(level, p=game.player) {
    // Blue dimulai kecil dan berfungsi terutama sebagai crowd control.
    // Pertumbuhan ukuran/damage baru terasa agresif setelah skill level tinggi.
    const early=Math.min(5,Math.max(0,level-1))*.035;
    const late=Math.pow(Math.max(0,level-5),1.22)*.055;
    const compression=(p.spatialCompression||0)*.025;
    const limitless=(p.limitlessCycle||0)*.012;
    return Math.min(3.25,1+early+late+compression+limitless);
  }

  // ==========================================================================
  // GEOMETRI BLUE — SATU SUMBER KEBENARAN
  // --------------------------------------------------------------------------
  // BUG LAMA: logic (tempat musuh benar-benar ditarik) dan render (tempat orb
  // digambar) memakai rumus yang BERBEDA. Pull center selalu lebih jauh dari orb
  // yang terlihat, dan selisihnya melebar tiap level E:
  //     level 1  -> 387px (logic) vs 187px (render) = meleset 200px
  //     level 16 -> 897px          vs 391px         = meleset 506px
  // Itu sebabnya musuh terlihat "ketarik ke luar Blue" dan makin parah seiring
  // permainan berjalan. Sekarang kedua sisi memanggil helper yang sama, jadi apa
  // yang digambar persis sama dengan apa yang menarik.
  // ==========================================================================
  function blueOrbitGeometry(p, level, scaling) {
    const sc = p.spatialCompression || 0;
    return {
      count: 1 + Math.floor(Math.max(0, level - 1) / 6) + (sorcererInDomain() ? 1 : 0),
      orbitDistance: (175 + level * 9) * Math.min(1.75, 1 + level * .014),
      blueRadius: (16 + level * 1.9) * Math.sqrt(scaling),
      suctionRadius: (165 + level * 11 + sc * 7) * Math.min(2.40, 1 + (scaling - 1) * .58),
      // Kecepatan putaran: +30% dulu, lalu +50% lagi di atasnya (1.30 * 1.5).
      // Ditulis sebagai perkalian, bukan 1.95 mentah, supaya jelas ini dua
      // permintaan berturut-turut dan bukan angka yang muncul entah dari mana.
      angularSpeed: (1.62 + level * .06) * 1.30 * 1.5
    };
  }
  function blueAnchorGeometry(p, level, scaling, growth) {
    const sc = p.spatialCompression || 0;
    return {
      coreRadius: (28 + level * 3.5 + sc * 2.2) * Math.sqrt(scaling) * growth,
      suctionRadius: (200 + level * 15 + sc * 9) * Math.min(2.90, 1.04 + (scaling - 1) * .68) * growth
    };
  }
  // Fase 1 (orbit mengelilingi Sorcerer) sekarang 3 detik di awal dan memanjang
  // sampai 10 detik di late game.
  function blueOrbitDuration(level) {
    return Math.min(10, 3 + Math.max(0, level - 1) * .62);
  }

  function tankExplosionRecovery(damage, radius, multiplier=1){
    const p=game.player;
    if(p.character!=='tank')return;
    const toughness=p.toughness||0;
    const heal=Math.min(
      p.maxHp*(.025+toughness*.0025),
      (damage*.018+radius*.012)*(1+toughness*.055)*multiplier
    );
    p.hp=Math.min(p.maxHp,p.hp+heal);
    const barrierGain=heal*(1.6+toughness*.08)+radius*(.025+toughness*.003);
    const cap=p.barrierMax*(1+p.overheal*.15)+p.maxHp*(.18+toughness*.018);
    p.barrier=Math.min(Math.max(cap,p.barrierMax),p.barrier+barrierGain);
    if(heal>.2)floatingText(p.x,p.y-28,`FORTIFY +${Math.ceil(heal)}`,'#ffd37a',13);
  }

  function applyAzureCluster(centerEnemy, sourceX, sourceY, level = 1) {
    if (!centerEnemy || centerEnemy.dead) return;
    const p = game.player;
    const bossCenter = centerEnemy.type === 'boss';
    const scaling=getBlueScaling(level,p);
    const pullRadius=(112+level*11+(p.spatialCompression||0)*7)*scaling;
    const pullPower=(15+level*4+(p.spatialCompression||0)*3)*scaling;
    const damagePulse = playerDamage(0.035 + level * 0.01) * (1 + (p.spatialCompression || 0) * 0.025);

    centerEnemy.azureTimer = Math.max(centerEnemy.azureTimer || 0, 3.1);
    centerEnemy.azureAnchor = true;

    for (const other of game.enemies) {
      if (other.dead || other === centerEnemy) continue;
      const d = distance(centerEnemy.x, centerEnemy.y, other.x, other.y);
      if (d > pullRadius + other.r) continue;

      // Tarik musuh sekitar ke musuh yang terkena Blue, bukan ke arah Sorcerer.
      // Boss hanya sedikit terpengaruh supaya tidak gampang dieksploitasi.
      const bossFactor = other.type === 'boss' ? 0.12 : bossCenter ? 0.55 : 1;
      const falloff = Math.max(0.15, 1 - d / (pullRadius * 1.25));
      const a = angleTo(other.x, other.y, centerEnemy.x, centerEnemy.y);
      other.x += Math.cos(a) * pullPower * falloff * bossFactor;
      other.y += Math.sin(a) * pullPower * falloff * bossFactor;
      other.azureTimer = Math.max(other.azureTimer || 0, 1.45 + level * 0.08);
      other.slowTimer = Math.max(other.slowTimer || 0, 0.22);
      other.slowAmount = Math.max(other.slowAmount || 0, 0.08 + level * 0.006);

      if (p.spatialCompression > 0 && d < pullRadius * 0.72) {
        damageEnemy(other, damagePulse * falloff, other.x, other.y, { skill: true, noCrit: true, noChain: true });
      }
    }

    addRingEffect(centerEnemy.x, centerEnemy.y, pullRadius, '#4f8fff', 0.22, 3);
    if (sourceX !== undefined) addLineEffect(sourceX, sourceY, centerEnemy.x, centerEnemy.y, '#74a8ff', 2, 0.14);
  }

  function chainLightning(origin, damage, jumps, range, visited = new Set()) {
    let current = origin;
    visited.add(origin);
    for (let i = 0; i < jumps; i++) {
      let target = null;
      let best = range;
      for (const enemy of game.enemies) {
        if (enemy.dead || visited.has(enemy)) continue;
        const d = distance(current.x, current.y, enemy.x, enemy.y);
        if (d < best) { best = d; target = enemy; }
      }
      if (!target) break;
      addLineEffect(current.x, current.y, target.x, target.y, '#b8f8ff', 3 + i * 0.2, 0.18);
      damageEnemy(target, damage * Math.pow(0.82, i), target.x, target.y, { noChain: true, skill: true });
      target.slowTimer = Math.max(target.slowTimer || 0, 0.5);
      visited.add(target);
      current = target;
    }
  }

  function shadowRemnantCap(p = game.player) {
    const qLevel = Math.max(1, p.skills?.nova?.level || 1);
    const lateBonus = Math.floor(Math.max(0, p.level - 1) / 20);
    const skillBonus = Math.floor(Math.max(0, qLevel - 1) / 6);
    return Math.min(10, 5 + lateBonus + skillBonus);
  }

  function shadowRemnantLifetime(p=game.player,qLevel=Math.max(1,p.skills?.nova?.level||1)){
    return Math.min(150,20+(qLevel-1)*8+(p.level-1)*1.15+(p.markMastery||0)*1.8);
  }

  function shadowRemnantSlow(p=game.player,qLevel=Math.max(1,p.skills?.nova?.level||1)){
    return Math.min(.25,.10+Math.max(0,qLevel-2)*.012+(p.markMastery||0)*.004);
  }
  function nearestEnemyFrom(x, y, range = Infinity) {
    let best = null;
    let bestD = range;
    for (const enemy of game.enemies) {
      if (enemy.dead) continue;
      const d = distance(x, y, enemy.x, enemy.y);
      if (d < bestD) { bestD = d; best = enemy; }
    }
    return best;
  }

  function applyShadowMarksInArea(x, y, radius, amount = 1) {
    for (const enemy of game.enemies) {
      if (enemy.dead || distance(x, y, enemy.x, enemy.y) > radius + enemy.r) continue;
      applyShadowMark(enemy, amount);
    }
  }

  function fireShadowCloneShuriken(clone, target, multiplier = 1, bonusCount = 0) {
    const p=game.player;
    const qLevel=Math.max(1,p.skills.nova.level||1);
    if(!target||target.dead||qLevel<2)return 0;
    target.slowTimer=Math.max(target.slowTimer||0,1.1);
    target.slowAmount=Math.max(target.slowAmount||0,shadowRemnantSlow(p,qLevel));
    let dealt=0;
    if(qLevel>=3){
      const flat=5+(qLevel-3)*1.4+(p.markMastery||0)*.45;
      dealt=damageEnemy(target,flat*multiplier,target.x,target.y,{skill:true,shadowSkill:true,noCrit:true,noChain:true});
      const heal=clamp(1+(qLevel-3)*.32+(p.markMastery||0)*.10,1,5);
      p.hp=Math.min(p.maxHp,p.hp+heal);
    }
    if(qLevel>=4){
      target.shadowPoisonTimer=Math.max(target.shadowPoisonTimer||0,3.2+Math.min(5,(qLevel-4)*.28));
      target.shadowPoisonDps=Math.max(target.shadowPoisonDps||0,clamp(5+(qLevel-4)*.48+(p.markMastery||0)*.16,5,10));
    }
    addLineEffect(clone.x,clone.y,target.x,target.y,'#8f6aac',2.2,.12);
    clone.flash=.18;clone.angle=angleTo(clone.x,clone.y,target.x,target.y);
    return dealt;
  }
  function shadowCloneSlash(clone, target, multiplier = 1) {
    return fireShadowCloneShuriken(clone,target,multiplier,0);
  }
  function detonateShadowRemnant(clone, eLevel = 1, multiplier = 1, label = '') {
    const p=game.player;
    const qLevel=Math.max(1,p.skills.nova.level||1);
    // Ledakan bayangan dulu nyaris tak terasa: radius mentok 230 dan koefisien
    // damage .28 — lebih kecil dari satu basic attack. Sekarang jadi payoff nyata
    // dari menaruh decoy: area ~1.9x dan damage ~2.6x, tetap dengan skala level.
    const radius=Math.min(430,130+qLevel*13+(p.markMastery||0)*6+eLevel*5);
    const damage=playerDamage((.74+qLevel*.115+(p.markMastery||0)*.028)*multiplier);
    areaDamage(clone.x,clone.y,radius,damage,{skill:true,shadowSkill:true,noFalloff:true,knockback:78+qLevel*5});
    addRingEffect(clone.x,clone.y,radius,'#bb86ff',.52,9);
    addRingEffect(clone.x,clone.y,radius*.58,'#e3caff',.34,5);
    burst(clone.x,clone.y,'#6f4b88',30+qLevel*2,360+qLevel*10,5);
    shake=Math.max(shake,7+qLevel*.4);
    clone.dead=true;clone.flash=.4;
    if(label)floatingText(clone.x,clone.y-24,label,'#e3caff',13);
    return damage;
  }
  function echoShadowBasicFromClones(kind, target = null) {
    // Tactical Decoy tidak lagi menyalin basic attack player. Ia punya support attack sendiri.
    return;
  }
  function triggerShadowCloneDashEcho(angle) {
    // Dash interaction sekarang terjadi hanya saat player benar-benar menebas melewati sebuah bayangan.
    return;
  }
  function triggerShadowCloneSkillEcho(name, aimPoint = null) {
    // Clone tidak lagi menyalin skill besar agar Q tetap tactical, bukan damage multiplier gratis.
    return;
  }
  function updateShadowClones(dt) {
    const p=game.player;
    if(p.character!=='shadow'||!p.shadowClones?.length)return;
    const qLevel=Math.max(1,p.skills.nova.level||1);
    const interval=Math.max(.42,1.55-(qLevel-2)*.055-(p.markMastery||0)*.025);
    const tauntRadius=230+qLevel*14+(p.markMastery||0)*8;
    for(let i=p.shadowClones.length-1;i>=0;i--){
      const clone=p.shadowClones[i];
      clone.life-=dt;clone.attackTimer=Math.max(0,(clone.attackTimer||0)-dt);
      clone.flash=Math.max(0,(clone.flash||0)-dt);clone.pulse=(clone.pulse||0)+dt;
      if(clone.life<=0||clone.dead){
        if(!clone.dead)detonateShadowRemnant(clone,Math.max(1,p.skills.singularity.level||1),1,'DECOY EXPIRED');
        p.shadowClones.splice(i,1);
        if(p.shadowReturnCursor>=p.shadowClones.length)p.shadowReturnCursor=0;
        continue;
      }
      for(const enemy of game.enemies){
        if(enemy.dead||enemy.type==='boss')continue;
        const d=distance(clone.x,clone.y,enemy.x,enemy.y);
        if(d>tauntRadius+enemy.r)continue;
        if(!enemy.tauntClone||d<distance(enemy.x,enemy.y,enemy.tauntClone.x,enemy.tauntClone.y))enemy.tauntClone=clone;
        enemy.tauntTimer=.38;
      }
      if(qLevel<2)continue;
      const target=nearestEnemyFrom(clone.x,clone.y,520+qLevel*18);
      if(target){
        clone.angle=angleTo(clone.x,clone.y,target.x,target.y);
        if(clone.attackTimer<=0){fireShadowCloneShuriken(clone,target,1);clone.attackTimer=interval;}
      }
    }
  }
  function performShadowRecall(originX, originY, targetClone, level) {
    const p=game.player;
    const destinationX=p.x,destinationY=p.y;
    const width=28+level*2.5;
    let total=0;
    for(const enemy of game.enemies){
      if(enemy.dead||pointSegmentDistance(enemy.x,enemy.y,originX,originY,destinationX,destinationY)>width+enemy.r)continue;
      const bossMult=enemy.type==='boss'?.55:1;
      total+=damageEnemy(enemy,playerDamage((.34+level*.055)*bossMult),enemy.x,enemy.y,{skill:true,shadowSkill:true,noChain:true,forceCrit:level>=8});
      enemy.slowTimer=Math.max(enemy.slowTimer||0,.7);enemy.slowAmount=Math.max(enemy.slowAmount||0,.18);
    }
    const shield=Math.min(70,8+level*4+p.maxHp*.02);
    p.barrierMax=Math.max(p.barrierMax,shield*1.4);
    p.barrier=Math.min(p.barrierMax+p.maxHp*.10,p.barrier+shield);
    p.invuln=Math.max(p.invuln,.26+level*.018);
    addLineEffect(originX,originY,destinationX,destinationY,'#08050d',14+level,.28);
    addLineEffect(originX,originY,destinationX,destinationY,'#bb86ff',4+level*.12,.30);
    addRingEffect(destinationX,destinationY,68+level*4,'#bb86ff',.34,5);
    floatingText(destinationX,destinationY-28,`RECALL SHIELD +${Math.ceil(shield)}`,'#d9b8ff',13);
    return total;
  }
  function activateSkill(name) {
    if (state !== 'playing') return;
    const p = game.player;
    const skill = p.skills[name];
    const def = getSkillDef(name, p.character);
    if (!skill?.unlocked) { showToast(`${def.label} BELUM TERBUKA — CAPAI SKILL MILESTONE`); return; }

    // E selalu memprioritaskan bayangan tertua, lalu bergerak ke bayangan berikutnya.
    if(p.character==='shadow'&&name==='singularity'&&p.shadowClones.length){
      if(skill.timer>0)return;
      const clones=p.shadowClones;
      if(p.shadowReturnCursor<0||p.shadowReturnCursor>=clones.length)p.shadowReturnCursor=0;
      const target=clones[p.shadowReturnCursor];
      p.shadowReturnCursor=(p.shadowReturnCursor+1)%clones.length;
      const ox=p.x,oy=p.y;
      p.x=clamp(target.x,60,WORLD.width-60);p.y=clamp(target.y,60,WORLD.height-60);
      const level=Math.max(1,skill.level);
      skill.timer=Math.max(.35,3.2*Math.pow(.94,Math.max(0,level-1))*Math.max(.58,1-p.cooldownReduction)*scalingCooldownMultiplier(p));
      performShadowRecall(ox,oy,target,level);
      shake=Math.max(shake,5+level*.2);tone(240,.12,'triangle',.035,360);return;
    }

    if (p.character === 'sorcerer' && name === 'nova') {
      if (sorcererInDomain()) { p.infinityActive=false; showToast('INFINITY TIDAK DAPAT DIGUNAKAN DI DALAM DOMAIN'); return; }
      if (p.infinityActive) { p.infinityActive=false; showToast('INFINITY DIMATIKAN'); return; }
      if (p.manaBreak>0) { showToast('MANA BREAK — INFINITY TERKUNCI'); return; }
      if (p.mana<8) { showToast('MANA TERLALU RENDAH'); return; }
      p.infinityActive=true; showToast('INFINITY AKTIF'); return;
    }

    if(p.character==='cursedking'&&name==='singularity'){
      const activeGrid=game.fields.find(f=>f.type==='dismantleGrid'&&f.life>0);
      if(activeGrid){collapseDismantleGrid(activeGrid,Math.max(1,skill.level||1));return;}
    }

    if(p.character==='cursedking'&&name==='tempest'){
      if(skill.timer>0)return;
      const level=Math.max(1,skill.level||1);
      const cost=Math.max(12,22-effectiveRank(p.curseEnergyMastery||0)*.32);
      if(p.curseEnergy<cost){showToast(`WORLD CUTTING SLASH MEMBUTUHKAN ${Math.ceil(cost)} CURSE`);return;}
      const aim=getAttackAim(1900);
      p.curseEnergy-=cost;
      p.worldChantTime=0;p.worldChantReadyTime=0;p.worldChantLevel=level;
      p.worldChantAngle=angleTo(p.x,p.y,aim.x,aim.y);
      releaseWorldCuttingSlash(skill);
      return;
    }

    if (skill.timer > 0) return;
    const level = skill.level;
    const cdMult = Math.pow(0.95, Math.max(0, level - 1)) * Math.max(0.62, 1 - p.cooldownReduction) * scalingCooldownMultiplier(p);

    if (p.character === 'sorcerer') {
      const cost = def.manaCost || 0;
      const freeDomainPurple=sorcererInDomain()&&name==='tempest'&&p.domainFreePurple;
      // Purple = skill "heavy": surcharge early-game-nya lebih besar.
      if(!freeDomainPurple&&!spendMana(cost,false,name==='tempest'))return;
      if(freeDomainPurple){p.domainFreePurple=false;showToast('DOMAIN CAST · PURPLE GRATIS');}
    } else if(p.character==='necromancer') {
      const cost=def.soulCost||0;
      if(cost&&!spendSoul(cost))return;
    }
    skill.timer = skill.cooldown * cdMult * (sorcererInDomain()?.38:1) * sorcererSixEyesCooldownPenalty(p);

    if (p.character === 'ship') {
      if (name === 'nova') {
        const radius=260+level*31;
        const hitCount=game.enemies.filter(e=>!e.dead&&distance(p.x,p.y,e.x,e.y)<radius+e.r).length;
        areaDamage(p.x,p.y,radius,playerDamage(2.45+level*.50),{skill:true,knockback:58+level*8,noFalloff:true});
        game.bullets=game.bullets.filter(b=>b.player||distance(p.x,p.y,b.x,b.y)>radius*.72);
        p.hp=Math.min(p.maxHp,p.hp+p.maxHp*(.045+level*.006)*survivalHealingMultiplier(p));
        const shield=24+level*11+p.maxHp*(.05+level*.004);
        p.barrierMax=Math.max(p.barrierMax,shield*1.5);
        p.barrier=Math.min(p.barrierMax+p.maxHp*.12,p.barrier+shield);
        p.combo=Math.max(p.combo,8+level*3);p.comboTimer=5.0;if(hitCount>=6){p.dashTimer=0;floatingText(p.x,p.y-45,'SOLAR RESET','#fff0a6',13);}
        addRingEffect(p.x,p.y,radius,'#fff0a6',.55,8);burst(p.x,p.y,'#ffcf66',42,380,4);shake=Math.max(shake,10);
      } else if (name === 'singularity') {
        let aim=pointerToWorld();if(isTouch){const t=nearestEnemy();if(t)aim={x:t.x,y:t.y};}
        const a=angleTo(p.x,p.y,aim.x,aim.y),d=Math.min(680+level*28,distance(p.x,p.y,aim.x,aim.y));
        game.fields.push({
          type:'singularity',
          x:clamp(p.x+Math.cos(a)*d,80,WORLD.width-80),
          y:clamp(p.y+Math.sin(a)*d,80,WORLD.height-80),
          r:145+level*17,life:3.0+level*.30,maxLife:3.0+level*.30,
          damage:playerDamage(.30+level*.078),tick:0,pull:215+level*31,
          novaHealing:true,sucked:new WeakSet(),level,color:'#a875ff'
        });
      } else if (name === 'overdrive') {
        p.overdriveTime=5.5+level*.58;p.combo=Math.max(p.combo,10+level*3);p.comboTimer=p.overdriveTime+.5;p.dashTimer=Math.max(0,p.dashTimer-1.2);addRingEffect(p.x,p.y,120+level*9,'#ffcf66',.65,6);
      } else if (name === 'tempest') {
        p.tempestTime=4.0+level*.40;p.tempestTimer=0;p.barrierMax=Math.max(p.barrierMax,18+level*5);
      }
    } else if (p.character === 'tank') {
      if (name === 'nova') {
        p.bulwarkTime=3+level*.35;p.barrierMax=Math.max(p.barrierMax,20+p.maxHp*.08+level*6);p.barrier=Math.min(p.barrierMax,p.barrier+18+p.maxHp*.04+level*5);
        areaDamage(p.x,p.y,185+level*18,playerDamage(1+level*.22),{skill:true,knockback:65,noFalloff:true});addRingEffect(p.x,p.y,205+level*18,'#ffd37a',.6,9);
      } else if (name === 'singularity') {
        let aim=pointerToWorld();if(isTouch){const t=nearestEnemy();if(t)aim={x:t.x,y:t.y};}const a=angleTo(p.x,p.y,aim.x,aim.y),d=Math.min(620,distance(p.x,p.y,aim.x,aim.y));
        const x=clamp(p.x+Math.cos(a)*d,100,WORLD.width-100),y=clamp(p.y+Math.sin(a)*d,100,WORLD.height-100);
        game.fields.push({type:'siege',x,y,r:135+level*16,life:2.6+level*.22,maxLife:2.6+level*.22,damage:playerDamage(.28+level*.065),tick:0,color:'#ffb84d'});
        areaDamage(x,y,125+level*14,playerDamage(1.05+level*.24),{skill:true,noFalloff:true,knockback:40});addRingEffect(x,y,155+level*17,'#ffb84d',.55,8);
      } else if (name === 'overdrive') {p.fortressTime=5+level*.5;p.passivePulseTimer=0;addRingEffect(p.x,p.y,135+level*8,'#ffb84d',.65,7);
      } else if (name === 'tempest') {const r=340+level*30;areaDamage(p.x,p.y,r,playerDamage(2.1+level*.48),{skill:true,noFalloff:true,knockback:95});game.bullets=game.bullets.filter(b=>b.player||distance(p.x,p.y,b.x,b.y)>r*.68);p.hp=Math.min(p.maxHp,p.hp+p.maxHp*(.05+level*.008));addRingEffect(p.x,p.y,r,'#fff0a6',.72,10);shake=Math.max(shake,13);}
    } else if (p.character === 'shadow') {
      if(name==='nova'){
        const cap=shadowRemnantCap(p);
        if(p.shadowClones.length>=cap){skill.timer=0;showToast(`DECOY CAP ${p.shadowClones.length}/${cap}`);return;}
        const aim=pointerToWorld();
        const a=angleTo(p.x,p.y,aim.x,aim.y);
        const d=Math.min(250,distance(p.x,p.y,aim.x,aim.y));
        const life=shadowRemnantLifetime(p,level);
        const clone={x:clamp(p.x+Math.cos(a)*d,40,WORLD.width-40),y:clamp(p.y+Math.sin(a)*d,40,WORLD.height-40),
          r:14,created:game.time,id:++p.shadowCloneSerial,serial:p.shadowCloneSerial,attackTimer:.6,flash:.6,angle:a,pulse:0,life,maxLife:life,dead:false};
        p.shadowClones.push(clone);
        if(p.shadowClones.length===1)p.shadowReturnCursor=0;
        gainShadowEnergy(5+level*.8,true);p.nextShurikenCritical=true;
        addRingEffect(clone.x,clone.y,64+level*3,'#17101f',.55,7);burst(clone.x,clone.y,'#6d4a89',20,230,4);
        showToast(`TACTICAL DECOY ${p.shadowClones.length}/${cap} · ${Math.round(life)}s · Q${level}`);
      }else if(name==='singularity'){
        // Tanpa bayangan, cooldown dikembalikan agar pemain tidak dihukum.
        skill.timer=0;
        showToast('TINGGALKAN BAYANGAN DENGAN Q');
      }else if(name==='overdrive'){
        p.shadowShurikenTime=11+level*.35;
        p.shadowShurikenTick=0;
        forceShadowDecoyAggro(p.shadowShurikenTime);
        gainShadowEnergy(24+level*2,true);
        p.hp=Math.min(p.maxHp,p.hp+p.maxHp*(.06+level*.006));
        addRingEffect(p.x,p.y,105+level*7,'#b58cff',.65,7);
        triggerShadowCloneSkillEcho('overdrive');
        showToast(`SHURIKEN TEMPEST ×${Math.min(20,3+Math.floor(level*1.5))} · LEGION ECHO`);
      }else if(name==='tempest'){
        const aim=pointerToWorld();
        const a=angleTo(p.x,p.y,aim.x,aim.y);
        const maxRange=620+level*34;
        const d=Math.min(maxRange,distance(p.x,p.y,aim.x,aim.y));
        const ox=p.x,oy=p.y;
        const tx=clamp(p.x+Math.cos(a)*d,70,WORLD.width-70);
        const ty=clamp(p.y+Math.sin(a)*d,70,WORLD.height-70);
        p.x=tx;p.y=ty;
        p.invuln=Math.max(p.invuln,.65+level*.025);
        const initialHeal=p.maxHp*(.05+level*.008);
        p.hp=Math.min(p.maxHp,p.hp+initialHeal);
        game.fields.push({
          type:'shadowUltTrail',x:ox,y:oy,dx:tx-ox,dy:ty-oy,
          r:110+level*9,life:3.4+level*.10,maxLife:3.4+level*.10,
          tick:0,level,damage:playerDamage(.72+level*.16),
          stun:.45+level*.045,healScale:.006+level*.0009,color:'#271532'
        });
        addLineEffect(ox,oy,tx,ty,'#09070c',26,.42);
        addLineEffect(ox,oy,tx,ty,'#bb86ff',8,.48);
        triggerShadowCloneSkillEcho('tempest',{x:tx,y:ty});
        const finalRadius=150+level*14+(p.markMastery||0)*4;
        areaDamage(tx,ty,finalRadius,playerDamage(1.35+level*.25),{skill:true,shadowSkill:true,noFalloff:true,knockback:105});
        applyShadowMarksInArea(tx,ty,finalRadius,3+Math.floor(level/4));
        addRingEffect(tx,ty,finalRadius,'#d8bdff',.58,10);
        gainShadowEnergy(32+level*3,true);
        forceShadowDecoyAggro(4+level*.18);
        p.dashTimer=0;
        shake=Math.max(shake,16);
      }
      registerShadowSequence('skill');
    } else if (p.character === 'sorcerer') {
      if (name === 'singularity') {
        const orbitDuration=blueOrbitDuration(level);
        const anchorDuration=Math.min(15,5.4+level*.68);
        const aim=getAttackAim(1900);
        const a=angleTo(p.x,p.y,aim.x,aim.y);
        const d=Math.min(1150,Math.max(180,distance(p.x,p.y,aim.x,aim.y)));
        p.blueAnchorX=clamp(p.x+Math.cos(a)*d,90,WORLD.width-90);
        p.blueAnchorY=clamp(p.y+Math.sin(a)*d,90,WORLD.height-90);
        p.blueAnchorLocked=true;
        p.blueOrbitTime=orbitDuration+anchorDuration;p.blueOrbitTick=0;p.blueCaptured=new WeakSet();
        p.bluePhase='orbit';p.bluePhaseTime=orbitDuration;p.blueAnchorDuration=anchorDuration;p.blueAnchorMax=anchorDuration;
        p.limitlessStep=1;p.limitlessTimer=8+level*.1;
        grantSorcererGuard(14+level*4.5,true);
        p.mana=Math.min(p.maxMana,p.mana+8+level*1.2);
        addLineEffect(p.x,p.y,p.blueAnchorX,p.blueAnchorY,'#4f8fff',2.5,.28);
        addRingEffect(p.blueAnchorX,p.blueAnchorY,82+level*5,'#4f8fff',.48,4);
        showToast('BLUE LOCKED · EVENT HORIZON TARGET STABILIZED');
      } else if (name === 'overdrive') {
        const r=270+level*46+Math.pow(level,1.28)*13+(sorcererInDomain()?120:0);
        areaDamage(p.x,p.y,r,playerDamage(1.75+level*.34),{skill:true,noFalloff:true,knockback:95+level*8});
        p.redModeTime=12+level*.35;
        p.redGuardTime=p.redModeTime;
        p.redRecovery=0;
        p.redRecoveryCap=p.maxHp*(.50+level*.055+p.reversalTechnique*.025);
        p.redRecoveryTimer=p.redModeTime;
        p.hp=Math.min(p.maxHp,p.hp+p.maxHp*(.13+level*.008+p.reversalTechnique*.006));
        grantSorcererGuard(25+level*7+p.maxHp*(.10+p.reversalTechnique*.008),true);
        p.mana=Math.min(p.maxMana,p.mana+8+level*1.2);
        p.invuln=Math.max(p.invuln,.42);
        p.debuffSlowTimer=0;p.enemySlow=0;
        if(p.limitlessStep===1&&p.limitlessTimer>0){p.limitlessStep=2;p.limitlessTimer=7;}
        addRingEffect(p.x,p.y,r,'#ff4f6d',.62,10);
      } else if (name === 'tempest') {
        p.purpleChannel=Math.max(.12,.58-level*.026);
        p.purpleAiming=true;
        p.purpleReady=false;
        p.purpleInputLock=pointer.down||(isTouch&&ui.mobileFire.dataset.held==='1');
        const purpleTarget=pointerToWorld();
        p.purpleAim=angleTo(p.x,p.y,purpleTarget.x,purpleTarget.y);

        // Purple harus dilepas dengan klik manual, jadi Auto Attack dimatikan.
        if(p.autoAttack){
          p.autoAttack=false;
          updateAutoAttackUI();
        }
        showToast('PURPLE CHARGING — AIM DENGAN KURSOR');
      }
    } else if(p.character==='fighter') {
      if(name==='nova'){
        const radius=390+level*42+(p.magneticCore||0)*55;
        const pull=210+level*24+(p.magneticCore||0)*36;
        for(const enemy of game.enemies){
          if(enemy.dead)continue;
          const d=distance(p.x,p.y,enemy.x,enemy.y);
          if(d>radius+enemy.r)continue;
          const a=angleTo(enemy.x,enemy.y,p.x,p.y);
          const factor=enemy.type==='boss'?.18:1;
          enemy.x+=Math.cos(a)*Math.min(d-45,pull)*factor;
          enemy.y+=Math.sin(a)*Math.min(d-45,pull)*factor;
          enemy.slowTimer=Math.max(enemy.slowTimer||0,.8);
          enemy.slowAmount=Math.max(enemy.slowAmount||0,.48);
          damageEnemy(enemy,playerDamage(.18+level*.025),enemy.x,enemy.y,{skill:true,noCrit:true,noChain:true});
        }
        for(const orb of game.orbs){orb.x=p.x+rand(-12,12);orb.y=p.y+rand(-12,12);orb.vx=0;orb.vy=0;}
        for(const pickup of game.pickups){pickup.x=p.x+rand(-14,14);pickup.y=p.y+rand(-14,14);}
        p.shieldLayers=p.maxShieldLayers;
        p.shieldLayerTimer=p.shieldLayerRegen;
        p.hp=Math.min(p.maxHp,p.hp+p.maxHp*(.025+level*.004));
        addRingEffect(p.x,p.y,radius,'#ff5577',.68,10);
        burst(p.x,p.y,'#ff5577',38,360,5);
      }else if(name==='singularity'){
        p.counterGuardTime=2.2+level*.14;p.counterCharges=Math.min(6,2+Math.floor(level/2));
        p.counterHitCooldown=0;
        p.blackFlashPrimed=Math.max(p.blackFlashPrimed,.04+level*.006);
        addRingEffect(p.x,p.y,88+level*6,'#fff0f3',.55,8);
        showToast(`COUNTER GUARD · ${p.counterCharges} COUNTERS`);
      }else if(name==='overdrive'){
        p.jackpotTime=Math.min(30,10+level*.48+(p.jackpotFever||0)*.42);
        p.shieldLayers=p.maxShieldLayers;
        p.shieldLayerTimer=0;
        p.hp=Math.min(p.maxHp,p.hp+p.maxHp*(.10+level*.006));
        p.dashTimer=0;
        game.fields.push({type:'jackpot',x:p.x,y:p.y,r:430+level*18,life:p.jackpotTime,maxLife:p.jackpotTime,tick:0,color:'#ff5577'});
        addRingEffect(p.x,p.y,430+level*18,'#ff5577',.85,12);
        showToast(`JACKPOT DOMAIN · ${p.jackpotTime.toFixed(1)}s`);
      }else if(name==='tempest'){
        p.blackFlashRushTime=2.2+level*.10;
        p.blackFlashRushTick=0;
        p.invuln=Math.max(p.invuln,.35);
        p.blackFlashPrimed=Math.max(p.blackFlashPrimed,.12);
        showToast('BLACK FLASH RUSH!');
      }
    } else if(p.character==='guardian') {
      if(name==='nova'){
        const target=game.enemies.filter(e=>!e.dead).sort((a,b)=>(b.type==='boss')-(a.type==='boss')||b.hp-a.hp)[0]||nearestEnemyWithin(1100);
        p.guardianBarrageTarget=target;
        p.barrageHits=Math.min(260,64+level*10+(p.barrageMastery||0)*11);
        p.barrageTick=0;
        p.syncGrace=Math.max(p.syncGrace,6.5);
        p.invuln=Math.max(p.invuln,.42);
        p.hp=Math.min(p.maxHp,p.hp+p.maxHp*(.025+level*.003));
        showToast(`INFINITE ORA ×${p.barrageHits} · DUAL BARRAGE`);
      }else if(name==='singularity'){
        const aim=pointerToWorld();
        const target=nearestEnemyWithin(1200)||nearestEnemyFrom(aim.x,aim.y,700);
        p.guardianLeapTargetX=clamp(target?target.x:aim.x,70,WORLD.width-70);
        p.guardianLeapTargetY=clamp(target?target.y:aim.y,70,WORLD.height-70);
        p.guardianLeapTime=4+level*.18+(p.manifestation||0)*.035;
        p.guardianDetachedTime=p.guardianLeapTime;
        p.guardianTarget=target;
        p.guardianAttackTimer=0;
        const radius=150+level*13+(p.astralForce||0)*4;
        for(const enemy of game.enemies){
          if(enemy.dead||distance(enemy.x,enemy.y,p.guardianLeapTargetX,p.guardianLeapTargetY)>radius*1.8+enemy.r)continue;
          const a=angleTo(enemy.x,enemy.y,p.guardianLeapTargetX,p.guardianLeapTargetY);
          const pull=enemy.type==='boss'?.16:1;
          enemy.x+=Math.cos(a)*Math.min(150,distance(enemy.x,enemy.y,p.guardianLeapTargetX,p.guardianLeapTargetY)-35)*pull;
          enemy.y+=Math.sin(a)*Math.min(150,distance(enemy.x,enemy.y,p.guardianLeapTargetX,p.guardianLeapTargetY)-35)*pull;
          enemy.stunTimer=Math.max(enemy.stunTimer||0,(.5+level*.035)*(enemy.type==='boss'?.22:1));
        }
        areaDamage(p.guardianLeapTargetX,p.guardianLeapTargetY,radius,playerDamage(1.35+level*.20),{skill:true,noFalloff:true,knockback:45});
        p.guardianAegisTime=Math.max(p.guardianAegisTime,3+level*.12);
        p.barrierMax=Math.max(p.barrierMax,p.maxHp*.18+level*5);
        p.barrier=Math.min(p.barrierMax+p.maxHp*.12,p.barrier+p.maxHp*(.08+level*.004));
        p.hp=Math.min(p.maxHp,p.hp+p.maxHp*(.04+level*.004));
        gainGuardianSync(20+level*2);
        addRingEffect(p.guardianLeapTargetX,p.guardianLeapTargetY,radius,'#63e7ff',.55,9);
        addLineEffect(p.guardianX,p.guardianY,p.guardianLeapTargetX,p.guardianLeapTargetY,'#63e7ff',9,.35);
      }else if(name==='overdrive'){
        p.guardianManifestTime=17+level*.55+(p.manifestation||0)*.65;
        p.guardianAegisTime=p.guardianManifestTime;
        p.sync=p.syncCap;
        p.syncGrace=p.guardianManifestTime+1;
        p.guardianAttackTimer=0;
        p.hp=Math.min(p.maxHp,p.hp+p.maxHp*(.12+level*.006));
        p.barrierMax=Math.max(p.barrierMax,p.maxHp*.26+level*8);
        p.barrier=Math.min(p.barrierMax+p.maxHp*.18,p.barrier+p.maxHp*.22+level*5);
        p.dashTimer=0;
        addRingEffect(p.x,p.y,230+level*13,'#63e7ff',.82,12);
        showToast(`PERFECT MANIFEST · FULL SYNC · ${p.guardianManifestTime.toFixed(1)}s`);
      }else if(name==='tempest'){
        const aim=pointerToWorld();
        const target=nearestEnemyWithin(1100);
        const tx=clamp(target?target.x:aim.x,80,WORLD.width-80);
        const ty=clamp(target?target.y:aim.y,80,WORLD.height-80);
        const a=angleTo(p.x,p.y,tx,ty);
        const d=Math.min(480+level*22,distance(p.x,p.y,tx,ty));
        p.x=clamp(p.x+Math.cos(a)*d*.72,60,WORLD.width-60);
        p.y=clamp(p.y+Math.sin(a)*d*.72,60,WORLD.height-60);
        p.guardianX=clamp(tx-Math.cos(a)*68,50,WORLD.width-50);
        p.guardianY=clamp(ty-Math.sin(a)*68,50,WORLD.height-50);
        const radius=175+level*16+(p.astralForce||0)*5;
        areaDamage(tx,ty,radius*.62,playerDamage(1.35+level*.18),{skill:true,noFalloff:true,knockback:55});
        areaDamage(tx,ty,radius,playerDamage(2.65+level*.34),{skill:true,noFalloff:true,knockback:145});
        for(let i=0;i<6+Math.floor(level/2);i++){
          const aa=i/Math.max(1,6+Math.floor(level/2))*TAU;
          const ex=tx+Math.cos(aa)*radius*.58,ey=ty+Math.sin(aa)*radius*.58;
          areaDamage(ex,ey,radius*.34,playerDamage(.42+level*.055),{skill:true,noCrit:true,noChain:true,knockback:22});
          addRingEffect(ex,ey,radius*.34,'#b8f6ff',.28,4);
        }
        addRingEffect(tx,ty,radius,'#ffffff',.62,12);
        gainGuardianSync(32+level*3);
        p.hp=Math.min(p.maxHp,p.hp+p.maxHp*(.08+level*.006));
        p.dashTimer=0;
        p.skills.nova.timer=Math.max(0,p.skills.nova.timer-(3+level*.22));
        p.skills.singularity.timer=Math.max(0,p.skills.singularity.timer-(2+level*.18));
        p.invuln=Math.max(p.invuln,.75);
        shake=Math.max(shake,18);
      }
    } else if(p.character==='cursedking') {
      if(name==='nova'){
        const aim=getAttackAim(920);
        const target=nearestEnemyFrom(aim.x,aim.y,390)||nearestEnemyWithin(900);
        if(!target){skill.timer=0;showToast('CLEAVE TIDAK MENEMUKAN TARGET');return;}
        const consumed=consumeCurseMarks(target,8);
        const ox=p.x,oy=p.y;
        const dashAngle=angleTo(p.x,p.y,target.x,target.y);
        const dashDistance=Math.min(560,distance(p.x,p.y,target.x,target.y)+target.r+45);
        p.x=clamp(p.x+Math.cos(dashAngle)*dashDistance,50,WORLD.width-50);
        p.y=clamp(p.y+Math.sin(dashAngle)*dashDistance,50,WORLD.height-50);
        p.dashAngle=dashAngle;p.invuln=Math.max(p.invuln,.55);
        // CLEAVE dibuat jauh lebih besar dan lebih sakit: radius +43%, damage
        // +48%, koridor tebasan +30% — sepadan dengan cooldown yang kini 2.6s.
        const radius=cursedRadius(265+level*18+consumed*13,p);
        const cleaveDamage=playerDamage(1.85+level*.20+consumed*(.15+level*.003));
        cursedSlashLine(ox,oy,p.x,p.y,72+level*3.2,cleaveDamage*.72,{
          skill:true,marks:2,bossMult:1.05,ignoreBarrier:consumed>=2,stun:.35,maxTargets:Infinity,energyPerHit:.45,forceCrit:consumed>=4
        });
        areaDamage(p.x,p.y,radius,cleaveDamage,{skill:true,noFalloff:true,ignoreBarrier:consumed>=3,knockback:145+level*5});
        for(let n=-3;n<=3;n++){
          const aa=dashAngle+n*.13;
          addLineEffect(p.x-Math.cos(aa)*radius*.95,p.y-Math.sin(aa)*radius*.95,p.x+Math.cos(aa)*radius*.95,p.y+Math.sin(aa)*radius*.95,n===0?'#ffffff':'#ff3b52',n===0?14:5,.30);
        }
        addRingEffect(p.x,p.y,radius,'#ff243f',.58,11);
        p.dashTimer=0;
        if((target.dismantleGridTimer||0)>0)skill.timer=Math.max(.35,skill.timer*.52);
        registerCursedSequence('cleave');
        gainCurseEnergy(9+consumed*1.1,true);
        healCursedKing(.065+Math.min(.045,consumed*.006),true,.75);
        floatingText(p.x,p.y-radius*.42,`CALAMITY CLEAVE ×${Math.max(1,consumed)}`,'#fff0f1',16);
        shake=Math.max(shake,14);
      }else if(name==='singularity'){
        // DISMANTLE REWORK: bukan lagi grid yang dilempar ke kursor. Sekarang
        // Cursed King melepas tebasan melingkar di sekelilingnya sendiri, lalu
        // meninggalkan teritori. Di dalam teritori itu dashnya jadi 1 detik dan
        // damagenya +20% — zona agresif, bukan jebakan pasif.
        const mastery=effectiveRank(p.endlessSlashes||0);
        const x=p.x,y=p.y;
        const radius=cursedRadius(240+level*15+mastery*6,p);
        const life=Math.min(12,8+level*.34+mastery*.14);

        // Tebasan melingkar: 10-16 garis memancar menebas semua di sekitar.
        const blades=10+Math.min(6,Math.floor(level*.6));
        // Tebasan Dismantle dipersakit ~50%: dulu zona ini nyaris cuma utility.
        const sliceDamage=playerDamage(1.05+level*.12+mastery*.015);
        for(let i=0;i<blades;i++){
          const aa=(i/blades)*TAU+rand(-.05,.05);
          cursedSlashLine(x,y,x+Math.cos(aa)*radius*1.08,y+Math.sin(aa)*radius*1.08,
            20+level*.8,sliceDamage,{
            skill:true,marks:1,bossMult:1.0,maxTargets:4,energyPerHit:.16,
            ignoreBarrier:true,knockback:26,color:'#ff5266'
          });
        }

        game.fields=game.fields.filter(f=>f.type!=='dismantleGrid');
        game.fields.push({type:'dismantleGrid',id:++p.dismantleGridSerial,x,y,r:radius,
          life,maxLife:life,tick:0,markTick:0,level,mastery:p.endlessSlashes||0,color:'#ff5266'});
        areaDamage(x,y,radius*.82,playerDamage(.93+level*.11),{skill:true,noFalloff:true,knockback:42});
        registerCursedSequence('grid');
        healCursedKing(.045,true,.60);
        addRingEffect(x,y,radius,'#ff5266',.52,8);
        addRingEffect(x,y,radius*.6,'#ffd8dd',.34,5);
        showToast(`DISMANTLE TERRITORY · ${life.toFixed(1)}s · DASH 1s · DAMAGE +20%`);
      }else if(name==='overdrive'){
        const cost=Math.max(10,19-effectiveRank(p.curseEnergyMastery||0)*.24);
        if(p.curseEnergy<cost){skill.timer=0;showToast(`FURNACE MEMBUTUHKAN ${Math.ceil(cost)} CURSE`);return;}
        p.curseEnergy-=cost;
        const aim=getAttackAim(1050),a=angleTo(p.x,p.y,aim.x,aim.y);
        const d=Math.min(820,distance(p.x,p.y,aim.x,aim.y));
        const x=clamp(p.x+Math.cos(a)*d,90,WORLD.width-90),y=clamp(p.y+Math.sin(a)*d,90,WORLD.height-90);
        const mastery=effectiveRank(p.divineFlameMastery||0);
        const radius=cursedRadius(225+level*14+mastery*6,p);
        const arm=Math.max(.28,.72-level*.012-mastery*.008-(p.trueKingTime>0?.12:0));
        game.fields.push({type:'furnaceSeal',id:++p.furnaceSerial,x,y,r:radius,life:arm,maxLife:arm,armTime:arm,level,mastery,color:'#ff6a3d'});
        areaDamage(x,y,radius*.52,playerDamage(.52+level*.055),{skill:true,noFalloff:true,knockback:55});
        healCursedKing(.07,true,.80);
        // DIVINE FLAME kini sebuah MODE, bukan sekali ledak. Selama aktif seluruh
        // basic attack berubah jadi projectile api yang meledak saat kena musuh
        // dan meninggalkan area bakar. Durasi, damage, dan jumlah projectile
        // semuanya naik seiring level skill dan Furnace Control.
        p.divineFlameLevel=level;
        p.divineFlameTime=Math.max(p.divineFlameTime||0,7+level*.85+mastery*.30);
        showToast(`DIVINE FLAME · ${(7+level*.85+mastery*.30).toFixed(1)}s · BASIC ATTACK JADI API`);
        addRingEffect(p.x,p.y,radius*.8,'#ff8a3d',.55,9);
        addRingEffect(x,y,radius,'#ff6a3d',.48,8);
      }
    } else if(p.character==='engineer') {
      const production=Math.pow(.965,p.hyperProduction||0)*(p.genesisTime>0?.18:1);
      skill.timer*=production;
      if(name==='nova'){
        const aim=pointerToWorld();
        const d=Math.min(430,distance(p.x,p.y,aim.x,aim.y));
        const a=angleTo(p.x,p.y,aim.x,aim.y);
        const tx=clamp(p.x+Math.cos(a)*d,45,WORLD.width-45),ty=clamp(p.y+Math.sin(a)*d,45,WORLD.height-45);
        let turret=null;
        if(p.turrets.filter(t=>!t.dead).length>=engineerTurretCap(p)){
          turret=p.turrets.filter(t=>!t.dead).sort((a,b)=>(a.created||a.id)-(b.created||b.id))[0];
          if(turret){turret.x=tx;turret.y=ty;turret.hp=Math.min(turret.maxHp,turret.hp+turret.maxHp*.28);turret.tier=Math.min(8,Math.max(turret.tier,engineerTier('turret',p)));turret.buildFlash=.7;addRingEffect(tx,ty,76,'#62e8ff',.42,6);showToast(`${ENGINEER_TURRET_NAMES[turret.tier-1]} REDEPLOYED · OLDEST TURRET MOVED`);}
        }else turret=createEngineerTurret(tx,ty,false);
        if(turret){gainTechEnergy(4,'TURRET BUILT',true);showToast(`${ENGINEER_TURRET_NAMES[turret.tier-1]} ONLINE · ${p.turrets.filter(t=>!t.dead).length}/${engineerTurretCap(p)}`);}
      }else if(name==='singularity'){
        const wanted=Math.min(4,1+Math.floor(level/4));let made=0;
        for(let n=0;n<wanted;n++)if(createEngineerDrone(p.x+rand(-30,30),p.y+rand(-30,30)))made++;
        if(!made){skill.timer=0;showToast(`DRONE CAP ${engineerDroneCap(p)}/${engineerDroneCap(p)}`);return;}
        gainTechEnergy(2*made,'DRONE ONLINE',true);showToast(`DRONE SWARM +${made} · ${p.drones.filter(d=>!d.dead).length}/${engineerDroneCap(p)}`);
      }else if(name==='overdrive'){
        if(!p.vehicle||p.vehicle.dead){createEngineerVehicle();gainTechEnergy(6,'VEHICLE BUILT',true);}
        else if(p.vehicleActive){p.vehicleActive=false;p.vehicle.x=p.x;p.vehicle.y=p.y;skill.timer=.45;showToast('VEHICLE AUTOPILOT · ENGINEER DISEMBARKED');}
        else if(distance(p.x,p.y,p.vehicle.x,p.vehicle.y)<=220){p.x=p.vehicle.x;p.y=p.vehicle.y;p.vehicleActive=true;skill.timer=.45;showToast(`${ENGINEER_VEHICLE_NAMES[p.vehicle.tier-1]} PILOT MODE`);}
        else{skill.timer=0;showToast('VEHICLE TERLALU JAUH · DEKATI UNTUK MASUK');return;}
      }else if(name==='tempest'){
        const wanted=Math.min(3,1+Math.floor(level/5));let made=0;
        for(let n=0;n<wanted;n++)if(createEngineerSatellite())made++;
        if(!made){
          const aim=pointerToWorld();const radius=190+level*16;
          areaDamage(aim.x,aim.y,radius,playerDamage(1.2+level*.24)*engineerTechPower(p),{skill:true,noFalloff:true,knockback:70});
          addRingEffect(aim.x,aim.y,radius,'#62e8ff',.52,9);showToast('ORBITAL ARRAY PENUH · BOMBARDMENT FIRED');
        }else{gainTechEnergy(5*made,'ORBITAL ONLINE',true);showToast(`ORBITAL COMMAND +${made} · ARRAY ${p.satellites.filter(s=>!s.dead).length}`);}
      }
    } else if(p.character==='necromancer') {
      if(name==='nova'){
        const raised=raiseNearbyCorpses(level,false);
        if(!raised){p.soul=Math.min(p.maxSoul,p.soul+(def.soulCost||0));skill.timer=0;showToast('TIDAK ADA MAYAT DALAM JANGKAUAN');return;}
      }else if(name==='singularity'){
        if(!performShadowExchange(level)){p.soul=Math.min(p.maxSoul,p.soul+(def.soulCost||0));skill.timer=0;showToast('BELUM ADA SHADOW UNTUK EXCHANGE');return;}
      }else if(name==='overdrive'){
        cycleArmyMode(level);
      }else if(name==='tempest'){
        if(!summonOrEvolveCommander(level)){p.soul=Math.min(p.maxSoul,p.soul+(def.soulCost||0));skill.timer=0;showToast('COMMANDER GAGAL DIPANGGIL');return;}
      }
    }
    if(!(p.character==='necromancer'&&name==='nova')&&p.character!=='cursedking')showToast(`${def.label} LV.${level}!`);
    tone(p.character==='tank'?95:p.character==='shadow'?210:p.character==='sorcerer'?120:p.character==='necromancer'?88:p.character==='fighter'?72:p.character==='guardian'?260:p.character==='cursedking'?64:p.character==='engineer'?610:130,.48,'sawtooth',.055,420);
  }

  function launchTankShell(target = nearestEnemy(), multiplier = 1) {
    const p = game.player;
    if (!target) return;
    const a = angleTo(p.x, p.y, target.x, target.y);
    game.bullets.push({
      x: p.x, y: p.y, vx: Math.cos(a) * 470, vy: Math.sin(a) * 470, speed: 470,
      r: 10, life: 3.2, damage: playerDamage((0.9 + p.explosiveShots * 0.055) * multiplier),
      pierce: 0, player: true, homing: 2.2, explosive: 62 + p.explosiveShots * 8,
      rocket: true, color: '#ffb84d'
    });
  }

  function launchRocket() {
    const p = game.player;
    const target = nearestEnemy();
    if (!target) return;
    const a = angleTo(p.x, p.y, target.x, target.y);
    game.bullets.push({
      x: p.x, y: p.y,
      vx: Math.cos(a) * 420, vy: Math.sin(a) * 420, speed: 420,
      r: 7, life: 4, damage: playerDamage(0.85 + p.rockets * 0.12), pierce: 0,
      player: true, homing: 5 + p.rockets, explosive: 70 + p.rockets * 8,
      rocket: true, color: '#ffb84d'
    });
    tone(155, 0.08, 'sawtooth', 0.022, 120);
  }

  function updatePlayerSkills(dt) {
    const p = game.player;
    const wasLastStand = (p.lastStandTime || 0) > 0;
    if(p.character==='sorcerer'&&p.purpleHoldActive){
      p.purpleHoldTime=Math.min(PURPLE_HOLD_SECONDS,p.purpleHoldTime+dt);
      p.shootTimer=Math.max(p.shootTimer,.12);
      if(p.purpleHoldTime>=PURPLE_HOLD_SECONDS&&!p.purpleHoldTriggered)castMaximumPurpleExplosion();
    }
    const domainClock=p.character==='sorcerer'&&sorcererInDomain()?2.8+p.domainLevel*.12:1;
    // COOLDOWN POTION mempercepat ALIRAN waktu cooldown, bukan biaya saat cast.
    // Dengan begitu satu tempat saja sudah mencakup semua skill hero + shrine +
    // dash, termasuk skill yang cooldown-nya diset manual di luar cdMult.
    const itemHaste=(p.itemHasteTime||0)>0?ITEM_HASTE_RATE:1;
    const skillClock=(p.character==='sorcerer'
      ?dt*(1+(p.limitlessCycle||0)*.085+(p.sixEyes||0)*.018)*domainClock
      :dt)*itemHaste;
    for (const skill of Object.values(p.skills)) skill.timer = Math.max(0, skill.timer - skillClock);
    if(itemHaste>1){
      p.dashTimer=Math.max(0,p.dashTimer-dt*(itemHaste-1));
      p.shrineCooldown=Math.max(0,(p.shrineCooldown||0)-dt*(itemHaste-1));
      p.domainCooldown=Math.max(0,(p.domainCooldown||0)-dt*(itemHaste-1));
    }
    p.overdriveTime = Math.max(0, p.overdriveTime - dt);
    p.fortressTime = Math.max(0, p.fortressTime - dt);
    p.bulwarkTime = Math.max(0, p.bulwarkTime - dt);
    p.tempestTime = Math.max(0, p.tempestTime - dt);
    p.voidstepTime = Math.max(0, p.voidstepTime - dt);
    p.ascensionTime = Math.max(0, p.ascensionTime - dt);
    if (p.character === 'shadow' && p.ascensionTime > 0) { for (const skill of Object.values(p.skills)) skill.timer = Math.max(0, skill.timer - dt * (.25 + p.skills.tempest.level * .05)); }
    p.rhythmTime = Math.max(0, p.rhythmTime - dt);
    p.postDashTimer = Math.max(0, p.postDashTimer - dt);
    p.sequenceTimer = Math.max(0, p.sequenceTimer - dt);
    p.afterimageTimer = Math.max(0, p.afterimageTimer - dt);
    p.redModeTime = Math.max(0, p.redModeTime - dt);
    p.blueOrbitTime = Math.max(0, p.blueOrbitTime - dt);
    if(p.bluePhase!=='idle')p.bluePhaseTime=Math.max(0,(p.bluePhaseTime||0)-dt);
    p.redGuardTime=Math.max(0,(p.redGuardTime||0)-dt);
    p.purpleGuardTime=Math.max(0,(p.purpleGuardTime||0)-dt);
    p.domainOverclockTime=Math.max(0,(p.domainOverclockTime||0)-dt);
    p.freeInfinityTime=Math.max(0,(p.freeInfinityTime||0)-dt);
    p.infinityOverloadTime=Math.max(0,(p.infinityOverloadTime||0)-dt);
    p.dashRushTime=Math.max(0,(p.dashRushTime||0)-dt);
    p.shadowShurikenTime=Math.max(0,(p.shadowShurikenTime||0)-dt);
    p.shadowDecoyTime=Math.max(0,(p.shadowDecoyTime||0)-dt);
    p.perfectEclipseTime=Math.max(0,(p.perfectEclipseTime||0)-dt);
    if(p.character==='shadow'&&p.perfectEclipseTime>0){
      p.dashTimer=Math.max(0,p.dashTimer-dt*1.6);
      for(const skill of Object.values(p.skills))skill.timer=Math.max(0,skill.timer-dt*.45);
      p.hp=Math.min(p.maxHp,p.hp+p.maxHp*.002*survivalHealingMultiplier(p)*dt);
    }
    p.manaBreak = Math.max(0, p.manaBreak - dt);
    p.domainCooldown = Math.max(0, p.domainCooldown - dt*(1+(p.limitlessCycle||0)*.055));
    p.domainBurnout = Math.max(0, p.domainBurnout - dt);
    p.limitlessTimer = Math.max(0, p.limitlessTimer - dt);
    if (p.limitlessTimer <= 0) p.limitlessStep = 0;
    if (p.relay) { p.relay.life -= dt; if (p.relay.life <= 0) p.relay = null; }
    p.reviveTimer = Math.max(0, p.reviveTimer - dt);
    p.barrierDelay = Math.max(0, p.barrierDelay - dt);
    p.xpBoostTimer=Math.max(0,(p.xpBoostTimer||0)-dt);
    p.orbMagnetTime=Math.max(0,(p.orbMagnetTime||0)-dt);
    if(p.xpBoostTimer<=0)p.xpBoostMultiplier=1;

    p.counterGuardTime=Math.max(0,(p.counterGuardTime||0)-dt);
    p.counterHitCooldown=Math.max(0,(p.counterHitCooldown||0)-dt);
    p.jackpotTime=Math.max(0,(p.jackpotTime||0)-dt);
    p.blackFlashRushTime=Math.max(0,(p.blackFlashRushTime||0)-dt);
    p.shieldRegenBoostTime=Math.max(0,(p.shieldRegenBoostTime||0)-dt);
    p.lastStandCooldown=Math.max(0,(p.lastStandCooldown||0)-dt);
    p.lastStandTime=Math.max(0,(p.lastStandTime||0)-dt);
    p.guardianLeapTime=Math.max(0,(p.guardianLeapTime||0)-dt);
    p.guardianManifestTime=Math.max(0,(p.guardianManifestTime||0)-dt);
    p.guardianDetachedTime=Math.max(0,(p.guardianDetachedTime||0)-dt);
    p.guardianAegisTime=Math.max(0,(p.guardianAegisTime||0)-dt);
    p.astralCooldown=Math.max(0,(p.astralCooldown||0)-dt);
    p.astralOverdriveTime=Math.max(0,(p.astralOverdriveTime||0)-dt);
    p.timeStopTime=Math.max(0,(p.timeStopTime||0)-dt);
    p.syncGrace=Math.max(0,(p.syncGrace||0)-dt);
    p.shrineCooldown=Math.max(0,(p.shrineCooldown||0)-dt);
    p.shrineTime=Math.max(0,(p.shrineTime||0)-dt);
    p.trueKingTime=Math.max(0,(p.trueKingTime||0)-dt);
    p.curseCombatTimer=Math.max(0,(p.curseCombatTimer||0)-dt);
    const flameWasActive=(p.divineFlameTime||0)>0;
    p.divineFlameTime=Math.max(0,(p.divineFlameTime||0)-dt);
    if(flameWasActive&&p.divineFlameTime<=0)showToast('DIVINE FLAME PADAM');

    if(p.character==='cursedking'){
      const previousChant=p.worldChantTime||0;
      p.cursedSequenceTimer=Math.max(0,(p.cursedSequenceTimer||0)-dt);
      p.worldChantTime=Math.max(0,(p.worldChantTime||0)-dt);
      if(previousChant>0&&p.worldChantTime<=0){
        p.worldChantReadyTime=3.8;
        showToast('WORLD CUTTING SLASH READY · PRESS C');
        tone(165,.16,'triangle',.03,260);
      }else if(p.worldChantReadyTime>0){
        const previousReady=p.worldChantReadyTime;
        p.worldChantReadyTime=Math.max(0,p.worldChantReadyTime-dt);
        if(previousReady>0&&p.worldChantReadyTime<=0){
          p.skills.tempest.timer=Math.max(p.skills.tempest.timer,8);
          p.worldChantLevel=0;
          showToast('WORLD CUTTING SLASH WINDOW RESET');
        }
      }
      if(p.trueKingTime>0){
        p.dashTimer=Math.max(0,p.dashTimer-dt*.24);
      }else if(p.curseCombatTimer<=0&&p.curseEnergy>0){
        p.curseEnergy=Math.max(0,p.curseEnergy-dt*Math.max(.65,1.45-effectiveRank(p.curseEnergyMastery||0)*.025));
      }
      const shrine=game.fields.find(f=>f.type==='malevolentShrine'&&f.life>0);
      if(shrine&&distance(p.x,p.y,shrine.x,shrine.y)<shrine.r){
        p.skills.nova.timer=Math.max(0,p.skills.nova.timer-dt*.22);
        p.skills.singularity.timer=Math.max(0,p.skills.singularity.timer-dt*.16);
      }
    }

    if(p.character==='fighter'){
      p.neverGiveUpStacks=Math.floor(game.time/25)+(p.neverGiveUp||0);
      const jackpotRegen=p.jackpotTime>0?(7.5+(p.jackpotFever||0)*.42):0;
      const clutchRegen=p.lastStandTime>0?9+(p.lastStandLevel||0)*.65:0;
      if(jackpotRegen+clutchRegen>0&&p.fighterCombatTime>0)fighterHeal((jackpotRegen+clutchRegen)*dt,false);
      if(p.jackpotTime>0)p.dashTimer=Math.max(0,p.dashTimer-dt*(1+(p.jackpotFever||0)*.035));
      if(p.lastStandTime>0)p.hp=Math.max(1,p.hp);

      if(p.shieldLayers<p.maxShieldLayers&&p.fighterCombatTime>0){
        const speedMult=(p.jackpotTime>0?3:1)*(p.shieldRegenBoostTime>0?2.2:1)*(1+(p.neverGiveUpStacks||0)*.012);
        p.shieldLayerTimer-=dt*speedMult;
        if(p.shieldLayerTimer<=0){
          p.shieldLayers=Math.min(p.maxShieldLayers,p.shieldLayers+1);
          p.shieldLayerTimer=Math.max(.75,p.shieldLayerRegen);
          floatingText(p.x,p.y-30,`SHIELD ${p.shieldLayers}/${p.maxShieldLayers}`,'#ff9bad',12);
          tone(430,.05,'triangle',.018,90);
        }
      }else if(p.shieldLayers>=p.maxShieldLayers)p.shieldLayerTimer=Math.max(0,p.shieldLayerTimer-dt);

      if(p.blackFlashRushTime>0){
        p.blackFlashRushTick-=dt;
        if(p.blackFlashRushTick<=0){
          const target=nearestEnemyWithin(330);
          if(target){
            const a=angleTo(p.x,p.y,target.x,target.y);
            const d=distance(p.x,p.y,target.x,target.y);
            if(d>82){
              p.x=clamp(p.x+Math.cos(a)*Math.min(48,d-72),WORLD.padding+p.r,WORLD.width-WORLD.padding-p.r);
              p.y=clamp(p.y+Math.sin(a)*Math.min(48,d-72),WORLD.padding+p.r,WORLD.height-WORLD.padding-p.r);
            }
            const finisher=p.blackFlashRushTime<.28;
            fighterStrikeEnemy(target,playerDamage(finisher?1.85:.42),{
              skill:true,forceBlackFlash:finisher,bonusChance:.10,knockback:finisher?110:18,stun:finisher?.32:.04
            });
          }
          p.blackFlashRushTick=.075;
        }
      }

      if(p.lastStandUnlocked&&p.lastStandCooldown<=0&&p.lastStandTime<=0&&p.hp<=p.maxHp*.20)activateLastStand(true);
      if(wasLastStand&&p.lastStandTime<=0){
        const layers=Math.max(1,p.shieldLayers);
        const absorbed=p.lastStandAbsorbed||0;
        const radius=220+layers*28+(p.lastStandLevel||0)*16;
        const damage=playerDamage(1.15+layers*.30+(p.lastStandLevel||0)*.18)+absorbed*.65;
        areaDamage(p.x,p.y,radius,damage,{skill:true,noFalloff:true,knockback:150});
        addRingEffect(p.x,p.y,radius,'#ff335f',.9,16);
        burst(p.x,p.y,'#ff335f',70,560,7);
        p.shieldLayers=0;
        p.shieldLayerTimer=Math.max(.7,p.shieldLayerRegen*.45);
        p.hp=Math.max(p.hp,p.maxHp*(.18+(p.lastStandLevel||0)*.012));
        p.lastStandAbsorbed=0;
        showToast(`LAST STAND EXPLOSION · ${layers} SHIELD`);
        shake=Math.max(shake,22);
        tone(55,.65,'square',.08,620);
      }
    }

    if(p.character==='guardian'){
      if(p.syncGrace<=0&&p.sync>0){
        p.sync=Math.max(0,p.sync-dt*(9-Math.min(6,(p.synchronizationMastery||0)*.12)));
        if(p.sync<p.syncCap*.98)p.perfectSyncShown=false;
      }
      if(p.guardianManifestTime>0)p.syncGrace=Math.max(p.syncGrace,.35);
      if(p.astralOverdriveTime>0)p.syncGrace=Math.max(p.syncGrace,.35);

      if(p.barrageHits>0){
        p.barrageTick-=dt;
        if(p.barrageTick<=0){
          let target=p.guardianBarrageTarget;
          if(!target||target.dead)target=nearestEnemyFrom(p.guardianX,p.guardianY,1000+(p.barrageMastery||0)*22)||nearestEnemyWithin(1000);
          p.guardianBarrageTarget=target;
          if(target){
            const batch=Math.min(6,p.barrageHits);
            for(let hit=0;hit<batch;hit++){
              const fromGuardian=hit%2===0;
              const sx=fromGuardian?p.guardianX:p.x,sy=fromGuardian?p.guardianY:p.y;
              const a=angleTo(sx,sy,target.x,target.y)+rand(-.10,.10);
              guardianStrike(sx,sy,a,playerDamage(.20+(p.barrageMastery||0)*.010),{
                skill:true,range:138+(p.barrageMastery||0)*2.5,arc:.82,maxTargets:3,
                explosive:hit%3===0,forceCrit:guardianSyncRatio(p)>=.999,syncGain:.48,knockback:5
              });
            }
            p.barrageHits-=batch;
            p.hp=Math.min(p.maxHp,p.hp+p.maxHp*.0008*batch);
            if(p.barrageHits<=0){
              const r=190+(p.barrageMastery||0)*5+(p.astralForce||0)*4;
              areaDamage(target.x,target.y,r,playerDamage(2.75+(p.barrageMastery||0)*.085),{skill:true,noFalloff:true,knockback:150});
              addRingEffect(target.x,target.y,r,'#ffffff',.62,12);
              burst(target.x,target.y,'#63e7ff',48,430,6);
              p.hp=Math.min(p.maxHp,p.hp+p.maxHp*(.045+Math.min(.08,(p.barrageMastery||0)*.002)));
              gainGuardianSync(24);
              p.guardianBarrageTarget=null;
              shake=Math.max(shake,15);
            }
          }else p.barrageHits=0;
          p.barrageTick=.045;
        }
      }
      if(p.guardianManifestTime>0){
        p.hp=Math.min(p.maxHp,p.hp+p.maxHp*(.006+(p.manifestation||0)*.00018)*dt);
        p.dashTimer=Math.max(0,p.dashTimer-dt*.35);
      }
      if(p.astralOverdriveTime>0){
        p.astralPulseTimer-=dt;
        if(p.astralPulseTimer<=0){
          const target=nearestEnemyFrom(p.guardianX,p.guardianY,1500)||nearestEnemyWithin(1500);
          if(target){
            const a1=angleTo(p.x,p.y,target.x,target.y),a2=angleTo(p.guardianX,p.guardianY,target.x,target.y);
            guardianStrike(p.x,p.y,a1,playerDamage(.72+(p.astralLevel||0)*.045),{skill:true,range:180,arc:1.15,maxTargets:6,explosive:true,forceCrit:true,syncGain:1.4});
            guardianStrike(p.guardianX,p.guardianY,a2,playerDamage(.88+(p.astralLevel||0)*.05),{skill:true,range:195,arc:1.25,maxTargets:7,explosive:true,forceCrit:true,syncGain:1.6});
          }
          p.astralPulseTimer=.16;
        }
      }
    }

    if (p.barrierMax > 0 && p.barrierDelay <= 0) {
      const activeRegen = p.bulwarkTime > 0 ? 1.6 : p.fortressTime > 0 ? 1.25 : 1;
      p.barrier = Math.min(p.barrierMax * (1 + p.overheal * 0.1), p.barrier + p.barrierRegen * activeRegen * survivalHealingMultiplier(p) * dt);
    }
    if (p.comboTimer > 0) p.comboTimer -= dt;
    else if (p.combo > 0) p.combo = Math.max(0, p.combo - dt * 18);
    p.comboPeak = Math.max(p.comboPeak, p.combo);

    // Shadow Skill 3: rotating shuriken storm.
    if(p.character==='shadow'&&p.shadowShurikenTime>0){
      const level=Math.max(1,p.skills.overdrive.level);
      const count=Math.min(20,3+Math.floor(level*1.5));
      const radius=82+level*5;
      p.shadowShurikenTick-=dt;

      if(p.shadowShurikenTick<=0){
        let totalHeal=0;
        for(let i=0;i<count;i++){
          const ring=i>=10?1:0;
          const rr=radius+ring*(48+level*2);
          const a=game.time*(2.8+level*.04)+i/count*TAU+(ring?Math.PI/count:0);
          const sx=p.x+Math.cos(a)*rr;
          const sy=p.y+Math.sin(a)*rr;
          for(const enemy of game.enemies){
            if(enemy.dead||distance(sx,sy,enemy.x,enemy.y)>enemy.r+18)continue;
            const dealt=damageEnemy(
              enemy,
              playerDamage(.12+level*.025),
              enemy.x,enemy.y,
              {skill:true,shadowSkill:true,noCrit:true,noChain:true}
            );
            applyShadowMark(enemy,1);
            totalHeal+=Math.max(0,dealt)*(.006+level*.0008);
          }
        }
        if(totalHeal>0)p.hp=Math.min(p.maxHp,p.hp+Math.min(p.maxHp*.08,totalHeal));
        p.shadowShurikenTick=Math.max(.075,.22-level*.006);
      }
    }

    // Sorcerer Reborn: mana, guard, Infinity, Blue, dan Six Eyes saling menopang.
    if (p.character === 'sorcerer') {
      const inDomain = sorcererInDomain();
      const burnoutMult = p.domainBurnout > 0 ? .68 : 1;
      const domainMult = inDomain ? 3.2 + p.domainLevel*.14 : 1;
      const highManaGuard=p.mana>p.maxMana*.72?(p.cursedReservoir||0)*.12:0;
      if(inDomain&&p.infinityActive){p.infinityActive=false;p.freeInfinityTime=0;}
      p.mana = Math.min(
        p.maxMana,
        p.mana+(p.manaRegen+p.sixEyes*.72+p.limitlessCycle*.36)*burnoutMult*domainMult*dt
      );
      if(highManaGuard>0)grantSorcererGuard(highManaGuard*dt,false);

      if (p.infinityActive) {
        const level=Math.max(1,p.skills.nova.level||1);
        const radius=infinityRadius(p);
        let pressure=0;
        p.infinityTick=(p.infinityTick||0)-dt;
        for(const e of game.enemies){
          if(e.dead)continue;
          const d=distance(p.x,p.y,e.x,e.y);
          if(d>=radius+e.r)continue;
          pressure++;
          const a=angleTo(p.x,p.y,e.x,e.y);
          if(e.type!=='boss'){
            const minimumDistance=radius+e.r+8;
            if(d<minimumDistance){const correction=minimumDistance-d;e.x+=Math.cos(a)*correction;e.y+=Math.sin(a)*correction;}
            const push=105+level*12+Math.min(48,p.infinityMastery*1.35);
            e.x+=Math.cos(a)*push*dt;e.y+=Math.sin(a)*push*dt;
          }
          e.slowTimer=Math.max(e.slowTimer||0,.45);
          e.slowAmount=Math.max(e.slowAmount||0,Math.min(.62,.22+level*.025+p.infinityMastery*.0025));
          if(e.ranged){e.shootTimer=Math.max(e.shootTimer||0,.32+level*.04);e.abilityTimer=Math.max(e.abilityTimer||0,.25);}
        }
        // INFINITY 2.0 — gratis saat sepi, mahal saat ditekan.
        // Dulu ada drain dasar 8.0/detik yang jalan terus walau tidak ada musuh,
        // dan sebagai gantinya mitigasi cuma parsial (musuh tetap menembus).
        // Sekarang dibalik: berdiri sendirian = 0 mana dan 100% kebal, tapi tiap
        // musuh yang mendekat dan tiap serangan yang dibatalkan memakan mana.
        // Kelemahannya pindah dari "bocor damage" ke "boros mana".
        const overloadMult=p.infinityOverloadTime>0?2:1;
        const efficiency=
          Math.max(.12,Math.pow(.986,p.infinityMastery||0))*
          Math.pow(.972,p.limitlessCycle||0)*
          (p.domainBurnout>0?1.22:1);
        const contactActive=(p.infinityContactTime||0)>0;
        // Tanpa musuh di dalam radius dan tanpa serangan masuk: benar-benar gratis.
        const infinityDrain=(pressure<=0&&!contactActive)
          ? 0
          : (pressure*1.55+(contactActive?2.10:0))*efficiency*overloadMult
            *sorcererWaveManaMultiplier()*infinityPressureCostMultiplier()*dt;
        p.mana-=infinityDrain;
        p.infinityContactTime=Math.max(0,(p.infinityContactTime||0)-dt);
        if(p.infinityTick<=0){
          areaDamage(p.x,p.y,radius,playerDamage(.038+level*.010),{skill:true,noCrit:true});
          grantSorcererGuard(.55+level*.12+(p.limitlessBody||0)*.08,false);
          p.infinityTick=.34;
        }
        if(p.mana<=0){p.mana=0;p.infinityActive=false;p.manaBreak=3;showToast('INFINITY RUNTUH — MANA BREAK 3s');}
      }

      if(p.bluePhase!=='idle'){
        p.blueOrbitTick-=dt;
        const level=Math.max(1,p.skills.singularity.level||1);
        const scaling=getBlueScaling(level,p);

        if(p.bluePhase==='orbit'&&p.bluePhaseTime<=0){
          if(!Number.isFinite(p.blueAnchorX)||!Number.isFinite(p.blueAnchorY)){
            const aim=getAttackAim(1900);
            p.blueAnchorX=clamp(aim.x,90,WORLD.width-90);
            p.blueAnchorY=clamp(aim.y,90,WORLD.height-90);
          }
          p.bluePhase='anchor';
          p.bluePhaseTime=p.blueAnchorDuration;
          p.blueCaptured=new WeakSet();
          p.blueOrbitTick=0;
          addRingEffect(p.blueAnchorX,p.blueAnchorY,180+level*18,'#8cb7ff',.75,10);
          showToast(`BLUE EVENT HORIZON · FIXED ANCHOR · ${p.blueAnchorDuration.toFixed(1)}s`);
          tone(130,.35,'sine',.045,260);
        }

        if(p.bluePhase==='orbit'){
          const geo=blueOrbitGeometry(p,level,scaling);
          const count=geo.count;
          const orbitDistance=geo.orbitDistance;
          const blueRadius=geo.blueRadius;
          const suctionRadius=geo.suctionRadius;
          const pullSpeed=(940+level*92+p.spatialCompression*54)*Math.min(4.1,1.42+Math.sqrt(scaling)*.78);
          const swirlSpeed=(68+level*10)*Math.sqrt(scaling);

          for(let i=0;i<count;i++){
            const a=game.time*geo.angularSpeed+i*TAU/count;
            const bx=p.x+Math.cos(a)*orbitDistance;
            const by=p.y+Math.sin(a)*orbitDistance;
            for(const enemy of game.enemies){
              if(enemy.dead)continue;
              const d=distance(enemy.x,enemy.y,bx,by);
              if(d>suctionRadius+enemy.r)continue;
              const falloff=Math.max(.18,1-d/(suctionRadius*1.16));
              const bossFactor=enemy.type==='boss'?.34:1;
              const pullAngle=angleTo(enemy.x,enemy.y,bx,by);
              const tangent=pullAngle+Math.PI/2;
              enemy.x+=Math.cos(pullAngle)*pullSpeed*falloff*bossFactor*dt;
              enemy.y+=Math.sin(pullAngle)*pullSpeed*falloff*bossFactor*dt;
              enemy.x+=Math.cos(tangent)*swirlSpeed*falloff*bossFactor*dt;
              enemy.y+=Math.sin(tangent)*swirlSpeed*falloff*bossFactor*dt;
              enemy.azureTimer=Math.max(enemy.azureTimer||0,3.5);
              enemy.slowTimer=Math.max(enemy.slowTimer||0,.5);
              enemy.slowAmount=Math.max(enemy.slowAmount||0,Math.min(.94,.56+level*.028));
              enemy.shootTimer=Math.max(enemy.shootTimer||0,.75+level*.055);
              enemy.abilityTimer=Math.max(enemy.abilityTimer||0,.68+level*.042);
              if(!p.blueCaptured.has(enemy)){
                p.blueCaptured.add(enemy);
                p.mana=Math.min(p.maxMana,p.mana+1.2+level*.22+p.sixEyes*.12);
                p.hp=Math.min(p.maxHp,p.hp+p.maxHp*(.0025+level*.00035));
                grantSorcererGuard(2.4+level*.45+p.spatialCompression*.35,false);
              }
              if(d<blueRadius*2.2&&enemy.type!=='boss'){
                enemy.stunTimer=Math.max(enemy.stunTimer||0,.10+level*.012);
                // BUG LAMA: memakai `a` (sudut player->orb), bukan `pullAngle`
                // (sudut musuh->orb). Akibatnya musuh yang sudah sampai inti malah
                // didorong melewati orb ke arah luar. Sekarang benar-benar masuk.
                const corePull=Math.max(0,blueRadius*2.2-d);
                enemy.x+=Math.cos(pullAngle)*corePull*2.8*dt;enemy.y+=Math.sin(pullAngle)*corePull*2.8*dt;
              }
            }
            if(p.blueOrbitTick<=0){
              const blueDamage=.018+Math.pow(level,1.34)*.0105;
              areaDamage(bx,by,blueRadius*1.55,playerDamage(blueDamage*Math.sqrt(scaling))*(1+p.spatialCompression*.018),{skill:true,noCrit:true,noChain:true});
              addRingEffect(bx,by,Math.min(suctionRadius*.54,125+level*5),'#4f8fff',.18,2.5);burst(bx,by,'#4f8fff',5,95,2.2);
            }
          }
          if(p.blueOrbitTick<=0)p.blueOrbitTick=Math.max(.05,.20-level*.006);
        }else if(p.bluePhase==='anchor'){
          const elapsed=1-clamp(p.bluePhaseTime/Math.max(.01,p.blueAnchorMax),0,1);
          const growth=.45+.55*Math.min(1,elapsed/.22);
          const anchorGeo=blueAnchorGeometry(p,level,scaling,growth);
          const coreRadius=anchorGeo.coreRadius;
          const suctionRadius=anchorGeo.suctionRadius;
          const pullSpeed=(1180+level*112+p.spatialCompression*68)*Math.min(4.8,1.62+Math.sqrt(scaling)*.88);
          const swirlSpeed=(82+level*11)*Math.sqrt(scaling);
          const bx=p.blueAnchorX,by=p.blueAnchorY;

          for(const enemy of game.enemies){
            if(enemy.dead)continue;
            const d=distance(enemy.x,enemy.y,bx,by);
            if(d>suctionRadius+enemy.r)continue;
            const falloff=Math.max(.22,1-d/(suctionRadius*1.12));
            const bossFactor=enemy.type==='boss'?.26:1;
            const pullAngle=angleTo(enemy.x,enemy.y,bx,by);
            const tangent=pullAngle+Math.PI/2;
            enemy.x+=Math.cos(pullAngle)*pullSpeed*falloff*bossFactor*dt;
            enemy.y+=Math.sin(pullAngle)*pullSpeed*falloff*bossFactor*dt;
            enemy.x+=Math.cos(tangent)*swirlSpeed*falloff*bossFactor*dt;
            enemy.y+=Math.sin(tangent)*swirlSpeed*falloff*bossFactor*dt;
            enemy.azureTimer=Math.max(enemy.azureTimer||0,4.5);
            enemy.slowTimer=Math.max(enemy.slowTimer||0,.65);
            enemy.slowAmount=Math.max(enemy.slowAmount||0,Math.min(.985,.80+level*.018));
            enemy.shootTimer=Math.max(enemy.shootTimer||0,1.25+level*.075);
            enemy.abilityTimer=Math.max(enemy.abilityTimer||0,1.10+level*.065);
            if(d<coreRadius*1.35&&enemy.type!=='boss')enemy.stunTimer=Math.max(enemy.stunTimer||0,.18+level*.014);
            if(!p.blueCaptured.has(enemy)){
              p.blueCaptured.add(enemy);
              p.mana=Math.min(p.maxMana,p.mana+2+level*.3+p.sixEyes*.15);
              p.hp=Math.min(p.maxHp,p.hp+p.maxHp*(.004+level*.00045));
              grantSorcererGuard(4+level*.62+p.spatialCompression*.48,false);
            }
          }

          if(p.blueOrbitTick<=0){
            const horizonDamage=.025+Math.pow(level,1.38)*.014;
            areaDamage(bx,by,coreRadius*1.5,playerDamage(horizonDamage*Math.sqrt(scaling))*(1+p.spatialCompression*.022),{skill:true,noCrit:true,noChain:true});
            addRingEffect(bx,by,Math.min(suctionRadius*.56,165+level*6),'#4f8fff',.20,3);
            burst(bx,by,'#4f8fff',6,110,2.5);
            p.blueOrbitTick=Math.max(.045,.17-level*.0045);
          }

          if(p.bluePhaseTime<=0){
            const collapseRadius=Math.min(suctionRadius*.48,coreRadius*2.8);
            const collapseDamage=.20+Math.pow(level,1.48)*.055;
            areaDamage(bx,by,collapseRadius,playerDamage(collapseDamage),{skill:true,noFalloff:true,knockback:46+level*2});
            addRingEffect(bx,by,collapseRadius,'#c7dcff',.62,9);
            burst(bx,by,'#79a9ff',32,300,4.5);
            p.hp=Math.min(p.maxHp,p.hp+p.maxHp*(.035+level*.003));
            grantSorcererGuard(16+level*4,true);
            p.bluePhase='idle';p.blueOrbitTime=0;p.bluePhaseTime=0;p.blueAnchorLocked=false;
            showToast('BLUE COLLAPSE · EVENT HORIZON SELESAI');
            shake=Math.max(shake,11);
          }
        }
      }

      if(p.redRecoveryTimer>0){
        p.redRecoveryTimer-=dt;
        const redLevel=Math.max(1,p.skills.overdrive.level||1);

        // Reversal Drive memberi sustain konstan sekaligus Cursed Guard.
        const passiveRegen=p.maxHp*(.014+redLevel*.0026+p.reversalTechnique*.0018)*dt;
        p.hp=Math.min(p.maxHp,p.hp+passiveRegen);
        grantSorcererGuard(p.maxHp*(.0012+redLevel*.00016+p.reversalTechnique*.00014)*dt,false);

        // Healing tambahan dari reservoir hit Red tetap dipulihkan bertahap.
        if(p.redRecovery>0){
          const heal=Math.min(p.redRecovery,(3.2+redLevel*.55+p.reversalTechnique*.85)*dt);
          p.redRecovery-=heal;
          p.hp=Math.min(p.maxHp,p.hp+heal);
        }
      }
      if(p.purpleAiming){
        const purpleTarget=pointerToWorld();
        p.purpleAim=angleTo(p.x,p.y,purpleTarget.x,purpleTarget.y);

        if(p.purpleChannel>0){
          const before=p.purpleChannel;
          p.purpleChannel=Math.max(0,p.purpleChannel-dt);
          if(before>0&&p.purpleChannel<=0){
            p.purpleReady=true;
            showToast('PURPLE READY — KLIK UNTUK MELEPAS');
            tone(760,.12,'sine',.035,220);
          }
        }

        const purpleInput=pointer.down||(isTouch&&ui.mobileFire.dataset.held==='1');
        if(!purpleInput)p.purpleInputLock=false;

        if(p.purpleReady&&purpleInput&&!p.purpleInputLock){
          castPurple(p.skills.tempest.level);
          p.purpleAiming=false;
          p.purpleReady=false;
          p.purpleChannel=0;
          p.purpleInputLock=true;

          if(p.limitlessStep===2&&p.limitlessTimer>0&&p.limitlessCycle>0){
            const cycle=p.limitlessCycle;
            p.mana=Math.min(p.maxMana,p.mana+10+cycle*5+p.maxMana*cycle*.008);
            for(const skill of Object.values(p.skills)){
              skill.timer=Math.max(0,skill.timer-(1.5+cycle*.85));
            }
            p.domainCooldown=Math.max(0,p.domainCooldown-(2+cycle*.65));
            p.limitlessStep=0;
            showToast('LIMITLESS CYCLE — MANA & COOLDOWN RESTORED!');
          }
        }
      }
    }

    p.auraTimer -= dt;
    if (p.aura > 0 && p.auraTimer <= 0) {
      const radius = 72 + p.aura * 10 + (p.character === 'tank' ? 12 : 0);
      areaDamage(p.x, p.y, radius, playerDamage(0.055 + p.aura * 0.018), { skill: true, noCrit: true });
      p.auraTimer = Math.max(0.22, 0.4 - p.aura * 0.012);
    }
    p.shockTimer -= dt;
    if (p.shockRing > 0 && p.shockTimer <= 0) {
      const radius = (112 + p.shockRing * 15) * (p.character === 'tank' ? 1.12 : 1);
      areaDamage(p.x, p.y, radius, playerDamage(0.16 + p.shockRing * 0.045), { skill: true, knockback: 18 + p.shockRing * 3 });
      addRingEffect(p.x, p.y, radius, p.character === 'tank' ? '#ffd37a' : '#8ffcff', 0.34, 5);
      p.shockTimer = Math.max(2.0, 4.0 - p.shockRing * 0.2);
    }
    if (p.rockets > 0) {
      p.rocketTimer -= dt;
      if (p.rocketTimer <= 0) { const volley = 1 + Math.floor((p.rockets - 1) / 4); for (let i = 0; i < volley; i++) launchRocket(); p.rocketTimer = Math.max(1.15, 3.3 - p.rockets * 0.22); }
    }
    if (p.tempestTime > 0) {
      p.tempestTimer -= dt;
      if (p.tempestTimer <= 0) {
        const amount = 1 + Math.floor(p.skills.tempest.level / 2) + Math.floor(p.characterMastery / 8);
        const targets = game.enemies.filter(e => !e.dead).sort(() => Math.random() - 0.5).slice(0, amount);
        for (const target of targets) { addLineEffect(target.x + rand(-130,130),target.y-600,target.x,target.y,'#d9fcff',5,.22);damageEnemy(target,playerDamage(.38+p.skills.tempest.level*.10),target.x,target.y,{skill:true,noChain:true}); }
        if(p.character==='ship'&&targets.length){const shield=2+p.skills.tempest.level*.8;p.barrier=Math.min(p.barrierMax+p.maxHp*.08,p.barrier+shield);p.dashTimer=Math.max(0,p.dashTimer-.12);}
        p.tempestTimer = Math.max(.48,.8-p.skills.tempest.level*.045);
      }
    }
  }

  function updateFields(dt) {
    const p = game.player;
    for (let i = game.fields.length - 1; i >= 0; i--) {
      const field = game.fields[i];
      // CRASH NYATA: isi loop ini bisa membunuh musuh (tebasan Malevolent Shrine),
      // dan kalau yang mati adalah BOSS, killEnemy mengganti game.fields dengan
      // hasil filter — arraynya menyusut di tengah iterasi dan indeks ini jadi
      // undefined, lalu `field.life` melempar TypeError dan game berhenti total.
      // Filter itu memang sengaja membuang field, jadi melewatinya sudah benar.
      if (!field) continue;
      if(guardianTimeStopActive()&&(field.type==='slow'||field.type==='poison'))continue;
      field.life -= dt;
      field.tick = (field.tick || 0) - dt;
      if(field.type==='malevolentShrine'){
        if(field.tick<=0){
          const targets=game.enemies.filter(e=>!e.dead&&distance(field.x,field.y,e.x,e.y)<field.r+e.r);
          targets.sort((a,b)=>(b.type==='boss')-(a.type==='boss')||distance(field.x,field.y,a.x,a.y)-distance(field.x,field.y,b.x,b.y));
          const count=Math.min(24,6+field.level*2+Math.floor(field.mastery*.32));
          let shrineHits=0;
          // KOMBO SHRINE + DIVINE FLAME: kalau Divine Flame menyala saat Shrine
          // aktif, setiap tebasan Shrine jadi berapi — damage naik 45%, menempel
          // burn, dan seluruh area domain ikut terbakar (lihat blok di bawah).
          const flame=divineFlameState(p);
          const slashDamage=playerDamage(.20+field.level*.022+field.mastery*.005)*(flame?1.45:1);
          for(const enemy of targets.slice(0,count)){
            const aa=Math.random()*TAU,len=rand(260,620);
            const x1=enemy.x-Math.cos(aa)*len*.5,y1=enemy.y-Math.sin(aa)*len*.5;
            const result=cursedSlashLine(x1,y1,x1+Math.cos(aa)*len,y1+Math.sin(aa)*len,24+field.level*.75,slashDamage,{
              skill:true,marks:2,bossMult:1.02,noCrit:true,maxTargets:4,energyPerHit:.08,ignoreBarrier:true,
              color:flame?'#ff8a3d':undefined,
              burn:flame?{dps:flame.burnDps*1.25,time:flame.burnTime}:null
            });
            shrineHits+=result.hits;
            enemy.slowTimer=Math.max(enemy.slowTimer||0,.72);enemy.slowAmount=Math.max(enemy.slowAmount||0,.22);
          }
          if(shrineHits>0)healCursedKing(Math.min(.028,.006+shrineHits*.0007),false,.45);
          field.tick=Math.max(.18,.38-field.level*.011-field.mastery*.004);
          addRingEffect(field.x,field.y,field.r*(.35+Math.random()*.48),flame?'#ff8a3d':'#ff243f',.18,3);
        }
        // Domain terbakar: selama Divine Flame aktif, SELURUH area Shrine memberi
        // damage panas berkala ke semua musuh di dalamnya, bukan hanya yang kena
        // tebasan.
        const shrineFlame=divineFlameState(p);
        if(shrineFlame){
          field.burnTick=(field.burnTick||0)-dt;
          if(field.burnTick<=0){
            for(const enemy of game.enemies){
              if(enemy.dead||distance(field.x,field.y,enemy.x,enemy.y)>field.r+enemy.r)continue;
              damageEnemy(enemy,shrineFlame.zoneDamage*1.6,enemy.x,enemy.y,{skill:true,noCrit:true,noChain:true});
              applyBurn(enemy,shrineFlame.burnDps,shrineFlame.burnTime);
            }
            field.burnTick=.55;
            for(let i=0;i<3;i++){
              const ra=Math.random()*TAU,rr=Math.random()*field.r;
              burst(field.x+Math.cos(ra)*rr,field.y+Math.sin(ra)*rr,'#ff8a3d',4,120,2);
            }
          }
        }
      } else if(field.type==='dismantleGrid'){
        if(field.tick<=0){
          for(const enemy of game.enemies){
            if(enemy.dead||distance(field.x,field.y,enemy.x,enemy.y)>field.r+enemy.r)continue;
            damageEnemy(enemy,playerDamage(.13+field.level*.014+effectiveRank(field.mastery||0)*.003),enemy.x,enemy.y,{skill:true,noCrit:true,noChain:true});
            applyCurseMark(enemy,1);
            enemy.dismantleGridTimer=.85;
            enemy.slowTimer=Math.max(enemy.slowTimer||0,.75);enemy.slowAmount=Math.max(enemy.slowAmount||0,.16+field.level*.004);
          }
          field.tick=Math.max(.30,.54-field.level*.012-effectiveRank(field.mastery||0)*.004);
        }
      } else if(field.type==='furnaceSeal'){
        field.armTime=Math.max(0,(field.armTime||0)-dt);
        if(field.armTime<=0&&!field.detonated){
          field.detonated=true;
          let totalMarks=0,hits=0;
          for(const enemy of game.enemies){
            if(enemy.dead||distance(field.x,field.y,enemy.x,enemy.y)>field.r+enemy.r)continue;
            const consumed=consumeCurseMarks(enemy,8);totalMarks+=consumed;hits++;
            const mult=1.05+field.level*.095+consumed*(.105+field.mastery*.0035);
            damageEnemy(enemy,playerDamage(mult)*(enemy.type==='boss'?1.04:1),enemy.x,enemy.y,{skill:true,noChain:true,ignoreBarrier:consumed>=2,forceCrit:consumed>=5});
            enemy.slowTimer=Math.max(enemy.slowTimer||0,1.2);enemy.slowAmount=Math.max(enemy.slowAmount||0,.30);
          }
          const burnLife=3.2+field.level*.10+field.mastery*.06;
          game.fields.push({type:'cursedFlame',x:field.x,y:field.y,r:field.r*.72,life:burnLife,maxLife:burnLife,tick:0,damage:playerDamage(.045+field.level*.004+field.mastery*.0015),level:field.level,mastery:field.mastery,color:'#ff243f'});
          if(totalMarks>=2)registerCursedSequence('furnace');
          gainCurseEnergy(Math.min(18,5+totalMarks*.72),true);
          healCursedKing(.055+Math.min(.065,totalMarks*.004),true,.90);
          addRingEffect(field.x,field.y,field.r,'#ff6a3d',.62,10);burst(field.x,field.y,'#250307',42,390,5);shake=Math.max(shake,12);
          floatingText(field.x,field.y-22,totalMarks?`FURNACE · ${totalMarks} MARK`:'FURNACE MISFIRE','#fff0da',14);
          field.life=0;
        }
      } else if(field.type==='cursedFlame'){
        if(field.tick<=0){
          for(const enemy of game.enemies){
            if(enemy.dead||distance(field.x,field.y,enemy.x,enemy.y)>field.r+enemy.r)continue;
            damageEnemy(enemy,field.damage,enemy.x,enemy.y,{skill:true,noCrit:true,noChain:true});
            enemy.slowTimer=Math.max(enemy.slowTimer||0,.45);enemy.slowAmount=Math.max(enemy.slowAmount||0,.14);
            // Berdiri di dalam api sekarang menempelkan burn, jadi musuh tetap
            // terbakar walau sudah keluar dari zonanya.
            if(field.burnDps)applyBurn(enemy,field.burnDps,field.burnTime||2.2);
          }
          field.tick=Math.max(.32,.58-(field.mastery||0)*.006);
          burst(field.x+rand(-field.r*.45,field.r*.45),field.y+rand(-field.r*.45,field.r*.45),'#ff5d45',5,130,2);
        }
      } else if(field.type==='enemyCursedFlame'){
        if(field.tick<=0&&distance(field.x,field.y,p.x,p.y)<field.r+p.r){
          damagePlayer(field.damage,{type:'enemyCursedFlame',area:true,x:field.x,y:field.y,r:field.r,enemySource:field.enemySource});
          if(field.enemySource)applyBossCurseMark(field.enemySource,1);
          field.tick=.55;
        }
      } else if(field.type==='enemyShrine'){
        const boss=field.enemySource;
        if(!boss||boss.dead){field.life=0;}
        else{field.x=boss.x;field.y=boss.y;}
      } else if(field.type==='jackpot'){
        field.x=p.x;field.y=p.y;
        if(field.tick<=0){
          addRingEffect(p.x,p.y,field.r*(.72+Math.random()*.08),'#ff5577',.22,4);
          field.tick=.42;
        }
      } else if (field.type === 'purpleVoid') {
        for(const enemy of game.enemies){
          if(enemy.dead)continue;
          const d=distance(field.x,field.y,enemy.x,enemy.y);
          if(d>field.r+enemy.r)continue;
          const a=angleTo(enemy.x,enemy.y,field.x,field.y);
          const bossFactor=enemy.type==='boss'?.28:1;
          const falloff=Math.max(.12,1-d/(field.r*1.15));
          enemy.x+=Math.cos(a)*field.pull*falloff*bossFactor*dt;
          enemy.y+=Math.sin(a)*field.pull*falloff*bossFactor*dt;
          enemy.slowTimer=Math.max(enemy.slowTimer||0,.55);
          enemy.slowAmount=Math.max(enemy.slowAmount||0,Math.min(.90,.58+field.level*.025));
          enemy.shootTimer=Math.max(enemy.shootTimer||0,.55);
          enemy.abilityTimer=Math.max(enemy.abilityTimer||0,.48);
        }
        for(const b of game.bullets){
          if(b.player||distance(field.x,field.y,b.x,b.y)>field.r)continue;
          b.vx*=Math.pow(.04,dt);b.vy*=Math.pow(.04,dt);b.life-=dt*(1.2+field.level*.1);
        }
        if(field.tick<=0){
          areaDamage(field.x,field.y,field.r,field.damage,{skill:true,purple:true,noCrit:true,noChain:true});
          addRingEffect(field.x,field.y,field.r*(.72+Math.random()*.2),'#b567ff',.26,5);
          field.tick=Math.max(.20,.38-field.level*.010);
        }
      } else if (field.type === 'purpleTrail') {
        if(field.tick<=0){areaDamage(field.x,field.y,field.r,field.damage,{skill:true,purple:true,noCrit:true});field.tick=.28;}
      } else if(field.type==='shadowUltTrail'){
        if(field.tick<=0){
          let healing=0;
          const x1=field.x,y1=field.y,x2=field.x+field.dx,y2=field.y+field.dy;
          for(const enemy of game.enemies){
            if(enemy.dead)continue;
            const d=pointSegmentDistance(enemy.x,enemy.y,x1,y1,x2,y2);
            if(d>field.r+enemy.r)continue;
            const dealt=damageEnemy(
              enemy,field.damage,enemy.x,enemy.y,
              {skill:true,shadowSkill:true,noChain:true}
            );
            enemy.stunTimer=Math.max(enemy.stunTimer||0,field.stun*(enemy.type==='boss'?.28:1));
            if(enemy.type!=='boss'){
              const pushA=angleTo(x1,y1,enemy.x,enemy.y)+Math.PI/2;
              enemy.x+=Math.cos(pushA)*(18+field.level*2);
              enemy.y+=Math.sin(pushA)*(18+field.level*2);
            }
            healing+=dealt*field.healScale;
          }
          if(healing>0)p.hp=Math.min(p.maxHp,p.hp+Math.min(p.maxHp*.12,healing));
          field.tick=Math.max(.11,.30-field.level*.008);
        }
      } else if (field.type === 'afterimage') {
        for (const enemy of game.enemies) {
          if (enemy.dead || enemy.type === 'boss') continue;
          const d = distance(field.x, field.y, enemy.x, enemy.y);
          if (d < field.r * 2.1 && d > 18) {
            const a = angleTo(enemy.x, enemy.y, field.x, field.y);
            enemy.x += Math.cos(a) * (42 + game.player.afterimage * 8) * dt;
            enemy.y += Math.sin(a) * (42 + game.player.afterimage * 8) * dt;
          }
        }
      } else if (field.type === 'shadowDomain') {
        field.x = p.x; field.y = p.y;
        const level = field.level || 1;
        for (const enemy of game.enemies) {
          if (enemy.dead) continue;
          const d = distance(field.x, field.y, enemy.x, enemy.y);
          if (d > field.r + enemy.r) continue;
          enemy.slowTimer = Math.max(enemy.slowTimer || 0, .45);
          enemy.slowAmount = Math.max(enemy.slowAmount || 0, .10 + level * .012);
          if (field.tick <= 0) {
            applyShadowMark(enemy, 1);
            damageEnemy(enemy, playerDamage(.09 + level * .028), enemy.x, enemy.y, { skill:true, shadowSkill:true, noCrit:true });
            if (level >= 6 && enemy.exposedTimer > 0 && (enemy.eclipseDetonateCd || 0) <= 0) {
              enemy.eclipseDetonateCd = 1.2;
              damageEnemy(enemy, playerDamage(.55 + level * .08), enemy.x, enemy.y, { skill:true, shadowSkill:true });
              addRingEffect(enemy.x,enemy.y,48,'#bb86ff',.3,4);
            }
          }
        }
        if (field.tick <= 0 && level >= 3) {
          const targets = game.enemies.filter(e=>!e.dead&&distance(field.x,field.y,e.x,e.y)<field.r).slice(0,2+Math.floor(level/2));
          for(const t of targets){addLineEffect(field.x+rand(-40,40),field.y+rand(-40,40),t.x,t.y,'#9b63ff',2,.15);damageEnemy(t,playerDamage(.12+level*.035),t.x,t.y,{skill:true,shadowSkill:true,noCrit:true});}
        }
        if (field.tick <= 0) field.tick = .4;
      } else if (field.type === 'domain') {
        game.bullets=game.bullets.filter(b=>{
          if(b.player||distance(field.x,field.y,b.x,b.y)>field.r)return true;
          if(b.bossProjectile){b.vx*=Math.pow(.12,dt);b.vy*=Math.pow(.12,dt);b.damage*=Math.pow(.72,dt);return true;}
          burst(b.x,b.y,'#9ec8ff',3,70,2);return false;
        });
        const insidePlayer = distance(field.x,field.y,p.x,p.y) < field.r;
        if (insidePlayer) {
          p.mana = Math.min(p.maxMana, p.mana + (p.manaRegen*2.8+4+p.domainLevel) * dt);
          grantSorcererGuard((2+p.domainLevel*.45)*dt,false);
          p.infinityActive=false;
          p.freeInfinityTime=0;
        }
        for (const enemy of game.enemies) {
          if (enemy.dead) continue;
          const d = distance(field.x,field.y,enemy.x,enemy.y);
          if (d <= field.r + enemy.r) {
            if (enemy.domainTag !== field.id) {
              enemy.domainTag = field.id;
              // Damage Domain dinaikkan 150% (x2.5) sebagai kompensasi biaya mana
              // dan cooldown yang jauh lebih berat.
              if (enemy.type === 'boss') enemy.hp -= enemy.hp * Math.min(.175,(.04 + p.domainLevel*.005)*2.5);
              else if (enemy.elite) enemy.hp -= enemy.hp * Math.min(.55,(.15 + p.domainLevel*.009)*2.5);
              else enemy.hp *= .375;
              if (enemy.hp <= 0) killEnemy(enemy);
            }
            if (enemy.type === 'boss') {
              enemy.domainAdaptTimer=(enemy.domainAdaptTimer??6)-dt;
              if(enemy.domainAdaptTimer<=0){enemy.domainAdapt=(enemy.domainAdapt||0)+1;enemy.domainAdaptTimer=6;}
              const domainSlow=Math.max(.28,Math.min(.75,.55+p.domainLevel*.035)-(enemy.domainAdapt||0)*.055);
              enemy.slowTimer=Math.max(enemy.slowTimer||0,.25);enemy.slowAmount=Math.max(enemy.slowAmount||0,domainSlow);
            } else if (enemy.elite) {
              enemy.slowTimer=Math.max(enemy.slowTimer||0,.25);enemy.slowAmount=Math.max(enemy.slowAmount||0,.90);
              enemy.abilityTimer=Math.max(enemy.abilityTimer||0,.7);
            } else enemy.domainFrozen=.16;
          } else if (d < field.r + 70) {
            const a=angleTo(field.x,field.y,enemy.x,enemy.y);
            enemy.x+=Math.cos(a)*75*dt;enemy.y+=Math.sin(a)*75*dt;
          }
        }
        if (field.life <= 0) { p.domainBurnout = 3; p.domainFreePurple=false; p.freeInfinityTime=0; }
      } else if (field.type === 'singularity') {
        for (const enemy of game.enemies) {
          if (enemy.dead) continue;
          const d = distance(field.x, field.y, enemy.x, enemy.y);
          if (d < field.r * 1.65) {
            const a = angleTo(enemy.x, enemy.y, field.x, field.y);
            const bossFactor = enemy.type === 'boss' ? 0.22 : 1;
            enemy.x += Math.cos(a) * field.pull * bossFactor * Math.max(0.12, 1 - d / (field.r * 1.8)) * dt;
            enemy.y += Math.sin(a) * field.pull * bossFactor * Math.max(0.12, 1 - d / (field.r * 1.8)) * dt;
            if(field.novaHealing){
              enemy.novaSingularityTimer=.55;
              field.sucked||=new WeakSet();
              if(!field.sucked.has(enemy)){
                field.sucked.add(enemy);
                p.hp=Math.min(p.maxHp,p.hp+p.maxHp*(.0025+(field.level||1)*.00045));
              }
            }
          }
        }
        if (field.tick <= 0) {
          areaDamage(field.x, field.y, field.r, field.damage, { skill: true, noFalloff: false });
          field.tick = 0.24;
          burst(field.x, field.y, '#a875ff', 5, 100, 2);
        }
      } else if (field.type === 'siege') {
        if (field.tick <= 0) {
          areaDamage(field.x, field.y, field.r, field.damage, { skill: true, noFalloff: false, knockback: 18 });
          addRingEffect(field.x, field.y, field.r * rand(0.65, 1), field.color || '#ffb84d', 0.24, 7);
          burst(field.x + rand(-field.r * 0.5, field.r * 0.5), field.y + rand(-field.r * 0.5, field.r * 0.5), '#ffb84d', 16, 260, 4);
          if(p.character==='tank')tankExplosionRecovery(field.damage,field.r,.55);
          field.tick = 0.2;
          shake = Math.max(shake, 4);
        }
      } else if (field.type === 'slow') {
        if (distance(field.x, field.y, p.x, p.y) < field.r) p.enemySlow = Math.max(p.enemySlow, field.slow || 0.45);
        if (field.tick <= 0 && distance(field.x, field.y, p.x, p.y) < field.r) {
          damagePlayer(field.damage || 0,{type:'field',area:true,x:field.x,y:field.y,r:field.r});
          field.tick = 0.65;
        }
      } else if (field.type === 'poison') {
        if (field.tick <= 0 && distance(field.x, field.y, p.x, p.y) < field.r) {
          damagePlayer(field.damage,{type:'field',area:true,x:field.x,y:field.y,r:field.r});
          field.tick = 0.48;
        }
      }
      if (field.life <= 0) game.fields.splice(i, 1);
    }
  }

  function updateEffects(dt) {
    for (let i = game.effects.length - 1; i >= 0; i--) {
      game.effects[i].life -= dt;
      if (game.effects[i].life <= 0) game.effects.splice(i, 1);
    }
  }

  function updateHeroBossPhase(boss) {
    const ratio = boss.hp / boss.maxHp;
    const nextStage = ratio <= .28 ? 3 : ratio <= .62 ? 2 : 1;
    if (nextStage > boss.phaseStage) {
      boss.phaseStage = nextStage;
      boss.speed *= 1.12;
      boss.damage *= 1.14;
      boss.shootTimer = .15;
      boss.abilityTimer = .55;
      boss.barrierMax = boss.maxHp * Math.min(.16, .035 + nextStage * .025 + (boss.waveEncounter - 1) * .008);
      boss.barrier = Math.max(boss.barrier, boss.barrierMax);
      ui.bossPhase.textContent = nextStage === 2
        ? 'FASE 2 — HERO ECHO MEMBUKA SKILL KEDUA'
        : 'FASE 3 — HERO ECHO OVERDRIVE';
      showToast(`${boss.bossName} MEMASUKI FASE ${nextStage}!`);
      addRingEffect(boss.x, boss.y, 165 + nextStage * 40, boss.color, .8, 10);
      burst(boss.x, boss.y, boss.color, 44, 380, 5);
      shake = Math.max(shake, 13);
    }
  }

  function updateHeroBoss(boss, dt, p) {
    updateHeroBossPhase(boss);
    boss.phase += dt;
    boss.shootTimer -= dt;
    boss.abilityTimer -= dt;
    boss.evolutionTimer -= dt;
    boss.dashTimer -= dt;
    boss.teleportTimer -= dt;
    boss.meteorTimer -= dt;

    const a = angleTo(boss.x, boss.y, p.x, p.y);
    const d = distance(boss.x, boss.y, p.x, p.y);
    boss.angle = a;
    const phasePower = 1 + (boss.phaseStage - 1) * .24 + (boss.waveEncounter - 1) * .055;

    if (boss.bossKind === 'ship') {
      const orbitA = a + Math.PI / 2;
      const approach = d > 350 ? .82 : d < 245 ? -.52 : .08;
      boss.x += (Math.cos(a) * approach + Math.cos(orbitA) * .72) * boss.speed * dt;
      boss.y += (Math.sin(a) * approach + Math.sin(orbitA) * .72) * boss.speed * dt;

      if (boss.shootTimer <= 0) {
        const count = 2 + boss.phaseStage + Math.floor((boss.waveEncounter - 1) / 2);
        enemyShoot(boss, count, .13, {
          angle: angleTo(boss.x, boss.y, p.x + p.vx * .14, p.y + p.vy * .14),
          speed: 330 + boss.phaseStage * 28,
          damage: boss.damage * .54,
          explosive: boss.phaseStage >= 2 ? 28 + boss.waveEncounter * 4 : 0,
          color: '#8ffcff'
        });
        boss.shootTimer = Math.max(.34, 1.18 / phasePower);
      }

      if (boss.abilityTimer <= 0) {
        const count = 8 + boss.phaseStage * 3 + boss.waveEncounter;
        enemyShoot(boss, count, TAU / count, {
          angle: boss.phase * .48,
          speed: 225 + boss.phaseStage * 25,
          damage: boss.damage * .36,
          color: '#6ff6ff'
        });
        game.hazards.push({x:boss.x,y:boss.y,r:10,maxR:105+boss.phaseStage*22,life:1.0,damage:boss.damage*.52,triggered:false,color:'#6ff6ff'});
        boss.abilityTimer = Math.max(2.0, 4.5 / phasePower);
      }

      if (boss.dashTimer <= 0) {
        const ta = angleTo(boss.x,boss.y,p.x+p.vx*.22,p.y+p.vy*.22);
        addLineEffect(boss.x,boss.y,boss.x+Math.cos(ta)*300,boss.y+Math.sin(ta)*300,'#6ff6ff',4,.3);
        boss.x = clamp(boss.x + Math.cos(ta) * (190 + boss.phaseStage * 35), 80, WORLD.width - 80);
        boss.y = clamp(boss.y + Math.sin(ta) * (190 + boss.phaseStage * 35), 80, WORLD.height - 80);
        boss.dashTimer = Math.max(2.7, 5.4 / phasePower);
      }
    } else if (boss.bossKind === 'tank') {
      const desired = 235;
      if (d > desired + 35) { boss.x += Math.cos(a) * boss.speed * dt; boss.y += Math.sin(a) * boss.speed * dt; }
      else if (d < desired - 45) { boss.x -= Math.cos(a) * boss.speed * .46 * dt; boss.y -= Math.sin(a) * boss.speed * .46 * dt; }

      if (boss.shootTimer <= 0) {
        enemyShoot(boss, 3 + boss.phaseStage, .18, {
          speed: 245,
          damage: boss.damage * .58,
          explosive: 58 + boss.phaseStage * 15 + boss.waveEncounter * 5,
          color: '#ffb84d'
        });
        boss.shootTimer = Math.max(.55, 1.72 / phasePower);
      }

      if (boss.abilityTimer <= 0) {
        const shield = boss.maxHp * (.045 + boss.phaseStage * .018);
        boss.barrierMax = Math.max(boss.barrierMax, shield * 2.1);
        boss.barrier = Math.min(boss.barrierMax, boss.barrier + shield);
        for (let i = 0; i < 2 + boss.phaseStage; i++) {
          game.hazards.push({
            x: clamp(p.x + p.vx * .18 + rand(-220,220),80,WORLD.width-80),
            y: clamp(p.y + p.vy * .18 + rand(-220,220),80,WORLD.height-80),
            r: 10, maxR: 88 + boss.waveEncounter * 4,
            life: 1.1 + i * .12, damage: boss.damage * .66,
            triggered: false, color: '#ffb84d'
          });
        }
        addRingEffect(boss.x,boss.y,150,'#ffd37a',.55,7);
        boss.abilityTimer = Math.max(2.4, 5.6 / phasePower);
      }

      if (boss.dashTimer <= 0 && d < 430) {
        game.hazards.push({x:p.x+p.vx*.12,y:p.y+p.vy*.12,r:10,maxR:145+boss.phaseStage*20,life:.95,damage:boss.damage*.86,triggered:false,color:'#fff0a6'});
        boss.dashTimer = Math.max(3.2, 6.0 / phasePower);
      }
    } else if (boss.bossKind === 'shadow') {
      const orbitA = a - Math.PI / 2;
      const approach = d > 250 ? .78 : d < 135 ? -.34 : .08;
      boss.x += (Math.cos(a) * approach + Math.cos(orbitA) * .74) * boss.speed * dt;
      boss.y += (Math.sin(a) * approach + Math.sin(orbitA) * .74) * boss.speed * dt;

      if (boss.shootTimer <= 0) {
        enemyShoot(boss, 2 + boss.phaseStage, .16, {
          speed: 360,
          damage: boss.damage * .48,
          homing: 1.5 + boss.phaseStage * .45,
          color: '#c8a8ff'
        });
        boss.shootTimer = Math.max(.34, 1.12 / phasePower);
      }

      if (boss.teleportTimer <= 0) {
        const ox = boss.x, oy = boss.y;
        const behind = angleTo(p.x,p.y,boss.x,boss.y) + Math.PI;
        boss.x = clamp(p.x + Math.cos(behind) * rand(150,245),80,WORLD.width-80);
        boss.y = clamp(p.y + Math.sin(behind) * rand(150,245),80,WORLD.height-80);
        addLineEffect(ox,oy,boss.x,boss.y,'#130b1b',16,.34);
        addLineEffect(ox,oy,boss.x,boss.y,'#bb86ff',5,.36);
        if (pointSegmentDistance(p.x,p.y,ox,oy,boss.x,boss.y) < 78 + p.r) damagePlayer(boss.damage * .92, boss);
        boss.teleportTimer = Math.max(2.5, 5.0 / phasePower);
      }

      if (boss.abilityTimer <= 0) {
        const count = 6 + boss.phaseStage * 2;
        enemyShoot(boss, count, TAU / count, {
          angle: boss.phase * -.7,
          speed: 290,
          damage: boss.damage * .40,
          homing: boss.phaseStage >= 3 ? 1.2 : 0,
          color: '#9f74c9'
        });
        game.fields.push({type:'slow',x:p.x+p.vx*.15,y:p.y+p.vy*.15,r:105+boss.phaseStage*15,life:2.7,maxLife:2.7,damage:boss.damage*.10,slow:.22+boss.phaseStage*.04,tick:0,color:'#7548d6'});
        boss.abilityTimer = Math.max(2.1, 4.4 / phasePower);
      }
    } else if (boss.bossKind === 'sorcerer') {
      const orbitA = a + Math.PI / 2;
      const approach = d > 410 ? .74 : d < 305 ? -.56 : .05;
      boss.x += (Math.cos(a) * approach + Math.cos(orbitA) * .42) * boss.speed * dt;
      boss.y += (Math.sin(a) * approach + Math.sin(orbitA) * .42) * boss.speed * dt;

      if (boss.shootTimer <= 0) {
        boss.basicCycle = (boss.basicCycle + 1) % 3;
        const red = boss.basicCycle === 0;
        enemyShoot(boss, red ? 2 + boss.phaseStage : 1 + Math.floor(boss.phaseStage/2), red ? .18 : .08, {
          speed: red ? 285 : 335,
          damage: boss.damage * (red ? .72 : .48),
          homing: red ? 0 : 1.25 + boss.phaseStage * .35,
          explosive: red ? 75 + boss.waveEncounter * 7 : 0,
          color: red ? '#ff536f' : '#4f8fff'
        });
        boss.shootTimer = Math.max(.48, 1.42 / phasePower);
      }

      if (boss.abilityTimer <= 0) {
        game.fields.push({
          type:'slow',x:p.x+p.vx*.28,y:p.y+p.vy*.28,
          r:125+boss.phaseStage*18,life:4.0,maxLife:4.0,
          damage:boss.damage*.13,slow:.28+boss.phaseStage*.05,tick:0,color:'#4f8fff'
        });
        const count = 7 + boss.phaseStage * 2;
        enemyShoot(boss,count,TAU/count,{angle:boss.phase*.32,speed:205,damage:boss.damage*.30,homing:.55,color:'#79a9ff'});
        boss.abilityTimer = Math.max(2.5, 5.2 / phasePower);
      }

      if (boss.meteorTimer <= 0) {
        game.hazards.push({x:p.x+p.vx*.22,y:p.y+p.vy*.22,r:10,maxR:132+boss.phaseStage*20,life:1.15,damage:boss.damage*.88,triggered:false,color:'#ff536f'});
        boss.meteorTimer = Math.max(2.7, 5.8 / phasePower);
      }

      if (boss.teleportTimer <= 0 && boss.phaseStage >= 2) {
        const purpleA = angleTo(boss.x,boss.y,p.x+p.vx*.32,p.y+p.vy*.32);
        addLineEffect(boss.x,boss.y,p.x+p.vx*.32,p.y+p.vy*.32,'#d59cff',5,.42);
        enemyShoot(boss,1,0,{angle:purpleA,speed:235,damage:boss.damage*1.18,r:13,life:4.2,explosive:155+boss.waveEncounter*10,color:'#b567ff'});
        boss.teleportTimer = Math.max(4.0, 8.0 / phasePower);
      }
    } else if(boss.bossKind==='fighter') {
      const approach=d>135?1:d<78?-.30:.16;
      boss.x+=Math.cos(a)*boss.speed*approach*dt;
      boss.y+=Math.sin(a)*boss.speed*approach*dt;
      if(boss.shootTimer<=0&&d<165){
        const radius=92+boss.phaseStage*18;
        damagePlayer(boss.damage*(.62+boss.phaseStage*.10),boss);
        game.hazards.push({x:p.x,y:p.y,r:10,maxR:radius,life:.72,damage:boss.damage*.48,triggered:false,color:'#ff5577'});
        boss.shootTimer=Math.max(.38,1.05/phasePower);
      }
      if(boss.abilityTimer<=0){
        const pullA=angleTo(p.x,p.y,boss.x,boss.y);
        p.x+=Math.cos(pullA)*Math.min(120,d*.25);
        p.y+=Math.sin(pullA)*Math.min(120,d*.25);
        for(let n=0;n<3+boss.phaseStage;n++){
          game.hazards.push({x:boss.x+rand(-120,120),y:boss.y+rand(-120,120),r:8,maxR:72+boss.phaseStage*12,life:.85+n*.08,damage:boss.damage*.52,triggered:false,color:'#ff335f'});
        }
        boss.barrierMax=Math.max(boss.barrierMax,boss.maxHp*.10);
        boss.barrier=Math.min(boss.barrierMax,boss.barrier+boss.maxHp*.045);
        boss.hp=Math.min(boss.maxHp,boss.hp+boss.maxHp*.018);
        boss.abilityTimer=Math.max(2.2,4.8/phasePower);
      }
      if(boss.dashTimer<=0){
        const ta=angleTo(boss.x,boss.y,p.x+p.vx*.18,p.y+p.vy*.18);
        const ox=boss.x,oy=boss.y;
        boss.x=clamp(boss.x+Math.cos(ta)*(230+boss.phaseStage*35),80,WORLD.width-80);
        boss.y=clamp(boss.y+Math.sin(ta)*(230+boss.phaseStage*35),80,WORLD.height-80);
        addLineEffect(ox,oy,boss.x,boss.y,'#ff5577',10,.30);
        if(pointSegmentDistance(p.x,p.y,ox,oy,boss.x,boss.y)<92+p.r)damagePlayer(boss.damage*.88,boss);
        boss.dashTimer=Math.max(2.4,5.2/phasePower);
      }
    } else if(boss.bossKind==='guardian') {
      const orbitA=a+Math.PI/2;
      const approach=d>205?.86:d<105?-.32:.12;
      boss.x+=(Math.cos(a)*approach+Math.cos(orbitA)*.38)*boss.speed*dt;
      boss.y+=(Math.sin(a)*approach+Math.sin(orbitA)*.38)*boss.speed*dt;
      if(boss.shootTimer<=0){
        const count=5+boss.phaseStage*3;
        for(let n=0;n<count;n++){
          game.hazards.push({
            x:clamp(p.x+p.vx*.10+rand(-95,95),70,WORLD.width-70),
            y:clamp(p.y+p.vy*.10+rand(-95,95),70,WORLD.height-70),
            r:6,maxR:42+boss.phaseStage*5,life:.50+n*.035,
            damage:boss.damage*.28,triggered:false,color:'#63e7ff'
          });
        }
        boss.shootTimer=Math.max(.65,1.55/phasePower);
      }
      if(boss.abilityTimer<=0){
        p.debuffSlowTimer=Math.max(p.debuffSlowTimer,1.2+boss.phaseStage*.25);
        p.debuffSlowAmount=Math.max(p.debuffSlowAmount,.35+boss.phaseStage*.06);
        const radius=155+boss.phaseStage*24;
        game.hazards.push({x:p.x,y:p.y,r:10,maxR:radius,life:.95,damage:boss.damage*.78,triggered:false,color:'#dffcff'});
        boss.abilityTimer=Math.max(2.6,5.4/phasePower);
      }
      if(boss.dashTimer<=0){
        const ox=boss.x,oy=boss.y;
        const ta=angleTo(boss.x,boss.y,p.x+p.vx*.2,p.y+p.vy*.2);
        boss.x=clamp(boss.x+Math.cos(ta)*(260+boss.phaseStage*42),80,WORLD.width-80);
        boss.y=clamp(boss.y+Math.sin(ta)*(260+boss.phaseStage*42),80,WORLD.height-80);
        addLineEffect(ox,oy,boss.x,boss.y,'#63e7ff',8,.32);
        if(pointSegmentDistance(p.x,p.y,ox,oy,boss.x,boss.y)<82+p.r)damagePlayer(boss.damage*.92,boss);
        boss.dashTimer=Math.max(2.1,4.6/phasePower);
      }
    } else if(boss.bossKind==='necromancer') {
      const orbitA=a-Math.PI/2;
      const approach=d>360?.70:d<230?-.48:.05;
      boss.x+=(Math.cos(a)*approach+Math.cos(orbitA)*.48)*boss.speed*dt;
      boss.y+=(Math.sin(a)*approach+Math.sin(orbitA)*.48)*boss.speed*dt;
      if(boss.shootTimer<=0){
        enemyShoot(boss,2+boss.phaseStage,.16,{speed:300,damage:boss.damage*.56,homing:1.5+boss.phaseStage*.4,color:'#7dff9b'});
        boss.shootTimer=Math.max(.42,1.28/phasePower);
      }
      if(boss.abilityTimer<=0){
        const count=8+boss.phaseStage*3;
        enemyShoot(boss,count,TAU/count,{angle:-boss.phase*.42,speed:210,damage:boss.damage*.34,homing:.5,explosive:boss.phaseStage>=3?38:0,color:'#9c7bd1'});
        game.fields.push({type:'slow',x:p.x+p.vx*.24,y:p.y+p.vy*.24,r:118+boss.phaseStage*22,life:4.2,maxLife:4.2,damage:boss.damage*.14,slow:.30+boss.phaseStage*.055,tick:0,color:'#4a8f61'});
        boss.abilityTimer=Math.max(2.2,4.8/phasePower);
      }
      if(boss.teleportTimer<=0){
        const ox=boss.x,oy=boss.y,ta=Math.random()*TAU;
        boss.x=clamp(p.x+Math.cos(ta)*rand(190,310),90,WORLD.width-90);boss.y=clamp(p.y+Math.sin(ta)*rand(190,310),90,WORLD.height-90);
        addLineEffect(ox,oy,boss.x,boss.y,'#7dff9b',6,.34);
        game.hazards.push({x:ox,y:oy,r:10,maxR:105+boss.phaseStage*18,life:1.05,damage:boss.damage*.66,triggered:false,color:'#7dff9b'});
        game.hazards.push({x:boss.x,y:boss.y,r:10,maxR:92+boss.phaseStage*16,life:1.0,damage:boss.damage*.58,triggered:false,color:'#9c7bd1'});
        boss.teleportTimer=Math.max(2.8,5.5/phasePower);
      }
    } else if(boss.bossKind==='engineer') {
      const orbitA=a+Math.PI/2;
      const approach=d>420?.72:d<275?-.52:.04;
      boss.x+=(Math.cos(a)*approach+Math.cos(orbitA)*.38)*boss.speed*dt;
      boss.y+=(Math.sin(a)*approach+Math.sin(orbitA)*.38)*boss.speed*dt;
      if(boss.shootTimer<=0){
        enemyShoot(boss,3+boss.phaseStage,.10,{speed:390+boss.phaseStage*24,damage:boss.damage*.52,explosive:34+boss.phaseStage*9,homing:.55,color:'#62e8ff'});
        boss.shootTimer=Math.max(.32,1.06/phasePower);
      }
      if(boss.abilityTimer<=0){
        const count=5+boss.phaseStage*2;
        for(let n=0;n<count;n++){
          const ta=n/count*TAU+boss.phase*.5;
          game.hazards.push({x:clamp(p.x+Math.cos(ta)*(110+n*14),70,WORLD.width-70),y:clamp(p.y+Math.sin(ta)*(110+n*14),70,WORLD.height-70),r:8,maxR:55+boss.phaseStage*11,life:.85+n*.045,damage:boss.damage*.48,triggered:false,color:'#72ffcc'});
        }
        boss.barrierMax=Math.max(boss.barrierMax,boss.maxHp*.12);
        boss.barrier=Math.min(boss.barrierMax,boss.barrier+boss.maxHp*.055);
        boss.abilityTimer=Math.max(2.0,4.25/phasePower);
      }
      if(boss.meteorTimer<=0){
        const count=3+boss.phaseStage;
        for(let n=0;n<count;n++){
          game.hazards.push({x:clamp(p.x+p.vx*.22+rand(-270,270),70,WORLD.width-70),y:clamp(p.y+p.vy*.22+rand(-270,270),70,WORLD.height-70),r:10,maxR:88+boss.phaseStage*14,life:1.05+n*.08,damage:boss.damage*.70,triggered:false,color:'#6c78ff'});
        }
        boss.meteorTimer=Math.max(2.7,5.0/phasePower);
      }
    }

    // Hero Echo berevolusi di tengah raid; keroco tetap aktif di arena.
    if (boss.evolutionTimer <= 0) {
      const shield = boss.maxHp * Math.min(.12, .028 + boss.phaseStage * .018 + boss.waveEncounter * .003);
      boss.barrierMax = Math.max(boss.barrierMax, shield * 1.8);
      boss.barrier = Math.min(boss.barrierMax, boss.barrier + shield);
      const count = Math.min(16, 6 + boss.phaseStage * 2 + Math.floor(boss.waveEncounter / 3));
      enemyShoot(boss, count, TAU / count, {angle:boss.phase*.31,speed:205+boss.phaseStage*22,damage:boss.damage*.30,color:boss.color});
      addRingEffect(boss.x,boss.y,190+boss.phaseStage*25,boss.color,.6,6);
      boss.evolutionTimer = Math.max(3.8, 8.0 / phasePower);
    }
  }


  function updateLegacyBossPhase(boss) {
    const ratio = boss.hp / boss.maxHp;
    const nextStage = ratio <= .28 ? 3 : ratio <= .62 ? 2 : 1;
    if (nextStage > boss.phaseStage) {
      boss.phaseStage = nextStage;
      boss.speed *= 1.14;
      boss.damage *= 1.16;
      boss.shootTimer = .2;
      boss.abilityTimer = .75;
      if (boss.evolution >= 3) {
        boss.barrierMax = boss.maxHp * Math.min(.14,.035+nextStage*.020);
        boss.barrier = boss.barrierMax;
      }
      ui.bossPhase.textContent = nextStage === 2 ? 'FASE 2 — POLA BARU TERBUKA' : 'FASE 3 — EVOLUSI PUNCAK';
      showToast(`${boss.bossName} MEMASUKI FASE ${nextStage}!`);
      addRingEffect(boss.x,boss.y,165+nextStage*40,boss.color,.8,10);
      burst(boss.x,boss.y,boss.color,44,380,5);
      shake=Math.max(shake,13);
    }
  }

  function updateLegacyBoss(boss,dt,p) {
    updateLegacyBossPhase(boss);
    boss.phase += dt;
    boss.shootTimer -= dt;
    boss.abilityTimer -= dt;
    boss.evolutionTimer -= dt;
    boss.dashTimer -= dt;
    boss.teleportTimer -= dt;
    boss.meteorTimer -= dt;
    const a=angleTo(boss.x,boss.y,p.x,p.y);
    const d=distance(boss.x,boss.y,p.x,p.y);
    boss.angle=a;
    const phasePower=1+(boss.phaseStage-1)*.27+Math.min(.38,(boss.evolution-1)*.021);

    if(boss.bossKind==='titan'){
      const desired=225;
      if(d>desired+35){boss.x+=Math.cos(a)*boss.speed*dt;boss.y+=Math.sin(a)*boss.speed*dt;}
      else if(d<desired-45){boss.x-=Math.cos(a)*boss.speed*.6*dt;boss.y-=Math.sin(a)*boss.speed*.6*dt;}
      if(boss.shootTimer<=0){enemyShoot(boss,3+boss.phaseStage*2+Math.floor(boss.evolution/5),.20,{speed:270+boss.phaseStage*25});boss.shootTimer=1.55/phasePower;}
      if(boss.dashTimer<=0){addLineEffect(boss.x,boss.y,p.x,p.y,boss.color,4,.35);boss.x+=Math.cos(a)*(135+boss.phaseStage*42);boss.y+=Math.sin(a)*(135+boss.phaseStage*42);game.hazards.push({x:boss.x,y:boss.y,r:12,maxR:100+boss.phaseStage*22,life:1.05,damage:boss.damage*.68,triggered:false,color:boss.color});boss.dashTimer=5.7/phasePower;shake=Math.max(shake,7);}
    }else if(boss.bossKind==='storm'){
      const orbitA=a+Math.PI/2;
      boss.x+=(Math.cos(a)*(d>320?1:-.38)+Math.cos(orbitA)*.72)*boss.speed*dt;
      boss.y+=(Math.sin(a)*(d>320?1:-.38)+Math.sin(orbitA)*.72)*boss.speed*dt;
      if(boss.shootTimer<=0){const count=8+boss.phaseStage*3+Math.floor(boss.evolution/4);enemyShoot(boss,count,TAU/count,{angle:boss.phase*(.55+boss.evolution*.015),speed:215+boss.phaseStage*30,color:'#8ffcff'});boss.shootTimer=1.7/phasePower;}
      if(boss.abilityTimer<=0){for(let i=0;i<1+boss.phaseStage+Math.floor(boss.evolution/5);i++)game.hazards.push({x:clamp(p.x+rand(-260,260),80,WORLD.width-80),y:clamp(p.y+rand(-260,260),80,WORLD.height-80),r:10,maxR:68,life:1.3,damage:boss.damage*.62,triggered:false,color:'#6ff6ff'});boss.abilityTimer=4/phasePower;}
    }else if(boss.bossKind==='hive'){
      if(d>300){boss.x+=Math.cos(a)*boss.speed*dt;boss.y+=Math.sin(a)*boss.speed*dt;}
      if(boss.shootTimer<=0){const count=6+boss.phaseStage*2+Math.floor(boss.evolution/5);enemyShoot(boss,count,TAU/count,{angle:-boss.phase*.4,speed:205,explosive:42+boss.phaseStage*8,color:'#6cf5a2'});boss.shootTimer=2/phasePower;}
      if(boss.abilityTimer<=0){for(let i=0;i<2+boss.phaseStage;i++)game.fields.push({type:'poison',x:p.x+rand(-230,230),y:p.y+rand(-230,230),r:82+boss.phaseStage*15,life:4,maxLife:4,damage:boss.damage*.20,tick:0,color:'#6cf5a2'});boss.hp=Math.min(boss.maxHp,boss.hp+boss.maxHp*(.012+boss.phaseStage*.004));boss.abilityTimer=4.5/phasePower;}
    }else if(boss.bossKind==='chrono'){
      const orbitA=a-Math.PI/2;boss.x+=Math.cos(orbitA)*boss.speed*dt;boss.y+=Math.sin(orbitA)*boss.speed*dt;
      if(boss.shootTimer<=0){enemyShoot(boss,3+boss.phaseStage*2+Math.floor(boss.evolution/6),.25,{speed:255,homing:1.6+boss.phaseStage*.65,color:'#c5a8ff'});boss.shootTimer=1.35/phasePower;}
      if(boss.teleportTimer<=0){const ta=Math.random()*TAU;boss.x=clamp(p.x+Math.cos(ta)*rand(230,410),100,WORLD.width-100);boss.y=clamp(p.y+Math.sin(ta)*rand(230,410),100,WORLD.height-100);game.fields.push({type:'slow',x:p.x+p.vx*.28,y:p.y+p.vy*.28,r:130+boss.phaseStage*26,life:3.2,maxLife:3.2,damage:boss.damage*.11,slow:.28+boss.phaseStage*.07,tick:0,color:'#a875ff'});addRingEffect(boss.x,boss.y,90,boss.color,.45,6);boss.teleportTimer=5.1/phasePower;}
    }else if(boss.bossKind==='dragon'){
      if(d>200){boss.x+=Math.cos(a)*boss.speed*dt;boss.y+=Math.sin(a)*boss.speed*dt;}
      if(boss.shootTimer<=0){enemyShoot(boss,5+boss.phaseStage*2+Math.floor(boss.evolution/6),.15,{speed:315,damage:boss.damage*.55,color:'#ffb84d'});boss.shootTimer=1.45/phasePower;}
      if(boss.dashTimer<=0){addLineEffect(boss.x,boss.y,p.x,p.y,'#ffb84d',5,.35);boss.x+=Math.cos(a)*(200+boss.phaseStage*55);boss.y+=Math.sin(a)*(200+boss.phaseStage*55);if(distance(boss.x,boss.y,p.x,p.y)<125)damagePlayer(boss.damage*.82,boss);boss.dashTimer=4.7/phasePower;shake=Math.max(shake,9);}
      if(boss.meteorTimer<=0){for(let i=0;i<2+boss.phaseStage*2+Math.floor(boss.evolution/5);i++)game.hazards.push({x:clamp(p.x+p.vx*.25+rand(-300,300),80,WORLD.width-80),y:clamp(p.y+p.vy*.25+rand(-300,300),80,WORLD.height-80),r:8,maxR:76+boss.phaseStage*9,life:rand(.9,1.5),damage:boss.damage*.72,triggered:false,color:'#ffb84d'});boss.meteorTimer=4.2/phasePower;}
    }

    if(boss.evolutionTimer<=0){
      if(boss.evolution>=2){const extra=Math.min(5,1+Math.floor(boss.evolution/3));for(let i=0;i<extra;i++){const lead=.18+i*.04;game.hazards.push({x:clamp(p.x+p.vx*lead+rand(-150,150),80,WORLD.width-80),y:clamp(p.y+p.vy*lead+rand(-150,150),80,WORLD.height-80),r:8,maxR:58+boss.phaseStage*8,life:1.15+i*.08,damage:boss.damage*.52,triggered:false,color:boss.color});}}
      if(boss.evolution>=4){const count=Math.min(18,7+boss.phaseStage*2+Math.floor(boss.evolution/2));enemyShoot(boss,count,TAU/count,{angle:boss.phase*.31,speed:190+boss.evolution*5,damage:boss.damage*.42,color:boss.color});}
      boss.evolutionTimer=Math.max(2.6,7.4-boss.evolution*.18)/phasePower;
    }
  }


  function applyBossCurseMark(boss,stacks=1) {
    const p=game.player;
    boss.playerCurseMarks=(boss.playerCurseMarks||0)+stacks;
    floatingText(p.x,p.y-34,`CURSE MARK ${Math.min(10,boss.playerCurseMarks)}/10`,'#ff7b88',12);
    if(boss.playerCurseMarks>=10){
      boss.playerCurseMarks-=10;
      damagePlayer(boss.damage*1.45,{type:'curseDetonation',bossProjectile:true,enemySource:boss});
      addRingEffect(p.x,p.y,150,'#ff243f',.48,8);burst(p.x,p.y,'#2a050b',34,360,5);shake=Math.max(shake,15);
    }
  }

  function bossInvisibleSlash(boss,x1,y1,x2,y2,width,damage,marks=1) {
    addLineEffect(x1,y1,x2,y2,'#160207',Math.max(12,width*1.4),.20);
    addLineEffect(x1,y1,x2,y2,'#ff5266',Math.max(3,width*.18),.23);
    if(pointSegmentDistance(game.player.x,game.player.y,x1,y1,x2,y2)<=width+game.player.r){
      damagePlayer(damage,{type:'invisibleSlash',bossProjectile:true,enemySource:boss});
      applyBossCurseMark(boss,marks);
    }
  }

  function updateCursedKingBoss(boss,dt,p){
    boss.phase+=dt;boss.shootTimer-=dt;boss.abilityTimer-=dt;boss.flameTimer-=dt;boss.dashTimer-=dt;boss.shrineTimer-=dt;
    boss.shrineTime=Math.max(0,(boss.shrineTime||0)-dt);boss.shrineTick-=dt;boss.markTick-=dt;
    const ratio=boss.hp/boss.maxHp;
    const next=ratio<=.28?3:ratio<=.64?2:1;
    if(next>boss.phaseStage){
      boss.phaseStage=next;boss.speed*=1.12;boss.damage*=1.14;boss.shootTimer=.1;boss.abilityTimer=.45;
      ui.bossPhase.textContent=next===2?'FASE 2 — TRUE KING AWAKENING':'FASE 3 — MALEVOLENT SHRINE: ENDLESS CALAMITY';
      showToast(`CURSED KING MEMASUKI FASE ${next}`);addRingEffect(boss.x,boss.y,240+next*55,'#ff243f',.9,13);burst(boss.x,boss.y,'#2a050b',54,460,6);
      if(next>=2)boss.shrineTimer=0;
    }
    const a=angleTo(boss.x,boss.y,p.x,p.y),d=distance(boss.x,boss.y,p.x,p.y);boss.angle=a;
    const power=1+(boss.phaseStage-1)*.34+(boss.calamity-1)*.10;
    const desired=boss.shrineTime>0?250:330;
    if(d>desired+70){boss.x+=Math.cos(a)*boss.speed*dt;boss.y+=Math.sin(a)*boss.speed*dt;}
    else if(d<desired-85){boss.x-=Math.cos(a)*boss.speed*.55*dt;boss.y-=Math.sin(a)*boss.speed*.55*dt;}
    else{const oa=a+Math.PI/2;boss.x+=Math.cos(oa)*boss.speed*.42*dt;boss.y+=Math.sin(oa)*boss.speed*.42*dt;}

    if(boss.shootTimer<=0){
      const count=1+(boss.phaseStage>=2?1:0)+(boss.shrineTime>0?1:0);
      for(let i=0;i<count;i++){
        const aa=a+(i-(count-1)/2)*.09;
        bossInvisibleSlash(boss,boss.x,boss.y,boss.x+Math.cos(aa)*780,boss.y+Math.sin(aa)*780,34+boss.phaseStage*7,boss.damage*.52*power,1);
      }
      boss.shootTimer=Math.max(.18,.78/power);
    }
    if(boss.abilityTimer<=0){
      const count=7+boss.phaseStage*5+boss.calamity*2;
      for(let i=0;i<count;i++){
        const aa=a+(i-(count-1)/2)*(.055+boss.phaseStage*.006)+rand(-.025,.025);
        const ox=boss.x+rand(-35,35),oy=boss.y+rand(-35,35);
        bossInvisibleSlash(boss,ox,oy,ox+Math.cos(aa)*(880+boss.phaseStage*90),oy+Math.sin(aa)*(880+boss.phaseStage*90),22+boss.phaseStage*4,boss.damage*.28*power,i%4===0?2:1);
      }
      boss.abilityTimer=Math.max(1.1,3.4/power);
    }
    if(boss.dashTimer<=0){
      const ox=boss.x,oy=boss.y;const dist=430+boss.phaseStage*80;
      boss.x=clamp(boss.x+Math.cos(a)*dist,80,WORLD.width-80);boss.y=clamp(boss.y+Math.sin(a)*dist,80,WORLD.height-80);
      bossInvisibleSlash(boss,ox,oy,boss.x,boss.y,66+boss.phaseStage*8,boss.damage*.86*power,2);
      game.hazards.push({x:boss.x,y:boss.y,r:10,maxR:105+boss.phaseStage*22,life:.9,damage:boss.damage*.55,triggered:false,color:'#ff243f'});
      boss.dashTimer=cursedKingBlinkCooldown(boss.spawnWave||game.wave);
    }
    if(boss.flameTimer<=0){
      const x=clamp(p.x+p.vx*.25+rand(-95,95),90,WORLD.width-90),y=clamp(p.y+p.vy*.25+rand(-95,95),90,WORLD.height-90);
      const r=155+boss.phaseStage*38+boss.calamity*12;
      game.hazards.push({x,y,r:10,maxR:r,life:1.15,damage:boss.damage*.98*power,triggered:false,color:'#ff3b52'});
      game.fields.push({type:'enemyCursedFlame',x,y,r:r*.75,life:5+boss.phaseStage,maxLife:5+boss.phaseStage,tick:.7,damage:boss.damage*.18*power,color:'#ff243f',enemySource:boss});
      boss.flameTimer=Math.max(2.4,5.8/power);
    }
    if(boss.shrineTimer<=0&&boss.shrineTime<=0){
      boss.shrineTime=15+boss.phaseStage*2+boss.calamity;
      boss.shrineTick=0;boss.markTick=0;
      game.fields=game.fields.filter(f=>f.type!=='enemyShrine');
      game.fields.push({type:'enemyShrine',x:boss.x,y:boss.y,r:1180,life:boss.shrineTime,maxLife:boss.shrineTime,tick:0,color:'#ff243f',enemySource:boss});
      ui.bossPhase.textContent=`FASE ${boss.phaseStage} — MALEVOLENT SHRINE · BARRIERLESS DOMAIN`;
      showToast('DOMAIN EXPANSION: MALEVOLENT SHRINE');tone(44,.9,'sawtooth',.08,760);
      boss.shrineTimer=22;
    }
    if(boss.shrineTime>0){
      // Shrine dulu memaksa blink jadi tiap .55 detik. Dihapus: domain-nya tetap
      // mematikan lewat slash dan curse mark di bawah, tanpa teleport spam.
      if(boss.shrineTick<=0){
        const aa=Math.random()*TAU;const len=rand(650,1300);
        const x1=p.x+Math.cos(aa+Math.PI/2)*rand(-170,170)-Math.cos(aa)*len*.5;
        const y1=p.y+Math.sin(aa+Math.PI/2)*rand(-170,170)-Math.sin(aa)*len*.5;
        bossInvisibleSlash(boss,x1,y1,x1+Math.cos(aa)*len,y1+Math.sin(aa)*len,30+boss.phaseStage*5,boss.damage*.22*power,1);
        boss.shrineTick=Math.max(.08,.22/power);
      }
      if(boss.markTick<=0){applyBossCurseMark(boss,1);boss.markTick=.9;}
    }
  }

  // ==========================================================================
  // BOSS LEASH — memperbaiki wave yang mandek selamanya
  // --------------------------------------------------------------------------
  // Progres wave dikunci oleh `!game.boss`, tapi SEMUA boss lebih lambat dari
  // SEMUA hero (boss wave 5 ~51 px/s vs Sorcerer 262 px/s). Player yang bergerak
  // sambil farming otomatis meninggalkan boss, boss tidak pernah menyusul, dan
  // wave berhenti permanen — persis laporan "7 menit masih wave 5".
  //
  // Solusinya boss harus benar-benar MEMBURU: makin lama jauh, makin kencang
  // mengejar, dan kalau player benar-benar kabur boss berpindah paksa ke
  // dekatnya. Encounter tetap raid-style, hanya saja tidak bisa dihindari.
  // ==========================================================================
  const BOSS_LEASH_RANGE = 850;
  const BOSS_LEASH_TELEPORT = 7;
  function updateBossLeash(boss,dt,p){
    const d=distance(boss.x,boss.y,p.x,p.y);
    if(d<=BOSS_LEASH_RANGE){
      boss.leashTime=Math.max(0,(boss.leashTime||0)-dt*2);
      return;
    }
    boss.leashTime=(boss.leashTime||0)+dt;
    // Dorongan kejar tambahan di atas gerak normalnya, naik seiring waktu.
    const surge=Math.min(2.8,.35+boss.leashTime*.55);
    const a=angleTo(boss.x,boss.y,p.x,p.y);
    boss.x=clamp(boss.x+Math.cos(a)*boss.speed*surge*dt,60,WORLD.width-60);
    boss.y=clamp(boss.y+Math.sin(a)*boss.speed*surge*dt,60,WORLD.height-60);

    if(boss.leashTime>=BOSS_LEASH_TELEPORT){
      const ang=Math.random()*TAU,dist=430;
      boss.x=clamp(p.x+Math.cos(ang)*dist,80,WORLD.width-80);
      boss.y=clamp(p.y+Math.sin(ang)*dist,80,WORLD.height-80);
      boss.leashTime=0;
      addRingEffect(boss.x,boss.y,300,boss.color||'#ff4d6d',.75,11);
      burst(boss.x,boss.y,boss.color||'#ff4d6d',30,320,4);
      showToast(`${boss.bossName||'BOSS'} MEMBURU KAMU`);
      tone(70,.42,'sawtooth',.05,-30);
      shake=Math.max(shake,10);
    }
  }

  function updateBoss(boss,dt,p){
    updateBossLeash(boss,dt,p);
    boss.invulnGrace=Math.max(0,(boss.invulnGrace||0)-dt);
    // BERSERK: +100% attack speed. Diterapkan sebagai WAKTU EKSTRA yang dialirkan
    // ke AI, bukan dengan menyentuh tiap timer satu per satu — tiga AI boss punya
    // belasan timer masing-masing, dan menambal semuanya pasti ada yang terlewat.
    const rate=boss.rushAttackRate||1;
    const step=dt*rate;
    if(boss.isCursedKingBoss)updateCursedKingBoss(boss,step,p);
    else if(boss.isHeroEcho)updateHeroBoss(boss,step,p);
    else updateLegacyBoss(boss,step,p);
    if(boss.rushModifiers?.length)updateBossRushModifiers(boss,dt,p);
  }

  // Efek modifier yang berjalan tiap frame. Dipisah dari AI boss supaya modifier
  // bisa dipasang ke boss JENIS APA PUN tanpa menyentuh ketiga AI-nya.
  function updateBossRushModifiers(boss,dt,p){
    // LIGHTNING — petir menyambar posisi player tiap 5 detik.
    if(boss.rushLightningTimer!==undefined){
      boss.rushLightningTimer-=dt;
      if(boss.rushLightningTimer<=0){
        boss.rushLightningTimer=5;
        const tx=p.x+rand(-70,70),ty=p.y+rand(-70,70);
        // Bentuknya HARUS sama dengan hazard boss lain: updateHazards menumbuhkan
        // `r` menuju `maxR` dan menguji tabrakan terhadap `maxR`. Tanpa `maxR`,
        // r menjadi NaN dan petirnya tidak pernah mengenai apa pun — menyala di
        // layar tapi tidak berbahaya sama sekali.
        game.hazards.push({
          x:tx,y:ty,r:10,maxR:130,life:1.1,
          damage:boss.damage*.85,triggered:false,color:'#8fdcff'
        });
        addRingEffect(tx,ty,130,'#8fdcff',.6,7);
        tone(1200,.12,'square',.03,-600);
      }
    }
    // VAMPIRIC — boss memulihkan diri tiap kali menyerang. Diikat ke damage yang
    // benar-benar masuk ke player (dicatat di damagePlayer), bukan ke timer, jadi
    // boss yang meleset tidak ikut sembuh.
    if(boss.rushVampiric&&boss.rushVampPending>0){
      boss.hp=Math.min(boss.maxHp,boss.hp+boss.rushVampPending);
      floatingText(boss.x,boss.y-boss.r-14,`+${Math.round(boss.rushVampPending)}`,'#ff5f7a',13);
      boss.rushVampPending=0;
    }
    // INFINITE DOMAIN — arena terus mengecil. Player di luar batas terus tergerus,
    // jadi tidak ada lagi tempat kabur di akhir pertarungan.
    if(boss.rushDomain){
      boss.rushDomainRadius=Math.max(220*worldScale,(boss.rushDomainRadius||600)-dt*11);
      const d=distance(p.x,p.y,boss.x,boss.y);
      if(d>boss.rushDomainRadius){
        boss.rushDomainTick=(boss.rushDomainTick||0)-dt;
        if(boss.rushDomainTick<=0){
          boss.rushDomainTick=.5;
          damagePlayer(boss.damage*.35,boss);
          floatingText(p.x,p.y-34,'DI LUAR DOMAIN','#c5a8ff',13);
        }
      }
    }
  }

  // Radius pandang saat modifier DARKNESS aktif. Dibaca renderer.
  function bossRushDarknessRadius(){
    const boss=game?.boss;
    if(!boss||boss.dead||!boss.rushDarkness)return 0;
    return Math.max(vw,vh)*.5;
  }

  function tryDash() {
    if(state!=='playing')return;
    const p=game.player;
    if(p.dashTimer>0||p.dashDuration>0)return;
    if(p.character==='cursedking'&&p.worldChantTime>0){
      p.worldChantTime=0;p.worldChantReadyTime=0;p.worldChantLevel=0;
      p.curseEnergy=Math.min(p.maxCurseEnergy,p.curseEnergy+12);
      p.skills.tempest.timer=Math.max(p.skills.tempest.timer,4);
      showToast('WORLD CUTTING SLASH READY');
    }

    let dx=0,dy=0;
    if(p.character==='shadow'){
      // Shadow selalu dash menuju arah kursor.
      const aim=pointerToWorld();
      const a=angleTo(p.x,p.y,aim.x,aim.y);
      dx=Math.cos(a);dy=Math.sin(a);
    }else if(joystick.active){
      dx=joystick.x;dy=joystick.y;
    }else{
      dx=(keys.KeyD||keys.ArrowRight?1:0)-(keys.KeyA||keys.ArrowLeft?1:0);
      dy=(keys.KeyS||keys.ArrowDown?1:0)-(keys.KeyW||keys.ArrowUp?1:0);
      if(!dx&&!dy){
        const aim=pointerToWorld(),a=angleTo(p.x,p.y,aim.x,aim.y);
        dx=Math.cos(a);dy=Math.sin(a);
      }
    }

    p.dashAngle=Math.atan2(dy,dx);
    p.dashDuration=p.character==='shadow'?.25:p.character==='ship'?.20:p.character==='fighter'?.20:p.character==='guardian'?.21:p.character==='cursedking'?.22:.18;

    p.dashTimer=p.character==='shadow'
      ?effectiveShadowDashCooldown(p)
      :p.character==='guardian'
        ?Math.max(.28,p.dashCooldown-(p.guardianDash||0)*.025)
        :p.jackpotTime>0&&p.character==='fighter'
          ?p.dashCooldown*.5
          :p.character==='cursedking'&&inDismantleTerritory(p)
            // Di dalam Dismantle Territory dash dikunci jadi 1 detik — tapi lewat
            // Math.min, bukan angka mati. Upgrade dash bisa menurunkan dashCooldown
            // sampai .45, dan `?1` yang lama justru MEMPERLAMBAT dash di dalam
            // teritori sendiri begitu cooldown dasarnya sudah di bawah 1 detik.
            ?Math.min(1,p.dashCooldown)
          :p.character==='cursedking'&&p.shrineTime>0
            ?p.dashCooldown*.86
            :p.dashCooldown;

    p.dashHits=new WeakSet();

    // Sorcerer: dash membuka burst window 0.5 detik (attack speed 2.5x).
    if(p.character==='sorcerer'){
      p.dashRushTime=.5;
      p.shootTimer=0;
      floatingText(p.x,p.y-38,'ACCELERATION','#9ec8ff',13);
    }

    if(p.character==='shadow'){
      const immunity=Math.min(.72,.28+(p.level-1)*.006+(p.skills.singularity.level||0)*.009);
      p.invuln=Math.max(p.invuln,immunity);
      const dashHeal=p.maxHp*(.006+(p.level-1)*.00030+(p.skills.nova.level||0)*.0012)*survivalHealingMultiplier(p);
      p.hp=Math.min(p.maxHp,p.hp+dashHeal);
      p.postDashTimer=.65;
      p.nextShurikenCritical=false;
      registerShadowSequence('dash');

      // Setiap dash otomatis melempar shuriken critical ke target terdekat.
      const target=nearestEnemyWithin(900);
      fireShadowShuriken(target?{x:target.x,y:target.y}:null,true,1.05,Math.floor((p.level-1)/24));
      const dashShield=clamp(1+(p.level-1)*.10+(p.skills.nova.level||0)*.35,1,14);
      p.barrierMax=Math.max(p.barrierMax,22);p.barrier=Math.min(p.barrierMax+20,p.barrier+dashShield);
      floatingText(p.x,p.y-38,`DASH SHIELD +${dashShield.toFixed(1)}`,'#d9b8ff',11);

      game.effects.push({
        type:'shadowTrail',x1:p.x,y1:p.y,
        x2:p.x+Math.cos(p.dashAngle)*310*p.dashPower,
        y2:p.y+Math.sin(p.dashAngle)*310*p.dashPower,
        color:'#050309',edgeColor:'#6d4a89',width:18,life:.34,maxLife:.34
      });
      burst(p.x,p.y,'#17101f',24,250,5);
    }else{
      p.invuln=Math.max(p.invuln,.24);
      if(p.character==='ship'){
        p.nextNovaDashShot=true;
        floatingText(p.x,p.y-25,'NOVA ROUND READY','#fff0a6',13);
      }else if(p.character==='fighter'){
        p.blackFlashPrimed=Math.max(p.blackFlashPrimed,.10);
        floatingText(p.x,p.y-25,'UPPERCUT PRIMED +10%','#ff9bad',12);
      }else if(p.character==='guardian'){
        gainGuardianSync(4+(p.guardianDash||0)*.35);
        floatingText(p.x,p.y-25,'COMBAT DASH','#b8f6ff',12);
      }else if(p.character==='engineer'){
      const vehicle=p.vehicleActive&&p.vehicle&&!p.vehicle.dead;
      const omega=p.omegaIndustryTime>0||p.genesisTime>0;
      ctx.shadowColor=omega?'#ffffff':'#62e8ff';ctx.shadowBlur=omega?46:26;
      if(vehicle){
        const r=p.vehicle.r||26;
        ctx.fillStyle=omega?'#dffcff':'#315a68';ctx.fillRect(-r,-r*.68,r*2,r*1.36);
        ctx.fillStyle='#102630';ctx.fillRect(-r*1.08,-r*.82,r*.55,r*.25);ctx.fillRect(-r*1.08,r*.57,r*.55,r*.25);
        ctx.fillStyle=omega?'#ffffff':'#72ffcc';ctx.fillRect(0,-5,r*1.55,10);
        ctx.strokeStyle='#b9fbff';ctx.lineWidth=3;ctx.strokeRect(-r,-r*.68,r*2,r*1.36);
        if((p.vehicle.tier||1)>=6){ctx.strokeStyle='#6c78ff';ctx.beginPath();ctx.arc(0,0,r+8+Math.sin(game.time*8)*2,0,TAU);ctx.stroke();}
      }else{
        ctx.fillStyle=omega?'#e9ffff':'#a7dce6';ctx.beginPath();ctx.arc(0,0,14,0,TAU);ctx.fill();
        ctx.fillStyle='#0a2630';ctx.beginPath();ctx.arc(-2,0,9,0,TAU);ctx.fill();
        ctx.fillStyle='#62e8ff';ctx.fillRect(5,-4,18,8);
        ctx.strokeStyle=omega?'#ffffff':'#72ffcc';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(-10,-13);ctx.lineTo(8,-20);ctx.moveTo(-10,13);ctx.lineTo(8,20);ctx.stroke();
        ctx.strokeStyle='#6c78ff';ctx.lineWidth=2;ctx.beginPath();ctx.arc(0,0,21+Math.sin(game.time*6)*2,0,TAU);ctx.stroke();
      }
    }else if(p.character==='cursedking'){
        gainCurseEnergy(3,true);
        // Dash mengunci tebasan berikutnya jadi ADAPTIVE CLEAVE (critical +
        // damage ikut HP target) — pembuka burst khusus lawan boss.
        p.cursedDashCleaveReady=true;
        // Tiap dash memangkas cooldown World Cutting Slash 1 detik: mobilitas
        // sekarang benar-benar membayar ulti, bukan sekadar reposisi.
        const worldCut=p.skills?.tempest;
        if(worldCut&&worldCut.timer>0){
          worldCut.timer=Math.max(0,worldCut.timer-1);
          floatingText(p.x,p.y-42,`WORLD CUT -1s · ${worldCut.timer.toFixed(1)}s`,'#fff8f8',11);
        }
        floatingText(p.x,p.y-25,'CLEAVE READY','#ffb066',12);
      }
      const dashColor=p.character==='tank'?'#ffb84d':p.character==='fighter'?'#ff5577':p.character==='guardian'?'#63e7ff':p.character==='cursedking'?'#ff243f':'#6ff6ff';
      burst(p.x,p.y,dashColor,18,220,3);
    }

    shake=Math.max(shake,6);
    tone(p.character==='shadow'?105:p.character==='fighter'?88:p.character==='guardian'?280:p.character==='cursedking'?65:180,.12,'sawtooth',.035,420);
  }

  function damagePlayer(amount, source = null) {
    const p = game.player;
    if (p.invuln > 0 || (p.dashDuration > 0 && p.character !== 'shadow') || amount <= 0) return;
    // VAMPIRIC (Boss Rush): boss menyembuhkan diri dari serangan yang BENAR-BENAR
    // masuk. Dicatat di sini lalu ditebus di updateBossRushModifiers — kalau
    // diikat ke timer serangan, boss tetap sembuh walau serangannya meleset atau
    // ditangkis, dan modifiernya terasa seperti regen gratis, bukan vampirisme.
    const vampBoss = game.boss;
    if (vampBoss && !vampBoss.dead && vampBoss.rushVampiric) {
      vampBoss.rushVampPending = (vampBoss.rushVampPending || 0) + amount * .55;
    }
    if(p.character==='cursedking'&&p.worldChantTime>0){
      p.worldChantTime=0;p.worldChantReadyTime=0;p.worldChantLevel=0;
      p.curseEnergy=Math.min(p.maxCurseEnergy,p.curseEnergy+10);
      p.skills.tempest.timer=Math.max(p.skills.tempest.timer,5);
      showToast('CHANT BROKEN BY ENEMY HIT');
      floatingText(p.x,p.y-38,'RITUAL INTERRUPTED','#ff9aa6',13);
    }

    if(p.character==='engineer'&&p.vehicleActive&&p.vehicle&&!p.vehicle.dead){
      damageEngineerAsset(p.vehicle,amount,source);
      p.invuln=.08;
      floatingText(p.x,p.y-34,`VEHICLE ${Math.max(0,Math.ceil(p.vehicle?.hp||0))} HP`,'#a8f7ff',12);
      return;
    }

    if(p.character==='necromancer'){
      const attacker=source?.enemySource||source?.sourceEnemy||(source&&source.dead!==undefined?source:null);
      p.necroThreat=attacker&&!attacker.dead?attacker:(p.necroThreat&&!p.necroThreat.dead?p.necroThreat:nearestEnemyFrom(p.x,p.y,720));
      p.necroThreatTime=3.4+(p.graveWard||0)*.08+(p.armyCapacity||0)*.04;
      if(p.armyMode==='guard'){
        for(const ally of p.necroArmy||[]){
          if(ally.dead||ally.healer)continue;
          ally.target=p.necroThreat;ally.thinkTimer=Math.min(ally.thinkTimer||0,.03);
        }
      }
    }

    // Invincible Fighter memakai hit-based Shield Layer, bukan barrier HP.
    if(p.character==='fighter'&&p.counterGuardTime>0&&p.counterCharges>0){
      if(p.counterHitCooldown<=0){
        const level=Math.max(1,p.skills.singularity.level||1);
        const radius=120+level*14+(p.blackFlashMastery||0)*2;
        areaDamage(p.x,p.y,radius,playerDamage(.72+level*.14),{skill:true,noFalloff:true,knockback:78});
        fighterHeal(p.maxHp*(.025+level*.004),true);
        p.blackFlashPrimed=Math.max(p.blackFlashPrimed,.06+level*.008);
        p.shieldLayerTimer=Math.max(0,p.shieldLayerTimer-2.2);
        p.counterHitCooldown=.18;p.counterCharges--;if(p.counterCharges<=0)p.counterGuardTime=0;
        addRingEffect(p.x,p.y,radius,'#fff0f3',.38,8);
        burst(p.x,p.y,'#ff5577',24,310,4);
        floatingText(p.x,p.y-42,'COUNTER!','#ffffff',16);
        shake=Math.max(shake,8);
        tone(95,.10,'square',.04,300);
      }
      p.invuln=.10;
      return;
    }
    if(p.character==='fighter'&&p.lastStandTime<=0&&p.shieldLayers>0){
      p.shieldLayers--;
      p.shieldLayerTimer=Math.max(.65,p.shieldLayerRegen);
      p.invuln=.16;
      floatingText(p.x,p.y-30,`LAYER BREAK · ${p.shieldLayers}/${p.maxShieldLayers}`,'#ff9bad',13);
      addRingEffect(p.x,p.y,p.r+28,'#ff5577',.26,5);
      burst(p.x,p.y,'#ff5577',14,190,3);
      tone(230,.06,'square',.025,-70);
      return;
    }

    // True Infinity: melee dibatalkan; projectile dan area dimitigasi atau dihentikan dengan mana.
    let infinityMitigation=1;
    if(p.character==='sorcerer'&&p.infinityActive&&!sorcererInDomain()){
      const level=Math.max(1,p.skills.nova.level||1);
      const free=false;
      const isArea=!!source?.area;
      const isProjectile=!!source?.projectile||source?.type==='projectile';
      const isBoss=source?.type==='boss'||!!source?.bossProjectile;
      const isEnemy=source&&source.dead!==undefined;
      if(isEnemy&&!isBoss&&!source.ranged){
        const radius=infinityRadius(p);
        const d=distance(p.x,p.y,source.x,source.y);
        if(d<radius+source.r+12){
          const a=angleTo(p.x,p.y,source.x,source.y);
          source.x+=Math.cos(a)*(82+level*9);source.y+=Math.sin(a)*(82+level*9);
          source.slowTimer=Math.max(source.slowTimer||0,.55);source.slowAmount=Math.max(source.slowAmount||0,.52);
          const contactCost=(1.65+level*.14)*(p.infinityOverloadTime>0?2:1)
            *sorcererWaveManaMultiplier()*infinityPressureCostMultiplier();
          if(p.mana>=contactCost){
            p.mana-=contactCost;
            p.infinityContactTime=.55;
            grantSorcererGuard(.6+level*.10,false);
            floatingText(p.x,p.y-26,'INFINITY','#9ec8ff',14);
            return;
          }
          p.mana=0;p.infinityActive=false;p.manaBreak=3;
          infinityMitigation=.78;
        }
      }
      // INFINITY 2.0 — kebal 100% dari SEMUA arah selama mana masih ada.
      // Dulu mitigasi cuma parsial (.34-.84 tergantung jenis serangan), jadi
      // damage tetap menembus. Sekarang tidak ada yang menembus sama sekali;
      // harganya mana, dan mana habis = Infinity runtuh + Mana Break 3 detik.
      const manaShield=amount*(.055/(1+p.sixEyes*.045))*(p.infinityOverloadTime>0?2:1)
        *sorcererWaveManaMultiplier()*infinityPressureCostMultiplier();
      if(!free&&p.mana>=manaShield){
        p.mana-=manaShield;
        p.infinityContactTime=.55;
        infinityMitigation=0;
        floatingText(p.x,p.y-26,'INFINITY','#9ec8ff',13);
      }else if(!free){
        // Mana tidak cukup menahan serangan ini: Infinity runtuh saat itu juga.
        p.mana=0;p.infinityActive=false;p.manaBreak=3;
        infinityMitigation=.78;
        showToast('INFINITY RUNTUH — MANA BREAK 3s');
      }
    }
    if(p.character==='shadow'&&p.shadowClones?.length&&(p.shadowDecoyTime>0||p.perfectEclipseTime>0)){
      const qLevel=Math.max(1,p.skills.nova.level||1);
      const decoyChance=Math.min(.86,.50+p.shadowClones.length*.035+qLevel*.012+(p.perfectEclipseTime>0?.12:0));
      if(Math.random()<decoyChance){
        const clone=p.shadowClones[Math.floor(Math.random()*p.shadowClones.length)];
        clone.flash=.55;
        p.invuln=.12;
        gainShadowEnergy(5);
        addRingEffect(clone.x,clone.y,54+qLevel*2,'#bb86ff',.25,4);
        burst(clone.x,clone.y,'#6d4a89',12,180,3);
        floatingText(p.x,p.y-28,'PERFECT DECOY','#d9b8ff',14);
        return;
      }
    }
    if (p.dodge > 0 && Math.random() < p.dodge) {
      floatingText(p.x, p.y - 24, 'EVADE', '#d9fcff', 14);
      p.invuln = 0.14;
      return;
    }
    let incoming = amount * infinityMitigation * (1 - clamp(p.armor, 0, 0.84));
    // TOUGH POTION dipotong sebelum mitigasi karakter, jadi -50%-nya utuh dan
    // tidak ikut terjepit plafon armor 0.84.
    if ((p.itemToughTime || 0) > 0) incoming *= 1 - ITEM_TOUGH_REDUCTION;
    if (p.character === 'tank') {
      const toughness=p.toughness||0;
      incoming*=Math.max(.42,Math.pow(.982,effectiveRank(toughness)));
      if (p.fortressTime > 0) incoming *= Math.max(.30,.76-toughness*.012);
      if (p.bulwarkTime > 0) incoming *= Math.max(.24,.62-toughness*.010);
      incoming = Math.min(
        incoming,
        p.maxHp*Math.max(.18,p.damageCap-effectiveRank(p.characterMastery||0)*.0015-effectiveRank(toughness)*.0025)
      );
    } else if (p.overdriveTime > 0) incoming *= 0.93;
    if(p.character==='sorcerer'){
      if(p.redGuardTime>0)incoming*=Math.max(.48,.76-p.reversalTechnique*.018);
      if(p.purpleGuardTime>0)incoming*=.72;
      incoming=Math.min(incoming,p.maxHp*Math.max(.24,p.damageCap-p.limitlessBody*.012));
      const conversion=incoming*Math.min(.45,.12+p.limitlessBody*.022);
      p.mana=Math.min(p.maxMana,p.mana+conversion);
    }
    if(p.character==='guardian'){
      if(p.guardianManifestTime>0)incoming*=Math.max(.58,.76-effectiveRank(p.manifestation||0)*.006);
      if(p.astralOverdriveTime>0)incoming*=.62;
      if(p.guardianAegisTime>0)incoming*=.72;
      incoming=Math.min(incoming,p.maxHp*Math.max(.26,p.damageCap-effectiveRank(p.synchronizationMastery||0)*.004));
    }
    if(p.character==='necromancer'&&p.armyMode==='guard'&&p.necroArmy?.length){
      let guards=p.necroArmy
        .filter(a=>!a.dead&&!a.healer&&distance(a.x,a.y,p.x,p.y)<430)
        .sort((a,b)=>(b.tank||b.bossTank?1:0)-(a.tank||a.bossTank?1:0)||b.hp/b.maxHp-a.hp/a.maxHp)
        .slice(0,Math.min(10,4+Math.floor(effectiveRank(p.graveWard||0)/3)+Math.floor(effectiveRank(p.armyCapacity||0)/5)));
      if(!guards.length){
        guards=p.necroArmy.filter(a=>!a.dead&&!a.healer).sort((a,b)=>distance(a.x,a.y,p.x,p.y)-distance(b.x,b.y,p.x,p.y)).slice(0,4);
        for(const ally of guards){const a=Math.random()*TAU,rr=70+Math.random()*70;ally.x=p.x+Math.cos(a)*rr;ally.y=p.y+Math.sin(a)*rr;}
      }
      if(guards.length){
        const redirected=Math.min(.62,.28+guards.length*.018+effectiveRank(p.graveWard||0)*.012+effectiveRank(p.armyCapacity||0)*.004);
        const shared=incoming*redirected/guards.length;
        for(const ally of guards)damageNecroAlly(ally,shared);
        incoming*=1-redirected;
        floatingText(p.x,p.y-38,`LEGION GUARD ${Math.round(redirected*100)}%`,'#b7ffd0',12);
      }
    }
    if(p.character==='fighter'){
      if(p.lastStandTime<=0&&p.lastStandUnlocked&&p.lastStandCooldown<=0&&p.hp-incoming<=p.maxHp*.20){
        activateLastStand(true);
      }
      if(p.lastStandTime>0){
        p.lastStandAbsorbed=(p.lastStandAbsorbed||0)+incoming;
        const converted=Math.floor(p.lastStandAbsorbed/Math.max(18,p.maxHp*.24));
        const desired=Math.min(p.maxShieldLayers+(p.lastStandLevel||0),p.lastStandStoredLayers+converted);
        if(desired>p.shieldLayers){
          p.shieldLayers=desired;
          floatingText(p.x,p.y-35,`DAMAGE → SHIELD ${p.shieldLayers}`,'#ff9bad',13);
        }
        p.hp=Math.max(1,p.hp-incoming);
        p.invuln=.08;
        flash=.08;
        burst(p.x,p.y,'#ff335f',8,140,2);
        return;
      }
    }
    p.barrierDelay = p.character === 'tank' ? 2.2 : 3.2;
    if (p.barrier > 0) {
      const absorbed = Math.min(p.barrier, incoming);
      p.barrier -= absorbed;
      incoming -= absorbed;
      floatingText(p.x, p.y - 24, `SHIELD -${Math.ceil(absorbed)}`, '#6ff6ff', 13);
      burst(p.x, p.y, '#6ff6ff', 8, 130, 2);
      if (p.character === 'tank' && source && !source.dead) {
        damageEnemy(source, playerDamage(0.24 + p.characterMastery * 0.035), source.x, source.y, { noCrit: true, noChain: true, skill: true });
      }
    }
    if (incoming <= 0.01) {
      p.invuln = 0.18;
      tone(420, 0.05, 'triangle', 0.018, 80);
      return;
    }
    p.hp -= incoming;
    if (p.character === 'shadow' && incoming > p.maxHp * .12) { p.sequenceStep = 0; p.sequenceTimer = 0; p.rhythmTime = 0; }
    p.invuln = p.character === 'tank' ? 0.48 : 0.40;
    flash = 0.18;
    shake = Math.max(shake, 9);
    burst(p.x, p.y, '#ff4d6d', 16, 210, 3);
    floatingText(p.x, p.y - 20, `-${Math.ceil(incoming)}`, '#ff6c86', 17);
    tone(115, 0.12, 'square', 0.05, -45);
    if (source && p.thorns > 0 && !source.dead) {
      damageEnemy(source, playerDamage(0.35 + p.thorns * 0.18), source.x, source.y, { noCrit: true, noChain: true, skill: true });
      addLineEffect(p.x, p.y, source.x, source.y, '#ff8ac0', 3, 0.18);
    }
    if (p.hp <= 0 && p.immortalLevel > 0 && p.reviveTimer <= 0) {
      p.reviveCount++;
      p.hp = p.maxHp * Math.min(0.62, 0.34 + p.immortalLevel * 0.10);
      p.invuln = 2.2 + p.immortalLevel * 0.35;
      p.barrier = Math.max(p.barrier, p.barrierMax * 0.45 + p.maxHp * 0.12);
      p.reviveTimer = Math.max(70, p.reviveCooldown * Math.pow(0.92, p.immortalLevel - 1));
      areaDamage(p.x, p.y, 260 + p.immortalLevel * 30, playerDamage(1.8 + p.immortalLevel * 0.5), { skill: true, noFalloff: true, knockback: 140 });
      addRingEffect(p.x, p.y, 290 + p.immortalLevel * 30, '#ffffff', 0.8, 14);
      showToast(`DEATH REFUSED ×${p.reviveCount}!`);
      tone(90, 0.7, 'sawtooth', 0.08, 850);
    }
    if (p.hp <= 0) endGame();
  }

  function damageEnemy(enemy, amount, x, y, options = {}) {
    if (!enemy || enemy.dead || amount <= 0) return 0;
    if (enemy.phaseActive && enemy.type !== 'boss') {
      floatingText(x, y - 8, 'PHASE', '#c5a8ff', 12);
      return 0;
    }
    const p = game.player;
    let dealt = amount;
    if ((options.necroSource || options.engineerSource) && (p.stationaryPressure || 0) > .55) dealt *= 1 - .38 * p.stationaryPressure;
    else if ((p.stationaryPressure || 0) > .85 && !options.skill && p.character !== 'fighter') dealt *= .82;
    let shadowExposed = false;
    if (p.character === 'shadow' && options.shadowSkill && enemy.exposedTimer > 0) {
      shadowExposed = true;
      enemy.exposedConsumed = true;
      dealt *= 1 + (enemy.type === 'boss' ? 0.10 : 0.20) + p.markMastery * 0.025;
      enemy.exposedTimer = 0;
      floatingText(enemy.x, enemy.y - enemy.r - 8, 'MARK BURST', '#d9b8ff', 13);
    }
    if (p.character === 'sorcerer' && options.purple) {
      if (enemy.azureTimer > 0) dealt *= 1.18 + p.spatialCompression * 0.025;
      if (enemy.vulnerableTimer > 0) dealt *= 1.14 + p.convergence * 0.035;
      if (enemy.type === 'boss' && !options.purpleMain) dealt *= 0.32;
    }
    const forcedShadowCrit = p.character === 'shadow' && options.backstab && p.ascensionTime > 0 && p.skills.tempest.level >= 6;
    const critical = !options.noCrit && (options.forceCrit || forcedShadowCrit || Math.random() < p.crit);
    // Crit dulu dikalikan mentah di luar semua soft cap — jalur bocor terakhir.
    if (critical) dealt *= softCap(p.critDamage, 2.2, .35, 3.6);
    if ((enemy.slowTimer || 0) > 0 && p.frost > 0) dealt *= 1 + Math.min(0.6, p.frost * 0.055);
    dealt *= 1 - clamp(enemy.damageReduction || 0, 0, 0.72);

    // Boss tidak bisa lagi dihapus oleh satu hit atau satu tumpukan projectile besar.
    // DoT dan multi-hit tetap kuat, tetapi burst per hit memiliki batas fase.
    if (enemy.type === 'boss') {
      const baseCapRate = enemy.isCursedKingBoss ? BALANCE.bossHitCap.cursed : enemy.isHeroEcho ? BALANCE.bossHitCap.echo : BALANCE.bossHitCap.classic;
      const encounter=Math.max(1,enemy.waveEncounter||Math.floor((game?.wave||5)/5));
      const exponentialResistance=Math.max(.34,Math.pow(.975,encounter-1)*Math.pow(.997,lateWaveCount(game?.wave||1)));
      const wave=game?.wave||5;
      const earlyForgiveness=wave<=10?2.45:wave<=20?1.75:wave<=30?1.28:1;
      const capRate=baseCapRate*exponentialResistance*earlyForgiveness;
      let cap = enemy.maxHp * capRate;
      if (options.purpleMain) cap = enemy.maxHp * Math.min(.14, capRate * 2.6);
      dealt = Math.min(dealt, cap + p.damage * 1.5);
    }

    let healthDamage = dealt;
    if ((enemy.barrier || 0) > 0 && !options.ignoreBarrier) {
      const absorbed = Math.min(enemy.barrier, healthDamage);
      enemy.barrier -= absorbed;
      healthDamage -= absorbed;
      burst(x, y, '#8ffcff', 4, 90, 2);
    }
    enemy.hp -= healthDamage;
    if(p.character==='necromancer'&&healthDamage>0&&options.necroSource){
      enemy.lastNecroSource=options.necroSource;
      enemy.soulMarked=Math.max(enemy.soulMarked||0,options.necroSource==='basic'?2:1);
    }
    if(p.character==='engineer'&&healthDamage>0&&options.engineerSource){
      enemy.lastEngineerSource=options.engineerSource;
      enemy.techMarked=Math.max(enemy.techMarked||0,options.engineerSource==='basic'?2:1);
    }
    if(p.character==='sorcerer'&&healthDamage>0&&(options.skill||options.bullet)){
      const normalized=Math.min(2.2,healthDamage/Math.max(18,p.damage*1.15));
      p.sixEyesCharge=(p.sixEyesCharge||0)+normalized*(1+(p.limitlessCycle||0)*.035);
      const threshold=Math.max(4.5,10.5-(p.sixEyes||0)*.32-(p.limitlessCycle||0)*.10);
      while(p.sixEyesCharge>=threshold){p.sixEyesCharge-=threshold;triggerSixEyesFocus(normalized);}
      if(p.limitlessBody>0)grantSorcererGuard(Math.min(2.8,healthDamage*(.0035+p.limitlessBody*.00065)),false);
    }
    enemy.hit = 0.08;
    burst(x, y, enemy.color, critical ? 8 : 4, 100, 2);
    if (critical) floatingText(x, y - 8, `CRIT ${Math.round(dealt)}`, '#fff3a6', 15);

    if (p.frost > 0) {
      enemy.slowTimer = Math.max(enemy.slowTimer || 0, 0.75 + p.frost * 0.16);
      enemy.slowAmount = Math.max(enemy.slowAmount || 0, Math.min(0.62, 0.12 + p.frost * 0.055));
    }
    if (p.lifesteal > 0 && healthDamage > 0) {
      const activeBonus = p.character === 'ship' && p.overdriveTime > 0 ? 0.04 : 0;
      const steal = Math.min(0.10, p.lifesteal * 0.008 + activeBonus) * p.healingAmp;
      const heal = healthDamage * steal;
      const missing = Math.max(0, p.maxHp - p.hp);
      const direct = Math.min(missing, heal);
      p.hp += direct;
      const overflow = heal - direct;
      if (overflow > 0 && p.overheal > 0) {
        const cap = p.barrierMax * (1 + p.overheal * 0.18) + p.maxHp * (0.08 + p.overheal * 0.05);
        p.barrier = Math.min(cap, p.barrier + overflow * (0.35 + p.overheal * 0.07));
      }
    }
    // LIFESTEAL POTION: 5% max HP tiap kali melukai musuh, apa pun sumbernya.
    // Sengaja tidak dibatasi per detik — persis seperti yang diminta — jadi di
    // tengah kerumunan satu tebasan area praktis mengisi HP penuh.
    if ((p.itemLifestealTime || 0) > 0 && healthDamage > 0) {
      const heal = Math.min(p.maxHp - p.hp, p.maxHp * ITEM_LIFESTEAL_FRACTION);
      if (heal > 0) p.hp += heal;
    }
    if (p.execute > 0 && enemy.type !== 'boss' && enemy.hp > 0 && enemy.hp / enemy.maxHp < 0.025 + p.execute * 0.012) {
      enemy.hp = 0;
      floatingText(enemy.x, enemy.y - 14, 'EXECUTED', '#ffcf66', 16);
    }
    if (!options.noChain && p.chain > 0 && Math.random() < Math.min(0.74, 0.1 + p.chain * 0.064)) {
      chainLightning(enemy, playerDamage(0.28 + p.chain * 0.075), 1 + Math.floor(p.chain / 2), 175 + p.chain * 14, new Set([enemy]));
    }
    if (enemy.hp <= 0 && !enemy.dead) killEnemy(enemy);
    else enemy.exposedConsumed = false;
    return healthDamage;
  }

  function killEnemy(enemy) {
    const p = game.player;
    const killedWhileExposed = (enemy.exposedTimer || 0) > 0 || enemy.exposedConsumed;
    enemy.dead = true;
    if(p.character==='necromancer'){
      spawnCorpseFromEnemy(enemy);
      const baseSoul=enemy.type==='boss'?34+game.wave*.35:1.2+(enemy.elite?4:0)+Math.min(5,Math.sqrt(Math.max(1,enemy.maxHp))*.10);
      const sourceBonus=enemy.lastNecroSource==='basic'?1.45:enemy.lastNecroSource==='army'?1.15:1;
      const gain=baseSoul*sourceBonus*(1+(p.soulFurnace||0)*.055+(p.necromancy||0)*.018);
      p.soul=Math.min(p.maxSoul,p.soul+gain);
      p.armyKills++;
      if(enemy.elite||enemy.type==='boss')floatingText(enemy.x,enemy.y-20,`SOUL +${Math.ceil(gain)}`,'#8dff9e',13);
    }
    game.score += enemy.score;
    game.kills++;
    if(p.character==='engineer'){
      const source=enemy.lastEngineerSource||'PULSE RIFLE';
      const techGain=enemy.type==='boss'?34:enemy.elite?6:1.6;
      gainTechEnergy(techGain,source,enemy.type==='boss'||enemy.elite);
    }
    if (p.character === 'ship' && enemy.type !== 'boss') {
      p.combo = Math.min(180, p.combo + (enemy.elite ? 2 : 1));
      p.comboTimer = 3.8 + p.characterMastery * 0.05;
      for (const skill of Object.values(p.skills)) skill.timer = Math.max(0, skill.timer - (0.02 + p.characterMastery * 0.002) * (enemy.elite ? 2 : 1));
      p.skills.overdrive.timer=Math.max(0,p.skills.overdrive.timer-.10*(enemy.elite?2:1));
      const overdriveRecovery=p.overdriveTime>0?(enemy.elite?.010:.0035):0;
      p.hp = Math.min(p.maxHp, p.hp + p.maxHp * (0.0008 + p.characterMastery * 0.00008 + overdriveRecovery)*survivalHealingMultiplier(p));
      if(p.overdriveTime>0){p.barrier=Math.min(p.barrierMax+p.maxHp*.08,p.barrier+p.maxHp*(enemy.elite?.006:.002));p.dashTimer=Math.max(0,p.dashTimer-(enemy.elite?.35:.08));}
      if(enemy.novaSingularityTimer>0){
        p.hp=Math.min(p.maxHp,p.hp+p.maxHp*(.012+p.skills.singularity.level*.0015));
        p.barrier=Math.min(p.barrierMax+p.maxHp*.10,p.barrier+p.maxHp*.006);
      }
    } else if (p.character === 'tank' && enemy.type !== 'boss') {
      p.barrier = Math.min(p.barrierMax * (1 + p.overheal * 0.15) + p.maxHp * 0.12, p.barrier + enemy.maxHp * (0.005 + p.characterMastery * 0.0005));
    } else if(p.character==='fighter'&&enemy.type!=='boss'){
      p.shieldLayerTimer=Math.max(0,p.shieldLayerTimer-(enemy.elite?.65:.18));
      if(p.jackpotTime>0)fighterHeal(p.maxHp*(enemy.elite?.012:.0025),false);
    } else if(p.character==='guardian'){
      guardianKillRecovery(enemy);
    } else if(p.character==='cursedking'){
      const gain=enemy.type==='boss'?24:enemy.elite?6:1.8;
      gainCurseEnergy(gain,true);
      if(enemy.type!=='boss')p.hp=Math.min(p.maxHp,p.hp+p.maxHp*(.001+(p.kingsBody||0)*.00015));
      if(enemy.elite||enemy.type==='boss')floatingText(enemy.x,enemy.y-20,`CURSE +${Math.ceil(gain)}`,'#ff7b88',13);
    }
    if (p.character === 'shadow' && enemy.type !== 'boss') {
      if (killedWhileExposed && p.silentRecovery > 0) {
        const heal = Math.min(p.maxHp * (0.006 + p.silentRecovery * 0.0025), 1.2 + p.silentRecovery * 0.45);
        p.hp = Math.min(p.maxHp, p.hp + heal);
      }
      const eclipse = game.fields.find(f => f.type === 'shadowDomain' && distance(f.x,f.y,enemy.x,enemy.y) < f.r);
      if (eclipse && eclipse.level >= 6) eclipse.life = Math.min(eclipse.maxLife + 2.5, eclipse.life + 0.12);
      if (p.relay && p.skills.singularity.level >= 6) p.skills.singularity.timer = Math.max(0, p.skills.singularity.timer - 0.35);
      if (p.ascensionTime > 0 && p.skills.tempest.level >= 6) p.ascensionTime = Math.min(9 + p.skills.tempest.level * .45, p.ascensionTime + .15);
    }
    if (p.character === 'sorcerer' && enemy.type !== 'boss') {
      const fragmentChance = enemy.elite ? 1 : .18;
      if (Math.random() < fragmentChance) {
        game.pickups.push({x:enemy.x,y:enemy.y,type:'mana',r:8,life:13,spin:0,value:enemy.elite?rand(12,18):rand(3,5)});
      }
      if (p.redModeTime > 0 && p.skills.overdrive.level >= 3 && !enemy.redChainTriggered) {
        enemy.redChainTriggered = true;
        const r = 52 + p.skills.overdrive.level * 5;
        areaDamage(enemy.x,enemy.y,r,playerDamage(.28 + p.skills.overdrive.level*.045),{skill:true,noCrit:true});
        addRingEffect(enemy.x,enemy.y,r,'#ff4f6d',.25,4);
      }
    }

    if (p.soulHarvest > 0 && enemy.type !== 'boss') {
      p.soulPower = Math.min(1.5, p.soulPower + 0.00009 * p.soulHarvest * (enemy.elite ? 3 : 1));
      if (game.kills % 50 === 0) showToast(`SOUL POWER +${Math.round(p.soulPower * 100)}%`);
    }
    burst(enemy.x, enemy.y, enemy.color, enemy.type === 'boss' ? 70 : enemy.elite ? 26 : 16, enemy.type === 'boss' ? 420 : 190, enemy.type === 'boss' ? 6 : 3);
    game.orbs.push({ x: enemy.x, y: enemy.y, r: enemy.type === 'boss' ? 11 : enemy.elite ? 7 : 5, value: enemy.xp, vx: rand(-35, 35), vy: rand(-35, 35), life: 30 });
    spawnPickup(enemy.x, enemy.y);

    if (!game.bossMode && enemy.splits && enemy.type === 'splitter') {
      for (let i = 0; i < 2; i++) {
        spawnEnemy('minion');
        const spawned = game.enemies[game.enemies.length - 1];
        if (spawned && spawned !== enemy) {
          spawned.x = enemy.x + rand(-18, 18);
          spawned.y = enemy.y + rand(-18, 18);
        }
      }
    }

    if ((enemy.bomber || enemy.volatile) && enemy.type !== 'boss') {
      const radius = enemy.bomber ? 115 : 88;
      addRingEffect(enemy.x, enemy.y, radius, '#ffb84d', 0.4, 7);
      if (distance(enemy.x, enemy.y, p.x, p.y) < radius) damagePlayer(enemy.damage * (enemy.bomber ? 0.8 : 0.5), {type:'explosion',area:true,x:enemy.x,y:enemy.y,r:radius,bossProjectile:false});
      for (const other of game.enemies) {
        if (!other.dead && other !== enemy && distance(enemy.x, enemy.y, other.x, other.y) < radius) {
          damageEnemy(other, enemy.maxHp * 0.16, other.x, other.y, { noChain: true, noCrit: true });
        }
      }
      burst(enemy.x, enemy.y, '#ffb84d', 30, 290, 4);
      shake = Math.max(shake, 7);
    }

    if (p.explosion > 0 && Math.random() < Math.min(0.62, 0.08 + p.explosion * 0.055)) {
      const radius = 70 + p.explosion * 10;
      burst(enemy.x, enemy.y, '#ffb84d', 25, 260, 4);
      areaDamage(enemy.x, enemy.y, radius, playerDamage(0.36 + p.explosion * 0.075), { noCrit: true, skill: true });
      addRingEffect(enemy.x, enemy.y, radius, '#ffb84d', 0.3, 5);
      shake = Math.max(shake, 5);
    }

    if (enemy.type === 'boss') {
      // UNDYING — hidup dua kali. Dicegat DI SINI, bukan di damageEnemy: semua
      // jalur damage (peluru, area, DoT, execute) bermuara ke killEnemy, jadi ini
      // satu-satunya tempat yang menjamin kebangkitannya tidak bisa dilewati.
      if (enemy.rushRevivesLeft > 0) {
        enemy.rushRevivesLeft--;
        enemy.dead = false;
        enemy.hp = enemy.maxHp * .55;
        enemy.barrier = enemy.barrierMax || 0;
        enemy.invulnGrace = .8;
        enemy.phaseStage = 3;
        enemy.bossName = `UNDYING ${enemy.bossName}`;
        addRingEffect(enemy.x, enemy.y, 340, '#ff5f7a', .9, 14);
        burst(enemy.x, enemy.y, '#ff5f7a', 60, 420, 6);
        flash = Math.max(flash, .6);
        shake = Math.max(shake, 18);
        showToast(`💀 ${enemy.bossName} BANGKIT KEMBALI`);
        tone(90, .9, 'sawtooth', .08, -60);
        if (ui.bossTitle) ui.bossTitle.textContent = `💀 ${enemy.bossName}`;
        return;
      }
      game.boss = null;
      game.bossMode = false;
      game.bossCooldown = 4;
      game.bossArena = null;
      game.bullets = game.bullets.filter(b => b.player);
      game.hazards.length = 0;
      game.fields = game.fields.filter(f => f.type === 'domain' || f.type === 'purpleVoid' || f.type === 'malevolentShrine');
      game.waveTime = 0;
      game.bossKills++;
      ui.bossHud.classList.add('hidden');
      game.score += 1800 + game.bossKills * 600;
      p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.12);
      p.barrier = Math.min(p.barrierMax, p.barrier + p.barrierMax * 0.20);
      if (p.character === 'sorcerer') p.mana = Math.min(p.maxMana, p.mana + p.maxMana * rand(.30,.40));
      if (p.character === 'necromancer') p.soul = Math.min(p.maxSoul, p.soul + p.maxSoul * .45);
      if (p.character === 'cursedking') p.curseEnergy = Math.min(p.maxCurseEnergy, p.curseEnergy + p.maxCurseEnergy * .55);
      // Boss Rush memberi upgrade tiap 5 boss, bukan tiap boss — jadi antrian
      // relic TIDAK diisi di sini, melainkan oleh onBossRushDefeat.
      if (bossRushActive()) {
        showToast(`${enemy.bossName} DIHANCURKAN`);
        tone(520, 0.3, 'sine', 0.07, 520);
        onBossRushDefeat(enemy);
      } else {
        game.pendingBossRewards += 1;
        showToast(`${enemy.bossName} DIHANCURKAN! PILIH RELIC BOSS`);
        tone(520, 0.3, 'sine', 0.07, 520);
        // Boss akhir mode ini tumbang -> ASCENDED, bekal untuk main di atas endgame.
        if (isFinalBossWave(game.wave)) grantAscension();
      }
    } else {
      tone(enemy.elite ? 285 : 220, 0.035, 'triangle', enemy.elite ? 0.022 : 0.014, -70);
    }
  }

  function gainXp(value) {
    const p = game.player;
    p.xp+=value*p.xpGain*(p.xpBoostMultiplier||1)*xpIntensityMultiplier(p.level);
    tone(740, 0.028, 'sine', 0.012, 120);
    while (p.xp >= p.xpNeed) {
      p.xp -= p.xpNeed;
      p.level++;
      p.xpNeed=nextLevelXpNeed(p.level,p.xpNeed);

      // Setiap kelipatan level 3 memberikan reward skill khusus.
      // Level biasa tetap memberikan upgrade stat/passive.
      if (p.level % 3 === 0) {
        game.pendingSkillRewards++;
        game.pendingSkillMilestones.push(p.level);
      } else {
        game.pendingLevels++;
      }
    }

    if (game.autoUpgrade) drainAutoRewards();
    else if (game.pendingSkillRewards > 0 && state === 'playing') openSkillReward();
    else if (game.pendingBossRewards > 0 && state === 'playing') openBossReward();
    else if (game.pendingLevels > 0 && state === 'playing') openUpgrade();
  }

  function renderUpgradeChoices(choices, eyebrow, title) {
    ui.upgradeEyebrow.textContent = eyebrow;
    ui.upgradeTitle.textContent = title;
    ui.upgradeOptions.innerHTML = '';
    game.currentUpgradeChoices = choices;
    for (const u of choices) {
      const display = resolveUpgrade(u);
      const current = game.player.upgrades[u.id] || 0;
      const button = document.createElement('button');
      button.className = 'upgrade-card';
      button.dataset.kind = u.kind || 'UPGRADE';
      button.innerHTML = `
        <div class="rarity">${display.kind || 'UPGRADE'} · LEVEL ${current + 1}${display.max && display.max < 100 ? ` / ${display.max}` : ''}</div>
        <div class="upgrade-icon">${display.icon}</div>
        <h3>${display.name}</h3>
        <p>${display.desc}</p>
      `;
      button.addEventListener('click', () => applyUpgrade(u.id), { once: true });
      ui.upgradeOptions.appendChild(button);
    }
    ui.upgradeScreen.classList.add('active');
    tone(380, 0.18, 'sine', 0.04, 380);
  }

  function openUpgrade() {
    state = 'upgrading';
    game.rewardMode = 'level';
    game.pendingLevels--;
    renderUpgradeChoices(chooseUpgrades(3), 'LEVEL NAIK', 'Pilih satu peningkatan');
  }

  function openSkillReward() {
    state = 'upgrading';
    game.rewardMode = 'skill';
    game.pendingSkillRewards--;
    const milestone = game.pendingSkillMilestones.shift() || game.player.level;
    const choices = chooseSkillRewards(3, milestone);
    renderUpgradeChoices(
      choices,
      `LEVEL ${milestone} · SKILL MILESTONE`,
      choices.some(u => !(game.player.upgrades[u.id] || 0))
        ? 'Buka satu skill aktif'
        : 'Tingkatkan satu skill aktif'
    );
  }

  function openBossReward() {
    state = 'upgrading';
    game.rewardMode = 'boss';
    game.pendingBossRewards--;
    renderUpgradeChoices(chooseBossRewards(3), 'BOSS CORE DIDAPAT', 'Pilih skill aktif atau relic evolusi');
  }

  function chooseUpgrades(count) {
    const p = game.player, level = p.level;
    const banned = p.character === 'sorcerer'
      ? new Set(['multi','rockets','chain','blastCore','lifesteal','overheal'])
      : p.character === 'shadow'
        ? new Set(['rockets','blastCore'])
        : p.character === 'fighter'
          ? new Set(['multi','pierce','bulletSpeed','homingCore','rockets','chain','barrier','armor'])
          : p.character === 'guardian'
            ? new Set(['multi','pierce','bulletSpeed','homingCore','rockets','chain'])
            : p.character === 'cursedking'
              ? new Set(['multi','pierce','bulletSpeed','homingCore','rockets','chain','orbit'])
            : new Set();
    let available = upgradePool.filter(u =>
      u.kind !== 'ACTIVE' && u.kind !== 'BOSS RELIC' && u.kind !== 'DOMAIN' &&
      (!u.characters || u.characters.includes(p.character)) && !banned.has(u.id) &&
      (!u.requiresSkill || p.skills[u.requiresSkill]?.unlocked) &&
      (u.id !== 'infinityMastery' || p.skills.nova.level >= 6) &&
      level >= (u.minLevel || 1) && (p.upgrades[u.id] || 0) < (u.max || Infinity)
    );
    if (!available.length) available = upgradePool.filter(u => u.id === 'ascension');
    const result = [];
    while (result.length < Math.min(count, available.length)) {
      const weighted=available.flatMap(u=>{
        let weight=u.kind==='ASCENSION'||u.kind==='MYTHIC'?1:
          u.kind==='SHADOW'||u.kind==='SORCERER'||u.kind==='NECROMANCER'||u.kind==='FIGHTER'||u.kind==='GUARDIAN'||u.kind==='CURSED KING'||u.kind==='ENGINEER'?3:
          u.kind==='AREA'?2:3;
        if(p.character==='sorcerer'&&u.id==='sixEyes')weight=10;
        else if(p.character==='sorcerer'&&u.id==='limitlessCycle')weight=8;
        else if(p.character==='sorcerer'&&u.id==='spatialCompression')weight=7;
        else if(p.character==='sorcerer'&&u.id==='limitlessBody')weight=9;
        else if(p.character==='sorcerer'&&u.id==='reversalTechnique')weight=7;
        else if(p.character==='sorcerer'&&u.id==='hunterProjectile')weight=9;
        else if(u.id==='homingCore')weight=5;
        else if(p.character==='tank'&&u.id==='tankToughness')weight=9;
        else if(p.character==='necromancer'&&u.id==='necromancy')weight=10;
        else if(p.character==='necromancer'&&u.id==='armyCapacity')weight=9;
        else if(p.character==='necromancer'&&u.id==='soulFurnace')weight=8;
        else if(p.character==='necromancer'&&u.id==='shadowEvolution')weight=8;
        else if(p.character==='necromancer'&&u.id==='graveWard')weight=7;
        else if(p.character==='fighter'&&u.id==='blackFlashMastery')weight=10;
        else if(p.character==='fighter'&&u.id==='reinforcedShield')weight=10;
        else if(p.character==='fighter'&&u.id==='neverGiveUp')weight=9;
        else if(p.character==='fighter'&&u.id==='jackpotFever')weight=8;
        else if(p.character==='fighter'&&u.id==='berserkerSpirit')weight=8;
        else if(p.character==='guardian'&&u.id==='synchronizationMastery')weight=10;
        else if(p.character==='guardian'&&u.id==='barrageMastery')weight=9;
        else if(p.character==='guardian'&&u.id==='guardianDash')weight=8;
        else if(p.character==='guardian'&&u.id==='astralForce')weight=8;
        else if(p.character==='guardian'&&u.id==='manifestation')weight=8;
        else if(p.character==='cursedking'&&u.id==='endlessSlashes')weight=10;
        else if(p.character==='cursedking'&&u.id==='curseEnergyMastery')weight=10;
        else if(p.character==='cursedking'&&u.id==='shrineMastery')weight=9;
        else if(p.character==='cursedking'&&u.id==='divineFlameMastery')weight=8;
        else if(p.character==='cursedking'&&u.id==='kingsBody')weight=9;
        else if(p.character==='engineer'&&u.id==='techReactor')weight=10;
        else if(p.character==='engineer'&&u.id==='factoryExpansion')weight=10;
        else if(p.character==='engineer'&&u.id==='droneNetwork')weight=10;
        else if(p.character==='engineer'&&u.id==='omegaProtocol')weight=9;
        else if(p.character==='engineer'&&u.id==='quantumAI')weight=8;
        else if(p.character==='engineer'&&u.id==='nanoSwarm')weight=8;
        return Array(weight).fill(u);
      });
      const candidate = weighted[Math.floor(Math.random()*weighted.length)];
      if (!result.includes(candidate)) result.push(candidate);
    }
    return result;
  }

  function chooseSkillRewards(count, milestoneLevel = game.player.level) {
    const p = game.player;
    const normalSkills = upgradePool.filter(u =>
      u.kind === 'ACTIVE' &&
      (p.upgrades[u.id] || 0) < (u.max || 6)
    );

    const domain = upgradePool.find(u => u.id === 'domain_unlock');
    const monarch = upgradePool.find(u => u.id === 'monarch_unlock');
    const lastStand = upgradePool.find(u => u.id === 'laststand_unlock');
    const astral = upgradePool.find(u => u.id === 'astral_unlock');
    const shrine = upgradePool.find(u => u.id === 'shrine_unlock');
    const genesis = upgradePool.find(u => u.id === 'genesis_unlock');
    const domainAvailable =
      p.character === 'sorcerer' && milestoneLevel >= 15 && domain &&
      (p.upgrades.domain_unlock || 0) < domain.max;
    const monarchAvailable =
      p.character === 'necromancer' && milestoneLevel >= 15 && monarch &&
      (p.upgrades.monarch_unlock || 0) < monarch.max;
    const lastStandAvailable =
      p.character === 'fighter' && milestoneLevel >= 15 && lastStand &&
      (p.upgrades.laststand_unlock || 0) < lastStand.max;
    const astralAvailable =
      p.character === 'guardian' && milestoneLevel >= 15 && astral &&
      (p.upgrades.astral_unlock || 0) < astral.max;
    const shrineAvailable =
      p.character === 'cursedking' && milestoneLevel >= 15 && shrine &&
      (p.upgrades.shrine_unlock || 0) < shrine.max;
    const genesisAvailable =
      p.character === 'engineer' && milestoneLevel >= 15 && genesis &&
      (p.upgrades.genesis_unlock || 0) < genesis.max;

    const lockedNormal = normalSkills
      .filter(u => !(p.upgrades[u.id] || 0))
      .sort(() => Math.random() - .5);

    // Sorcerer receives its survival kit in a deliberate order: Infinity, Red, Blue, Purple.
    if (p.character === 'sorcerer' && lockedNormal.length) {
      const order = milestoneLevel <= 3 ? 'skill_nova'
        : milestoneLevel <= 6 ? 'skill_overdrive'
        : milestoneLevel <= 9 ? 'skill_singularity'
        : 'skill_tempest';
      const priority = lockedNormal.find(u => u.id === order);
      if (priority) return [priority, ...lockedNormal.filter(u => u !== priority)].slice(0, count);
    }

    // Necromancer wajib membuka Arise lebih dulu agar identitas army aktif sejak milestone pertama.
    if (p.character === 'necromancer' && lockedNormal.length) {
      const order = milestoneLevel <= 3 ? 'skill_nova'
        : milestoneLevel <= 6 ? 'skill_singularity'
        : milestoneLevel <= 9 ? 'skill_overdrive'
        : 'skill_tempest';
      const priority = lockedNormal.find(u => u.id === order);
      if (priority) return [priority, ...lockedNormal.filter(u => u !== priority)].slice(0, count);
    }

    if ((p.character === 'fighter' || p.character === 'guardian' || p.character === 'cursedking' || p.character === 'engineer') && lockedNormal.length) {
      const order = milestoneLevel <= 3 ? 'skill_nova'
        : milestoneLevel <= 6 ? 'skill_singularity'
        : milestoneLevel <= 9 ? 'skill_overdrive'
        : 'skill_tempest';
      const priority = lockedNormal.find(u => u.id === order);
      if (priority) return [priority, ...lockedNormal.filter(u => u !== priority)].slice(0, count);
    }

    // Hero lain tetap mendapat skill aktif yang belum dimiliki.
    if (lockedNormal.length) {
      return lockedNormal.slice(0, Math.min(count, lockedNormal.length));
    }

    // Ultimate khusus muncul pada milestone level 15.
    const lockedUltimate = domainAvailable && !(p.upgrades.domain_unlock || 0)
      ? domain
      : monarchAvailable && !(p.upgrades.monarch_unlock || 0)
        ? monarch
        : lastStandAvailable && !(p.upgrades.laststand_unlock || 0)
          ? lastStand
          : astralAvailable && !(p.upgrades.astral_unlock || 0)
            ? astral
            : shrineAvailable && !(p.upgrades.shrine_unlock || 0)
              ? shrine
              : genesisAvailable && !(p.upgrades.genesis_unlock || 0)
                ? genesis
            : null;
    if (lockedUltimate) {
      const upgrades = normalSkills
        .filter(u => (p.upgrades[u.id] || 0) > 0)
        .sort(() => Math.random() - .5);
      return [lockedUltimate, ...upgrades].slice(0, count);
    }

    const upgradeable = normalSkills
      .filter(u => (p.upgrades[u.id] || 0) > 0)
      .sort(() => Math.random() - .5);

    if (domainAvailable && (p.upgrades.domain_unlock || 0) > 0) upgradeable.push(domain);
    if (monarchAvailable && (p.upgrades.monarch_unlock || 0) > 0) upgradeable.push(monarch);
    if (lastStandAvailable && (p.upgrades.laststand_unlock || 0) > 0) upgradeable.push(lastStand);
    if (astralAvailable && (p.upgrades.astral_unlock || 0) > 0) upgradeable.push(astral);
    if (shrineAvailable && (p.upgrades.shrine_unlock || 0) > 0) upgradeable.push(shrine);
    if (genesisAvailable && (p.upgrades.genesis_unlock || 0) > 0) upgradeable.push(genesis);

    // Safety fallback kalau semua skill sudah maksimum.
    if (!upgradeable.length) {
      return upgradePool.filter(u =>
        u.id === 'omegaCore' ||
        u.id === 'cooldown' ||
        u.id === 'mastery'
      ).slice(0, count);
    }

    return upgradeable.slice(0, Math.min(count, upgradeable.length));
  }

  function chooseBossRewards(count) {
    const relics = upgradePool
      .filter(u => u.kind === 'BOSS RELIC' && (game.player.upgrades[u.id] || 0) < u.max)
      .sort(() => Math.random() - .5);

    const fallback = upgradePool
      .filter(u =>
        (u.id === 'omegaCore' || u.id === 'cooldown' || u.id === 'mastery') &&
        (game.player.upgrades[u.id] || 0) < (u.max || Infinity)
      )
      .sort(() => Math.random() - .5);

    return [...relics, ...fallback].slice(0, count);
  }

  function applyUpgrade(id, options = {}) {
    const p=game.player;
    p.upgrades[id]=(p.upgrades[id]||0)+1;
    const level=p.upgrades[id];
    if(id==='domain_unlock'){
      p.domainUnlocked=true;p.domainLevel=level;p.domainCooldown=0;
      showToast(`INFINITE VOID LV.${level} SIAP — TEKAN V`);
    } else if(id==='monarch_unlock'){
      p.monarchUnlocked=true;p.monarchLevel=level;p.monarchCooldown=0;
      showToast(`SHADOW MONARCH LV.${level} SIAP — TEKAN V`);
    } else if(id==='laststand_unlock'){
      p.lastStandUnlocked=true;p.lastStandLevel=level;p.lastStandCooldown=0;
      showToast(`LAST STAND LV.${level} SIAP — AUTO DI BAWAH 20% HP`);
    } else if(id==='astral_unlock'){
      p.astralUnlocked=true;p.astralLevel=level;p.astralCooldown=0;
      showToast(`ASTRAL OVERDRIVE LV.${level} SIAP — TEKAN V`);
    } else if(id==='shrine_unlock'){
      p.shrineUnlocked=true;p.shrineLevel=level;p.shrineCooldown=0;
      showToast(`MALEVOLENT SHRINE LV.${level} SIAP — TEKAN V`);
    } else if(id==='genesis_unlock'){
      p.genesisUnlocked=true;p.genesisLevel=level;p.genesisCooldown=0;
      showToast(`GENESIS PROTOCOL LV.${level} SIAP — TEKAN V`);
    } else if(id.startsWith('skill_')){
      const skillName=id.slice(6),skill=p.skills[skillName],def=getSkillDef(skillName,p.character);
      skill.unlocked=true;skill.level=level;skill.cooldown=def.baseCooldown;skill.timer=0;p.skillPower*=1.012;
      if(p.character==='sorcerer'&&skillName==='nova'){
        p.infinityLevel=level;
        if(level===2){p.maxMana+=15;p.mana+=15;}
      }
      showToast(`${def.label} LV.${level} SIAP!`);
    } else switch(id){
      // SOFT CAP: 10 stack pertama full power — itu kira-kira seluruh Chapter 1,
      // jadi fase dopamine tidak tersentuh nerf sama sekali. Setelah itu tiap
      // stack memberi lebih sedikit. 40 stack = ~5.0x, bukan 18x seperti dulu.
      case 'damage':{const step=1+.075*Math.pow(.94,Math.max(0,level-10));p.damage*=step;if(p.character==='shadow'){p.bladeDamage*=step;p.shurikenDamage*=step;}break;}
      case 'fireRate':{const floor=p.character==='tank'?.32:p.character==='shadow'?.16:p.character==='sorcerer'?.18:p.character==='necromancer'?.20:p.character==='fighter'?.12:p.character==='guardian'?.10:p.character==='cursedking'?.34:.09;p.fireRate=Math.max(floor,p.fireRate*.94);break;}
      case 'multi':p.projectiles+=1;p.damage*=.94;p.spread+=.012;break;
      case 'speed':p.speed*=1.035;break;
      case 'maxHp':{const gain=p.character==='tank'?26:p.character==='shadow'?16:p.character==='sorcerer'?18:p.character==='necromancer'?20:p.character==='fighter'?24:p.character==='guardian'?18:p.character==='cursedking'?18:20;p.maxHp+=gain;p.hp=Math.min(p.maxHp,p.hp+gain*.75);break;}
      case 'pierce':p.pierce+=1;break;
      case 'bulletSpeed':p.bulletSpeed*=1.09;p.bulletLife*=1.025;break;
      case 'homingCore':p.homing+=.72;p.bulletLife*=1.035;break;
      case 'hunterProjectile':p.hunterProjectile=level;p.homing+=.34;p.bulletSpeed*=1.025;p.bulletLife*=1.018;p.damageAmp*=1.012;break;
      case 'magnet':p.magnet+=50;break;
      case 'regen':p.regen+=.22;p.healingAmp*=1.004;break;
      // critDamage dulu unlimited DAN diterapkan di luar softCap damage, jadi ini
      // sumber power creep terbesar. Sekarang gain-nya meluruh setelah 10 stack.
      case 'crit':p.crit=Math.min(.38,p.crit+.018);p.critDamage+=.030*Math.pow(.93,Math.max(0,level-10));break;
      case 'armor':p.armor=Math.min(.42,p.armor+.018);break;
      case 'dash':
        p.dashCooldown=p.character==='shadow'
          ?5
          :p.character==='guardian'
            ?Math.max(.35,p.dashCooldown*.92)
            :p.character==='cursedking'
              ?Math.max(.30,p.dashCooldown*.91)
            :Math.max(1.05,p.dashCooldown*.93);
        p.dashPower+=p.character==='shadow'?.075:p.character==='guardian'?.065:p.character==='cursedking'?.04:.045;
        if(p.character!=='shadow')p.dodge=Math.min(.12,p.dodge+.006);
        break;
      case 'orbit':p.orbit+=1;break;
      case 'aura':p.aura+=1;p.auraTimer=0;break;
      case 'axes':p.axes+=1;break;
      case 'shockRing':p.shockRing+=1;p.shockTimer=0;break;
      case 'explosion':p.explosion+=1;break;
      case 'lifesteal':p.lifesteal+=.12;break;
      case 'chain':p.chain+=1;break;
      case 'frost':p.frost+=1;break;
      case 'execute':p.execute+=1;break;
      case 'barrier':{const gain=p.character==='tank'?28:20;p.barrierMax+=gain;p.barrier=Math.min(p.barrierMax,p.barrier+gain);p.barrierRegen+=p.character==='tank'?1.6:1.1;break;}
      case 'rockets':p.rockets+=1;p.rocketTimer=.3;break;
      case 'soulHarvest':p.soulHarvest+=1;break;
      case 'thorns':p.thorns+=1;break;
      case 'immortal':p.immortalLevel+=1;p.reviveTimer=0;p.reviveCooldown*=.95;break;
      case 'omegaCore':p.omegaCore+=1;p.damageAmp*=1.045;p.skillPower*=1.025;break;
      case 'cooldown':p.cooldownReduction=Math.min(.24,p.cooldownReduction+.02);break;
      case 'overheal':p.overheal+=1;p.healingAmp*=1.02;break;
      case 'mastery':
        p.characterMastery+=1;
        if(p.character==='ship'){p.damageAmp*=1.035;if(level%3===0)p.lifesteal+=.12;if(level%5===0)p.chain+=1;}
        else if(p.character==='tank'){p.damageAmp*=1.025;p.maxHp+=14;p.hp+=14;p.armor=Math.min(.52,p.armor+.006);if(level%2===0)p.explosiveShots+=1;}
        else if(p.character==='shadow'){p.damageAmp*=1.028;p.speed*=1.01;if(level%3===0)p.markMastery+=1;}
        else if(p.character==='sorcerer'){p.skillPower*=1.025;p.maxMana+=5;p.mana=Math.min(p.maxMana,p.mana+10);p.maxHp+=3;p.hp+=3;p.barrierMax+=4;p.barrier+=4;p.manaRegen+=.08;}
        else if(p.character==='necromancer'){p.damageAmp*=1.02;p.armyDamageAmp*=1.025;p.armyHpAmp*=1.025;p.maxSoul+=5;p.soul=Math.min(p.maxSoul,p.soul+8);p.armyCap=necroArmyCap(p);}
        else if(p.character==='fighter'){p.damageAmp*=1.020;p.maxHp+=4;p.hp+=4;p.healingAmp*=1.008;p.neverGiveUp+=1;if(level%3===0){p.maxShieldLayers+=1;p.shieldLayers=p.maxShieldLayers;}}
        else if(p.character==='guardian'){p.damageAmp*=1.022;p.syncCap+=3;p.sync=Math.min(p.syncCap,p.sync+8);p.guardianScale+=.01;if(level%3===0)p.critDamage+=.08;}
        else if(p.character==='cursedking'){p.damageAmp*=1.008;p.maxCurseEnergy+=2;p.curseEnergy=Math.min(p.maxCurseEnergy,p.curseEnergy+7);p.critDamage+=.010;if(level%4===0)p.endlessSlashes+=1;}
        else if(p.character==='engineer'){p.damageAmp*=1.015;p.maxTechEnergy+=4;p.techEnergy=Math.min(p.maxTechEnergy,p.techEnergy+12);p.omegaProtocol+=level%3===0?1:0;p.barrierMax+=4;p.barrier+=4;}
        break;
      case 'blastCore':p.explosiveShots+=1;p.explosion+=level%2===0?1:0;break;
      case 'boss_reactor':p.damageAmp*=1.04;p.skillPower*=1.02;break;
      case 'boss_adaptation':p.maxHp*=1.045;p.hp=Math.min(p.maxHp,p.hp+p.maxHp*.09);p.armor=Math.min(.50,p.armor+.010);break;
      case 'boss_velocity':p.speed*=1.025;p.cooldownReduction=Math.min(.28,p.cooldownReduction+.012);break;
      // FASE 4 (wave 61+): build sudah selesai. Ascension berhenti jadi mesin damage
      // dan berubah jadi utility. xpGain di-cap keras — dulu 100 stack = 19x XP,
      // dan itu feedback loop yang merusak seluruh kurva progression.
      case 'ascension':{
        p.ascension+=1;
        const decay=Math.pow(.96,Math.max(0,level-10));
        p.damage*=1+.030*decay;
        p.speed*=1+.010*decay;
        p.maxHp*=1+.012*decay;
        p.hp=Math.min(p.maxHp,p.hp+p.maxHp*.08);
        p.xpGain=Math.min(1.85,p.xpGain*(1+.010*decay));
        p.skillPower*=1+.010*decay;
        p.crit=Math.min(.42,p.crit+.0025);
        p.cooldownReduction=Math.min(.34,(p.cooldownReduction||0)+.0035);
        if(level%10===0)p.pierce+=1;
        break;
      }
      case 'tankToughness':
        p.toughness=level;
        p.maxHp+=18+level*1.5;p.hp=Math.min(p.maxHp,p.hp+20+level*2);
        p.armor=Math.min(.78,p.armor+.012);
        p.damageCap=Math.max(.10,p.damageCap-.006);
        p.barrierMax+=14+level*1.2;
        p.barrier=Math.min(p.barrierMax+p.maxHp*.18,p.barrier+18+level*2);
        p.barrierRegen+=.55+level*.025;
        break;
      case 'bladeDiscipline':p.bladeDiscipline=level;p.bladeRange+=5;p.bladeArc+=.035;p.bladeDamage*=1.055;break;
      case 'shurikenTechnique':p.shurikenTechnique=level;p.shurikenDamage*=1.055;break;
      case 'markMastery':p.markMastery=level;break;
      case 'silentRecovery':p.silentRecovery=level;break;
      case 'afterimage':p.afterimage=level;break;
      case 'executionRhythm':p.executionRhythm=level;break;
      case 'sixEyes':p.sixEyes=level;p.manaRegen+=.22;p.maxMana+=3;p.mana=Math.min(p.maxMana,p.mana+8);triggerSixEyesFocus(.5);break;
      case 'infinityMastery':p.infinityMastery=level;p.maxMana+=8;p.mana+=8;p.barrierMax+=4;p.barrier+=4;p.armor=Math.min(.42,p.armor+.003);break;
      case 'cursedReservoir':p.cursedReservoir=level;p.maxMana+=18;p.mana+=18;p.manaRegen+=.28;p.barrierRegen+=.18;break;
      case 'reversalTechnique':p.reversalTechnique=level;break;
      case 'spatialCompression':p.spatialCompression=level;break;
      case 'convergence':p.convergence=level;break;
      case 'limitlessCycle':p.limitlessCycle=level;p.manaRegen+=.08;p.cooldownReduction=Math.min(.30,p.cooldownReduction+.0025);break;
      case 'limitlessBody':p.limitlessBody=level;p.maxHp+=4;p.hp+=4;p.barrierMax+=5;p.barrier+=5;p.damageCap=Math.max(.42,p.damageCap-.004);break;
      case 'necromancy':p.necromancy=level;p.armyDamageAmp*=1.018;p.armyHpAmp*=1.018;p.armyAttackSpeed*=1.007;p.maxSoul+=2;p.soul=Math.min(p.maxSoul,p.soul+4);break;
      case 'armyCapacity':p.armyCapacity=level;p.armyCap=necroArmyCap(p);p.armyHpAmp*=1.015;p.armyAttackSpeed*=1.006;break;
      case 'shadowEvolution':p.shadowEvolution=level;p.armyDamageAmp*=1.018;p.armyHpAmp*=1.015;break;
      case 'soulFurnace':p.soulFurnace=level;p.maxSoul+=12;p.soul=Math.min(p.maxSoul,p.soul+15);p.soulRegen+=.12;break;
      case 'graveWard':p.graveWard=level;p.armor=Math.min(.55,p.armor+.006);p.barrierMax+=5;p.barrier+=5;break;
      case 'monarchCommand':p.monarchCommand=level;p.armyDamageAmp*=1.022;p.armyAttackSpeed*=1.01;break;
      case 'blackFlashMastery':p.blackFlashMastery=level;p.damageAmp*=1.007;if(level%5===0)p.critDamage+=.08;break;
      case 'reinforcedShield':
        p.reinforcedShield=level;
        p.maxShieldLayers=Math.min(8,2+Math.floor((level+1)/3));
        p.shieldLayers=p.maxShieldLayers;
        p.shieldLayerRegen=Math.max(2.1,8*Math.pow(.955,effectiveRank(level)));
        p.maxHp+=2;p.hp=Math.min(p.maxHp,p.hp+4);
        break;
      case 'magneticCore':p.magneticCore=level;p.magnet+=22;p.skills.nova.cooldown=Math.max(5,20*Math.pow(.955,level));break;
      case 'jackpotFever':p.jackpotFever=level;p.healingAmp*=1.01;p.skills.overdrive.cooldown=Math.max(12,32*Math.pow(.97,level));break;
      case 'berserkerSpirit':p.berserkerSpirit=level;p.damageAmp*=1.01;p.speed*=1.004;break;
      case 'neverGiveUp':p.neverGiveUp=level;p.damageAmp*=1.007;p.healingAmp*=1.006;p.shieldLayerRegen=Math.max(1.1,p.shieldLayerRegen*.992);break;
      case 'barrageMastery':p.barrageMastery=level;p.damageAmp*=1.008;p.skills.nova.cooldown=Math.max(7,22*Math.pow(.965,level));break;
      case 'guardianDash':p.guardianDash=level;p.dashCooldown=Math.max(.32,2*Math.pow(.955,level));p.dashPower+=.035;break;
      case 'astralForce':p.astralForce=level;p.damageAmp*=1.007;p.critDamage+=.02;break;
      case 'synchronizationMastery':p.synchronizationMastery=level;p.syncCap=100+level*5;p.sync=Math.min(p.syncCap,p.sync+10);p.damageAmp*=1.01;break;
      case 'manifestation':p.manifestation=level;p.skills.overdrive.cooldown=Math.max(10,30*Math.pow(.968,level));p.damageAmp*=1.01;break;
      case 'endlessSlashes':p.endlessSlashes=level;p.damageAmp*=1.003;p.fireRate=Math.max(.34,p.fireRate*.998);break;
      case 'curseEnergyMastery':p.curseEnergyMastery=level;p.maxCurseEnergy+=4;p.curseEnergy=Math.min(p.maxCurseEnergy,p.curseEnergy+8);break;
      case 'divineFlameMastery':p.divineFlameMastery=level;p.skills.overdrive.cooldown=Math.max(11,17*Math.pow(.982,level));break;
      case 'shrineMastery':p.shrineMastery=level;p.shrineBaseCooldown=Math.max(70,104*Math.pow(.992,effectiveRank(level)));break;
      case 'kingsBody':p.kingsBody=level;p.maxHp+=5;p.hp=Math.min(p.maxHp,p.hp+5);p.armor=Math.min(.42,p.armor+.004);p.lifesteal+=.003;p.dashPower+=.010;break;
      case 'techReactor':p.techReactor=level;p.maxTechEnergy+=12;p.techEnergy=Math.min(p.maxTechEnergy,p.techEnergy+18);p.damageAmp*=1.008;break;
      case 'factoryExpansion':p.factoryExpansion=level;for(const t of p.turrets)t.tier=Math.max(t.tier,engineerTier('turret',p));break;
      case 'droneNetwork':p.droneNetwork=level;for(const d of p.drones)d.tier=Math.max(d.tier,engineerTier('drone',p));break;
      case 'heavyIndustry':p.heavyIndustry=level;if(p.vehicle){p.vehicle.maxHp*=1.12;p.vehicle.hp=Math.min(p.vehicle.maxHp,p.vehicle.hp+p.vehicle.maxHp*.25);}break;
      case 'satelliteArray':p.satelliteArray=level;for(const sat of p.satellites)sat.tier=Math.max(sat.tier,engineerTier('satellite',p));break;
      case 'quantumAI':p.quantumAI=level;p.damageAmp*=1.006;break;
      case 'nanoSwarm':p.nanoSwarm=level;p.barrierRegen+=.08;p.nanoForgeBaseCooldown=Math.max(12,p.nanoForgeBaseCooldown*.98);break;
      case 'hyperProduction':p.hyperProduction=level;p.cooldownReduction=Math.min(.42,p.cooldownReduction+.004);p.warFactoryBaseCooldown=Math.max(18,p.warFactoryBaseCooldown*.985);break;
      case 'omegaProtocol':p.omegaProtocol=level;p.damageAmp*=1.008;p.maxHp+=3;p.hp+=3;p.armor=Math.min(.48,p.armor+.0025);break;
    }
    if(p.character==='necromancer')syncNecroLegionToGlobalPower(true,.04);
    ui.upgradeScreen.classList.remove('active');
    game.currentUpgradeChoices = [];
    if (!options.auto) tone(620,.12,'triangle',.04,300);
    if (options.auto) return;
    if(game.autoUpgrade) drainAutoRewards();
    else if(game.pendingSkillRewards>0)openSkillReward();
    else if(game.pendingBossRewards>0)openBossReward();
    else if(game.pendingLevels>0)openUpgrade();
    else state='playing';
  }

  function update(dt) {
    if (!game) return;
    updateStars(dt);
    if (state !== 'playing') {
      updateParticles(dt);
      updateEffects(dt);
      return;
    }

    const p = game.player;
    game.time += dt;
    game.bossCooldown = Math.max(0, game.bossCooldown - dt);
    if (!game.boss) game.waveTime += dt;
    const swarmBefore = game.swarmTime || 0;
    game.swarmTime = Math.max(0, swarmBefore - dt);
    if (swarmBefore > 0 && game.swarmTime === 0) showToast('SWARM POTION BERAKHIR');
    // Durasi buff item. Semua meluruh di satu tempat supaya tidak ada timer yang
    // terlupa dan menggantung selamanya.
    p.itemPowerTime = Math.max(0, (p.itemPowerTime || 0) - dt);
    p.itemToughTime = Math.max(0, (p.itemToughTime || 0) - dt);
    p.itemLifestealTime = Math.max(0, (p.itemLifestealTime || 0) - dt);
    p.itemHasteTime = Math.max(0, (p.itemHasteTime || 0) - dt);
    p.shootTimer = Math.max(0, p.shootTimer - dt);
    p.invuln = Math.max(0, p.invuln - dt);
    p.dashTimer = Math.max(0, p.dashTimer - dt);
    p.dashDuration = Math.max(0, p.dashDuration - dt);
    p.sustainSuppressionTime=Math.max(0,(p.sustainSuppressionTime||0)-dt);
    p.fighterCombatTime=Math.max(0,(p.fighterCombatTime||0)-dt);
    p.hp = Math.min(p.maxHp, p.hp + p.regen * p.healingAmp * survivalHealingMultiplier(p) * dt);
    p.debuffSlowTimer = Math.max(0, p.debuffSlowTimer - dt);
    p.enemySlow = p.debuffSlowTimer > 0 ? p.debuffSlowAmount : 0;
    updatePlayerSkills(dt);
    updateShadowClones(dt);
    updateCorpses(dt);
    updateNecroArmy(dt);
    updateEngineerSystems(dt);
    updateFields(dt);

    // Boss Rush punya penjadwal sendiri dan TIDAK boleh lewat blok wave di bawah.
    // Blok itu dijaga `!game.boss` di dua tempat, jadi di mode yang selalu punya
    // boss hidup, wave-nya beku permanen di 1; sebaliknya saat boss sedang mati
    // nomornya justru melompat sendiri berbasis timer tanpa boss pernah muncul.
    if (bossRushActive()) {
      updateBossRush(dt);
    } else if (game.waveTime >= game.nextWave && !game.boss) {
      const previousChapter = chapterFor(game.wave).id;
      game.wave++;
      game.waveTime = 0;
      game.nextWave = Math.max(18, 30 - game.wave * 0.28);

      const chapter = chapterFor(game.wave);
      if (chapter.id !== previousChapter) enterChapter(chapter);
      else showToast(`WAVE ${game.wave} — THREAT MENINGKAT`);

      tone(260, 0.1, 'sawtooth', 0.035, 260);
      applyLateWaveAscension(game.wave);
      if (isBossWave(game.wave)) spawnBoss();
    }

    let dx = 0, dy = 0;
    if (joystick.active) {
      dx = joystick.x;
      dy = joystick.y;
    } else {
      dx = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
      dy = (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0);
    }
    const len = Math.hypot(dx, dy) || 1;
    dx /= len; dy /= len;
    const activeSpeed = p.character === 'ship' && p.overdriveTime > 0 ? 1.55 + p.skills.overdrive.level * .07
      : p.character === 'tank' && p.fortressTime > 0 ? 1.08
      : p.character === 'shadow' && p.ascensionTime > 0 ? 1.25 + p.skills.tempest.level * .05
      : p.character === 'fighter'
        ? (p.jackpotTime>0?1.18+(p.jackpotFever||0)*.006:1)*Math.min(1.55,fighterLowHpPower(p))
      : p.character === 'guardian'
        ? 1+guardianSyncRatio(p)*(.20+(p.synchronizationMastery||0)*.004)+(p.guardianManifestTime>0?.18:0)
      : p.character === 'engineer'
        ? (p.vehicleActive&&p.vehicle?1.28+p.vehicle.tier*.055:1)*(p.omegaIndustryTime>0?1.16:1)
      : p.character === 'cursedking' && p.worldChantTime>0 ? .42
      : 1;
    const currentSpeed = p.dashDuration > 0 ? 980 * p.dashPower : p.speed * activeSpeed * (1 - p.enemySlow);
    if (p.dashDuration > 0) {
      dx = Math.cos(p.dashAngle);
      dy = Math.sin(p.dashAngle);
      burst(p.x, p.y, p.overdriveTime > 0 ? '#ffcf66' : '#6ff6ff', 2, 55, 2);
    }
    const oldX = p.x, oldY = p.y;
    p.x = clamp(p.x + dx * currentSpeed * dt, WORLD.padding + p.r, WORLD.width - WORLD.padding - p.r);
    p.y = clamp(p.y + dy * currentSpeed * dt, WORLD.padding + p.r, WORLD.height - WORLD.padding - p.r);
    p.vx = dt > 0 ? (p.x - oldX) / dt : 0;
    p.vy = dt > 0 ? (p.y - oldY) / dt : 0;
    const activelyMoving=Math.hypot(p.vx,p.vy)>42||p.dashDuration>0;
    const nearbyThreat=game.enemies.some(e=>!e.dead&&distance(p.x,p.y,e.x,e.y)<620);
    if(nearbyThreat&&!activelyMoving)p.stationaryPressure=Math.min(1,(p.stationaryPressure||0)+dt/3.2);
    else p.stationaryPressure=Math.max(0,(p.stationaryPressure||0)-dt/1.4);
    p.breakerSpawnTimer=Math.max(0,(p.breakerSpawnTimer||0)-dt);
    // Boss Rush dikecualikan. Ini satu-satunya jalur kroco yang lolos dari gerbang
    // spawn utama: syaratnya `!game.boss`, yang justru TERPENUHI selama jeda 3,2
    // detik antar boss. Terukur bocor ~1 dari 8 run — satu breaker muncul di mode
    // yang janjinya "tidak ada musuh biasa" sama sekali.
    if(!bossRushActive()&&game.wave>=7&&p.stationaryPressure>.92&&p.breakerSpawnTimer<=0&&!game.boss){
      spawnEnemy('breaker');p.breakerSpawnTimer=10;showToast('SUSTAIN BREAKER MENDATANG · BERGERAK!');
    }
    if(p.character==='shadow'&&p.dashDuration>0){
      const dashSkill=Math.max(1,p.skills.nova.level||1);
      for(const e of game.enemies){
        if(e.dead||p.dashHits.has(e))continue;
        const hitWidth=p.r+e.r+34+dashSkill*2;
        if(pointSegmentDistance(e.x,e.y,oldX,oldY,p.x,p.y)>hitWidth)continue;
        p.dashHits.add(e);
        const bossMult=e.type==='boss'?.45:1;
        const dealt=damageEnemy(
          e,
          playerDamage((.38+dashSkill*.065+(p.level-1)*.005)*bossMult),
          e.x,e.y,
          {skill:true,shadowSkill:true,forceCrit:p.postDashTimer>0}
        );
        const knock=55+dashSkill*7;
        const ka=p.dashAngle;
        e.x+=Math.cos(ka)*knock*(e.type==='boss'?.18:1);
        e.y+=Math.sin(ka)*knock*(e.type==='boss'?.18:1);
        e.stunTimer=Math.max(e.stunTimer||0,.10+dashSkill*.012);
        p.hp=Math.min(p.maxHp,p.hp+Math.min(p.maxHp*.018,dealt*(.012+dashSkill*.001))*survivalHealingMultiplier(p));
      }
      for(let ci=p.shadowClones.length-1;ci>=0;ci--){
        const clone=p.shadowClones[ci];
        if(pointSegmentDistance(clone.x,clone.y,oldX,oldY,p.x,p.y)>clone.r+24)continue;
        detonateShadowRemnant(clone,Math.max(1,p.skills.singularity.level||1),1.35,'DASH DETONATION');
        p.shadowClones.splice(ci,1);
        const bonusShield=clamp(5+(p.skills.nova.level||1)*.75,5,20);
        p.barrierMax=Math.max(p.barrierMax,30);p.barrier=Math.min(p.barrierMax+20,p.barrier+bonusShield);
        gainShadowEnergy(8+(p.skills.nova.level||1),true);
      }
      if(p.shadowReturnCursor>=p.shadowClones.length)p.shadowReturnCursor=0;

      game.effects.push({
        type:'shadowTrail',x1:oldX,y1:oldY,x2:p.x,y2:p.y,
        color:'#050309',edgeColor:'#bb86ff',width:20,life:.28,maxLife:.28
      });
    }else if(p.character==='cursedking'&&p.dashDuration>0){
      for(const e of game.enemies){
        if(e.dead||p.dashHits.has(e))continue;
        const width=p.r+e.r+30+effectiveRank(p.kingsBody||0)*.7;
        if(pointSegmentDistance(e.x,e.y,oldX,oldY,p.x,p.y)>width)continue;
        p.dashHits.add(e);
        damageEnemy(e,playerDamage(.30+effectiveRank(p.kingsBody||0)*.008),e.x,e.y,{skill:true,noChain:true,noCrit:true});
        applyCurseMark(e,1);
        if(e.type!=='boss'){e.x+=Math.cos(p.dashAngle)*(34+effectiveRank(p.kingsBody||0));e.y+=Math.sin(p.dashAngle)*(34+effectiveRank(p.kingsBody||0));}
      }
      // Trail dash minimalis, mengikuti gaya dash Shadow tapi merah: satu garis
      // tipis sebagai jejak, ditambah satu bilah runcing kecil supaya tetap
      // terbaca sebagai tebasan dan bukan sekadar garis.
      game.effects.push({type:'shadowTrail',x1:oldX,y1:oldY,x2:p.x,y2:p.y,
        color:'#2a0409',edgeColor:'#ff3b52',width:13,life:.22,maxLife:.22});
      const ca=Math.atan2(p.y-oldY,p.x-oldX);
      addBladeEffect(
        oldX-Math.cos(ca)*26,oldY-Math.sin(ca)*26,
        p.x+Math.cos(ca)*46,p.y+Math.sin(ca)*46,
        '#ff3b52',13,.24,5
      );
    }else if((p.character==='fighter'||p.character==='guardian')&&p.dashDuration>0){
      for(const e of game.enemies){
        if(e.dead||p.dashHits.has(e))continue;
        const hitWidth=p.r+e.r+(p.character==='fighter'?34:30)+(p.guardianDash||0)*1.5;
        if(pointSegmentDistance(e.x,e.y,oldX,oldY,p.x,p.y)>hitWidth)continue;
        p.dashHits.add(e);
        if(p.character==='fighter'){
          const dealt=fighterStrikeEnemy(e,playerDamage(.82+(p.level-1)*.006),{
            skill:true,bonusChance:.10,knockback:82,stun:.20
          });
          areaDamage(e.x,e.y,82+(p.blackFlashMastery||0)*2,dealt*.34,{skill:true,noCrit:true,noChain:true,knockback:52});
          fighterHeal(Math.min(p.maxHp*.025,dealt*.018),false);
        }else{
          const dealt=damageEnemy(e,playerDamage(.86+(p.guardianDash||0)*.045),e.x,e.y,{
            skill:true,noChain:true,forceCrit:guardianSyncRatio(p)>=.999
          });
          const r=78+(p.guardianDash||0)*3+(p.astralForce||0)*2;
          areaDamage(e.x,e.y,r,dealt*.42,{skill:true,noCrit:true,noChain:true,knockback:72});
          e.stunTimer=Math.max(e.stunTimer||0,.18*(e.type==='boss'?.22:1));
          gainGuardianSync(10+(p.guardianDash||0)*.55);
          addRingEffect(e.x,e.y,r,'#63e7ff',.24,5);
        }
      }
      game.effects.push({
        type:'line',x1:oldX,y1:oldY,x2:p.x,y2:p.y,
        color:p.character==='fighter'?'#ff5577':'#63e7ff',
        width:p.character==='fighter'?12:9,life:.20,maxLife:.20
      });
    }
    updateGuardianPartner(dt);
    updateCamera(dt);
    updateExploration();

    // Shadow dulu selalu menembak otomatis (klausa `character==='shadow'`), itu yang
    // membuat klik kiri bebas dipakai dash. Sekarang Shadow ikut aturan yang sama:
    // klik kiri (atau auto-attack) untuk melempar shuriken.
    const wantsToShoot=
      p.autoAttack||
      pointer.down||
      (isTouch&&ui.mobileFire.dataset.held==='1');
    if(wantsToShoot)shoot();

    // Menaikkan plafon (enemyCapForWave) saja tidak cukup: yang menentukan berapa
    // musuh benar-benar ada di layar adalah laju spawn, bukan plafonnya — plafor
    // baru tercapai kalau player berhenti membunuh. Jadi throughput spawn ikut
    // dinaikkan sebanding DENSITY_SCALE: SPAWN_INTERVAL_SCALE memendekkan jeda,
    // SPAWN_BATCH_SCALE memperbesar rombongan, 1.5 x 1.5 = 2.25 = DENSITY_SCALE.
    const SPAWN_INTERVAL_SCALE = 1.5;
    // Swarm Potion: jeda spawn dipotong 2x SEKALIGUS plafon dinaikkan 2x
    // (di enemyCapForWave) — tanpa keduanya, plafon lama langsung tercapai dan
    // efeknya berhenti terasa setelah beberapa detik pertama.
    const swarm = (game.swarmTime || 0) > 0 ? SWARM_POTION_MULTIPLIER : 1;
    // spawnIntensity adalah PEMBAGI interval: makin besar, makin cepat spawn.
    // Jadi keringanan Necromancer dikalikan di sini — 0.30 berarti interval jadi
    // 3.3x lebih panjang, alias frekuensi tinggal 30%.
    const spawnIntensity = (game.wave <= 3 ? .88 : game.wave <= 6 ? .94 : 1)
      * SPAWN_INTERVAL_SCALE * swarm * necroEarlySpawnMultiplier(p);
    const spawnRate = Math.max(
      (game.wave > 32 ? 0.22 : 0.16) / SPAWN_INTERVAL_SCALE,
      ((1.20 - game.wave * 0.025) / game.diff.spawn) / spawnIntensity
    );
    game.spawnTimer -= dt;
    if (
      // "Tidak ada musuh biasa. Tidak ada farming." Ini gerbangnya, dan sengaja
      // dipasang di sini — satu-satunya tempat spawnEnemy() dipanggil untuk kroco.
      !bossRushActive() &&
      !game.bossMode &&
      game.bossCooldown <= 0 &&
      game.spawnTimer <= 0
    ) {
      const SPAWN_BATCH_SCALE = 1.5;
      let count = 1 + Math.floor(Math.max(0,game.wave-10) / 14);
      if (game.wave > 6 && Math.random() < Math.min(0.55, Math.max(0,game.wave-6) * 0.018)) count++;
      if (game.wave <= 10) count=Math.max(count,2);
      count = Math.ceil(count * SPAWN_BATCH_SCALE);
      const maxSpawnBatch = game.wave <= 10 ? 5 : game.wave > 32 ? 8 : 6;
      count = Math.min(maxSpawnBatch, count);
      for (let i = 0; i < count; i++) spawnEnemy();
      game.spawnTimer = spawnRate * rand(0.82, 1.22);
    }

    game.cleanupTimer -= dt;
    if (game.cleanupTimer <= 0) { cleanupLateGameEntities(); game.cleanupTimer = 1; }

    updateBullets(dt);
    updateEnemies(dt);
    updateOrbitals(dt);
    updateOrbs(dt);
    updatePickups(dt);
    updateHazards(dt);
    updateParticles(dt);
    updateEffects(dt);
    updateTexts(dt);
    updateHud();

    if (game.autoUpgrade) drainAutoRewards();
    else if (game.pendingSkillRewards > 0 && state === 'playing') openSkillReward();
    else if (game.pendingBossRewards > 0 && state === 'playing') openBossReward();
    else if (game.pendingLevels > 0 && state === 'playing') openUpgrade();
    shake = Math.max(0, shake - dt * 28);
    flash = Math.max(0, flash - dt);
  }

  function updateStars(dt) {
    if (!game) return;
    for (const s of game.stars) {
      s.y += s.speed * dt;
      if (s.y > vh + 3) { s.y = -3; s.x = Math.random() * vw; }
    }
  }

  function updateBullets(dt) {
    const p = game.player;
    for (let i = game.bullets.length - 1; i >= 0; i--) {
      const b = game.bullets[i];
      if (!b) { game.bullets.splice(i,1); continue; }
      if (!b.player && guardianTimeStopActive()) {
        b.timeFrozen = true;
        continue;
      }
      b.timeFrozen = false;
      const effectiveHoming = b.player ? b.homing * playerHomingFactor(p) : b.homing;
      if (effectiveHoming > 0) {
        if (b.player) {
          b.seekTimer = (b.seekTimer || 0) - dt;
          if (b.seekTimer <= 0 || !b.target || b.target.dead) {
            let target = null;
            let best = (b.homingRange || (260 + b.homing * 55)) * (.65 + playerHomingFactor(p) * .35);
            for (const enemy of game.enemies) {
              if (enemy.dead) continue;
              const d = distance(b.x, b.y, enemy.x, enemy.y);
              if (d < best) { best = d; target = enemy; }
            }
            b.target = target;
            b.seekTimer = 0.08;
          }
          if (b.target && !b.target.dead) {
            const desired = angleTo(b.x, b.y, b.target.x, b.target.y);
            const current = Math.atan2(b.vy, b.vx);
            let diff = ((desired - current + Math.PI * 3) % TAU) - Math.PI;
            const turn = Math.min(Math.abs(diff), dt * (1.4 + effectiveHoming * 0.9)) * Math.sign(diff);
            const a = current + turn;
            const speed = b.speed || Math.hypot(b.vx, b.vy);
            b.vx = Math.cos(a) * speed;
            b.vy = Math.sin(a) * speed;
          }
        } else {
          const desired = angleTo(b.x, b.y, p.x, p.y);
          const current = Math.atan2(b.vy, b.vx);
          let diff = ((desired - current + Math.PI * 3) % TAU) - Math.PI;
          const turn = Math.min(Math.abs(diff), dt * effectiveHoming) * Math.sign(diff);
          const a = current + turn;
          const speed = b.speed || Math.hypot(b.vx, b.vy);
          b.vx = Math.cos(a) * speed;
          b.vy = Math.sin(a) * speed;
        }
      }

      const prevBX=b.x, prevBY=b.y;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      if(b.purple && b.purpleLevel>=3){
        b.trailTimer=(b.trailTimer||0)-dt;
        if(b.trailTimer<=0){game.fields.push({type:'purpleTrail',x:b.x,y:b.y,r:(24+b.purpleLevel*2)*1.8,life:1.5,maxLife:1.5,tick:0,damage:b.damage*.075,color:'#a855f7'});b.trailTimer=.12;}
      }
      let remove = b.life <= 0 || b.x < -100 || b.x > WORLD.width + 100 || b.y < -100 || b.y > WORLD.height + 100;
      let exploded = false;

      if (b.player) {
        for (const e of game.enemies) {
          if (e.dead || b.hitIds?.has(e)) continue;
          if (distance(b.x, b.y, e.x, e.y) < b.r + e.r) {
            b.hitIds ||= new WeakSet();
            b.hitIds.add(e);
            if (b.shadowMark) applyShadowMark(e, b.shadowMark);
            if (b.azure) {
              // Blue sekarang menjadi anchor crowd-control:
              // target yang kena Blue menarik monster di sekitarnya ke arah target itu.
              // Ini membuat setup Blue → Red lebih enak dan tidak menarik musuh ke arah player.
              applyAzureCluster(e, b.x, b.y, p.skills?.singularity?.level || 1);
            }
            if (b.redAttack && e.azureTimer > 0) {
              if (p.convergence > 0) e.vulnerableTimer = 3 + p.convergence * .25;
              const redLevel=Math.max(1,p.skills.overdrive.level||1);
              const redClusterRadius=105+redLevel*25+Math.pow(redLevel,1.27)*9+p.spatialCompression*8;
              areaDamage(e.x, e.y, redClusterRadius, b.damage * (0.24 + p.spatialCompression * 0.012), { skill: true, noCrit: true, noChain: true, knockback: 12 });
              addRingEffect(e.x, e.y, redClusterRadius, '#ff4f6d', 0.22, 4);
            }
            if (b.purple && b.purpleLevel >= 4) e.vulnerableTimer = Math.max(e.vulnerableTimer || 0, 4);
            const bulletDamageDealt=damageEnemy(e,b.damage,b.x,b.y,{
              bullet:true,
              purple:b.purple,
              purpleMain:b.purpleMain,
              forceCrit:b.forceCrit,
              necroSource:b.necroSource,
              engineerSource:b.engineerSource
            });
            if(p.character==='engineer'&&b.engineerBasic&&bulletDamageDealt>0){
              p.constructionCharge=Math.min(100,p.constructionCharge+2.2);
              gainTechEnergy(.18,'PULSE HIT');
            }

            if(p.character==='ship'){
              // Setiap peluru Nova yang mengenai musuh mengurangi cooldown dash.
              p.dashTimer=Math.max(0,p.dashTimer-.05);
              if(b.novaDashShot&&bulletDamageDealt>0){
                const heal=Math.min(p.maxHp*.07,bulletDamageDealt*.045+p.maxHp*.012);
                p.hp=Math.min(p.maxHp,p.hp+heal);
              }
            }
            if(p.character==='sorcerer'&&b.azure&&bulletDamageDealt>0){
              p.mana=Math.min(p.maxMana,p.mana+.65+p.sixEyes*.08+p.spatialCompression*.05);
              grantSorcererGuard(.8+p.spatialCompression*.12,false);
            }
            if (p.character==='sorcerer'&&b.redAttack&&bulletDamageDealt>0) {
              const redLevel=Math.max(1,p.skills.overdrive.level||1);
              const active=p.redModeTime>0;
              // Setiap projectile Red yang benar-benar mengenai target selalu memulihkan HP.
              // Ada minimum heal berbasis max HP agar efek sustain tetap terasa pada musuh tebal maupun tipis.
              const minimumHeal=p.maxHp*((active?.018:.008)+redLevel*.0008+p.reversalTechnique*.0005);
              const instantHeal=Math.min(
                p.maxHp*(active?.12:.055),
                Math.max(minimumHeal,bulletDamageDealt*((active?.075:.036)+redLevel*.0065+p.reversalTechnique*.0055))
              );
              p.hp=Math.min(p.maxHp,p.hp+instantHeal);
              p.mana=Math.min(p.maxMana,p.mana+(active?2.2:1.1)+redLevel*.18+p.reversalTechnique*.12);
              grantSorcererGuard(instantHeal*(active?.85:.42)+1+p.reversalTechnique*.22,false);
              if(p.redRecoveryCap>0)p.redRecovery=Math.min(p.redRecoveryCap,p.redRecovery+bulletDamageDealt*(.032+redLevel*.004));
            }
            if (b.shadowProjectile && b.split > 0) {
              b.split = 0;
              for (const off of [-.28,.28]) {
                const ca=Math.atan2(b.vy,b.vx)+off;
                game.bullets.push({...b,x:b.x,y:b.y,vx:Math.cos(ca)*b.speed,vy:Math.sin(ca)*b.speed,life:b.life*.72,damage:b.damage*.62,hitIds:new WeakSet(),bounce:0});
              }
            }
            if (b.shadowProjectile && b.bounce > 0) {
              let next=null,best=230;
              for(const other of game.enemies){if(other.dead||other===e||b.hitIds?.has(other))continue;const dd=distance(b.x,b.y,other.x,other.y);if(dd<best){best=dd;next=other;}}
              if(next){const na=angleTo(b.x,b.y,next.x,next.y);b.vx=Math.cos(na)*b.speed;b.vy=Math.sin(na)*b.speed;b.bounce--;continue;}
            }
            // DIVINE FLAME: projectile api meledak saat mengenai musuh, membakar
            // target di sekitarnya, lalu meninggalkan area api yang terus
            // membakar dan memperlambat.
            if (b.divineFlame) {
              detonateDivineFlame(b);
              exploded = true;
              remove = true;
              break;
            }
            if (b.explosive) {
              areaDamage(b.x,b.y,b.explosive,b.damage*.72,{noCrit:true,skill:true});
              if(p.character==='tank')tankExplosionRecovery(b.damage,b.explosive,1);
              addRingEffect(b.x, b.y, b.explosive, b.color, 0.32, 6);
              burst(b.x, b.y, b.color, 24, 260, 4);
              shake = Math.max(shake, 6);
              exploded = true;
              remove = true;
              break;
            }
            if (b.pierce > 0) b.pierce--;
            else { remove = true; break; }
          }
        }
      } else {
        // True Infinity menghentikan projectile pada batas ruang, bukan sesudah mengenai HP.
        if(p.character==='sorcerer'&&p.infinityActive&&!sorcererInDomain()){
          const level=Math.max(1,p.skills.nova.level||1);
          const radius=infinityRadius(p);
          if(distance(b.x,b.y,p.x,p.y)<radius+b.r){
            const cost=(b.bossProjectile?2.6:.72)*Math.max(.24,Math.pow(.981,p.infinityMastery||0))*(p.infinityOverloadTime>0?2:1)*sorcererWaveManaMultiplier()*infinityPressureCostMultiplier();
            if(p.mana>=cost){
              p.mana-=cost;
              p.infinityContactTime=.55;
              const reflect=!b.bossProjectile&&(level>=6||p.infinityMastery>=12)&&Math.random()<Math.min(.48,.10+level*.035+p.infinityMastery*.006);
              if(reflect){
                b.player=true;b.vx*=-1.35;b.vy*=-1.35;b.speed=Math.hypot(b.vx,b.vy);
                b.damage=playerDamage(.42+level*.055);b.color='#c8ddff';b.homing=2.6;b.homingRange=760;b.life=Math.max(b.life,1.4);
                addRingEffect(b.x,b.y,24,'#c8ddff',.18,3);
                continue;
              }
              burst(b.x,b.y,'#9ec8ff',6,105,2);addRingEffect(b.x,b.y,20,'#9ec8ff',.16,2);
              p.sixEyesCharge=(p.sixEyesCharge||0)+.35;
              game.bullets.splice(i,1);
              continue;
            }
          }
        }
        let blockedByRemnant=false;
        if(!b.bossProjectile&&p.character==='shadow'&&Math.max(0,p.skills.nova.level||0)>=1&&p.shadowClones?.length){
          for(const clone of p.shadowClones){
            if(distance(b.x,b.y,clone.x,clone.y)>=b.r+15)continue;
            blockedByRemnant=true;
            clone.flash=.32;
            addRingEffect(clone.x,clone.y,34,'#9c6bc7',.22,3);
            burst(clone.x,clone.y,'#79538f',7,110,2);
            if((p.skills.nova.level||0)>=8&&Math.random()<Math.min(.68,.20+(p.skills.nova.level||0)*.025)){
              b.player=true;
              b.vx*=-1.25;b.vy*=-1.25;b.speed=Math.hypot(b.vx,b.vy);
              b.damage=playerDamage(.18+(p.skills.nova.level||0)*.018);
              b.color='#d9b8ff';b.homing=2.4;b.homingRange=620;
              b.life=Math.max(b.life,1.2);
              remove=false;
            }else remove=true;
            break;
          }
        }
        let blockedByArmy=false;
        if(!blockedByRemnant&&p.character==='necromancer'&&p.necroArmy?.length){
          let blocker=null,best=Infinity;
          for(const ally of p.necroArmy){
            if(ally.dead)continue;
            const intercept=ally.r+b.r+(p.armyMode==='guard'?5+(p.graveWard||0)*.7:0);
            const d=distance(b.x,b.y,ally.x,ally.y);
            if(d<intercept&&d<best){best=d;blocker=ally;}
          }
          if(blocker){
            damageNecroAlly(blocker,b.damage*(b.bossProjectile?1:.72));
            blocker.hit=.16;blockedByArmy=true;remove=true;
            burst(b.x,b.y,blocker.color,7,110,2);addRingEffect(blocker.x,blocker.y,blocker.r+10,blocker.color,.16,2);
          }
        }
        let blockedByEngineer=false;
        if(!blockedByRemnant&&!blockedByArmy&&p.character==='engineer'){
          const assets=[...(p.turrets||[]),...(p.warFactories||[])];
          if(p.nanoCore)assets.push(p.nanoCore);
          if(p.vehicle&&!p.vehicleActive)assets.push(p.vehicle);
          for(const asset of assets){
            if(!asset||asset.dead)continue;
            if(distance(b.x,b.y,asset.x,asset.y)<b.r+(asset.r||16)){
              damageEngineerAsset(asset,b.damage*(b.bossProjectile?1:.82),b.enemySource||null);
              burst(b.x,b.y,'#62e8ff',6,105,2);blockedByEngineer=true;remove=true;break;
            }
          }
        }
        if(!blockedByRemnant&&!blockedByArmy&&!blockedByEngineer&&distance(b.x, b.y, p.x, p.y) < b.r + p.r) {
        damagePlayer(b.damage,{type:'projectile',projectile:true,bossProjectile:!!b.bossProjectile,x:b.x,y:b.y,r:b.r,enemySource:b.enemySource});
        if (b.slow) {
          p.debuffSlowTimer = Math.max(p.debuffSlowTimer, 1.4 + b.slow * 1.5);
          p.debuffSlowAmount = Math.max(p.debuffSlowAmount, Math.min(0.5, b.slow));
        }
        if (b.explosive) {
          addRingEffect(b.x, b.y, b.explosive, b.color, 0.3, 5);
          if (distance(b.x, b.y, p.x, p.y) < b.explosive) damagePlayer(b.damage * 0.45,{type:'explosion',area:true,bossProjectile:!!b.bossProjectile,x:b.x,y:b.y,r:b.explosive,enemySource:b.enemySource});
          exploded = true;
        }
        remove = true;
        }
      }

      if (remove && b.explosive && !exploded && b.player) {
        areaDamage(b.x,b.y,b.explosive,b.damage*.55,{noCrit:true,skill:true});
        if(p.character==='tank')tankExplosionRecovery(b.damage,b.explosive,.72);
        addRingEffect(b.x, b.y, b.explosive, b.color, 0.3, 5);
      }
      if(remove && b.purple && !b.endBurst){
        b.endBurst=true;
        const level=b.purpleLevel||1;
        const r=b.purpleMain ? Math.min(1250,460+level*72) : Math.min(520,190+level*30);
        purpleAnnihilationBurst(
          b.x,b.y,r,
          b.damage*(b.purpleMain?2.25:.72),
          level,
          !!b.purpleMain
        );
      }
      if (remove) game.bullets.splice(i, 1);
    }
    if (game.bullets.length > 1800) game.bullets.splice(0, game.bullets.length - 1800);
  }

  function updateEnemies(dt) {
    const p = game.player;
    for (let i = game.enemies.length - 1; i >= 0; i--) {
      const e = game.enemies[i];
      if (e.dead) { game.enemies.splice(i, 1); continue; }
      e.hit = Math.max(0, e.hit - dt);
      e.contactTimer = Math.max(0, (e.contactTimer || 0) - dt);
      e.orbitHit = Math.max(0, (e.orbitHit || 0) - dt);
      e.axeHit = Math.max(0, (e.axeHit || 0) - dt);
      e.slowTimer = Math.max(0, (e.slowTimer || 0) - dt);
      e.dismantleGridTimer = Math.max(0, (e.dismantleGridTimer || 0) - dt);
      e.exposedTimer = Math.max(0, (e.exposedTimer || 0) - dt);
      e.azureTimer = Math.max(0, (e.azureTimer || 0) - dt);
      e.vulnerableTimer = Math.max(0, (e.vulnerableTimer || 0) - dt);
      e.eclipseDetonateCd = Math.max(0, (e.eclipseDetonateCd || 0) - dt);
      e.domainFrozen = Math.max(0, (e.domainFrozen || 0) - dt);
      e.stunTimer=Math.max(0,(e.stunTimer||0)-dt);
      e.novaSingularityTimer=Math.max(0,(e.novaSingularityTimer||0)-dt);
      e.shadowPoisonTimer=Math.max(0,(e.shadowPoisonTimer||0)-dt);
      if(e.shadowPoisonTimer>0&&e.shadowPoisonDps>0){
        e.hp-=e.shadowPoisonDps*dt;
        if(Math.random()<dt*2)floatingText(e.x,e.y-e.r-8,`-${e.shadowPoisonDps.toFixed(1)} POISON`,'#9cff8a',10);
        if(e.hp<=0&&!e.dead){killEnemy(e);continue;}
      }
      // BURN — DoT Divine Flame. Sebelumnya "burn" di game ini cuma zona api;
      // tidak ada status yang menempel di musuh. Sekarang musuh benar-benar
      // terbakar dan terus kehilangan HP walau sudah keluar dari areanya.
      e.burnTimer=Math.max(0,(e.burnTimer||0)-dt);
      if(e.burnTimer>0&&e.burnDps>0){
        e.hp-=e.burnDps*dt;
        if(Math.random()<dt*2.2)floatingText(e.x,e.y-e.r-8,`-${e.burnDps.toFixed(1)} BURN`,'#ff8a3d',10);
        if(e.hp<=0&&!e.dead){killEnemy(e);continue;}
      }else if(e.burnTimer<=0)e.burnDps=0;
      if(guardianTimeStopActive()&&e.type!=='boss'){
        e.timeFrozen=true;
        e.domainFrozen=Math.max(e.domainFrozen||0,.16);
        continue;
      }
      e.timeFrozen=false;
      if (e.slowTimer <= 0) e.slowAmount = 0;
      if (e.regen) e.hp = Math.min(e.maxHp, e.hp + e.regen * dt);
      if (e.phaseMutation) {
        e.phaseMutationTimer -= dt;
        if (e.phaseMutationTimer <= 0) {
          e.phaseActive = !e.phaseActive;
          e.phaseMutationTimer = e.phaseActive ? 0.65 : rand(1.6, 3.1);
        }
      }
      e.tauntTimer=Math.max(0,(e.tauntTimer||0)-dt);
      if(e.tauntTimer<=0)e.tauntClone=null;
      const tauntClone=e.type!=='boss'&&e.tauntClone&&game.player.shadowClones?.includes(e.tauntClone)?e.tauntClone:null;
      const engineerTarget=!tauntClone&&e.type!=='boss'?nearestEngineerDefenseTarget(e.x,e.y,520):null;
      // Wave 1-25: Legion jadi sasaran lebih dulu, jadi pasukan benar-benar
      // berfungsi sebagai tameng dan bukan sekadar penonton di belakang player.
      const legionTarget=!tauntClone&&!engineerTarget&&e.type!=='boss'
        ?nearestLegionTarget(e.x,e.y):null;
      const blocker=tauntClone||engineerTarget||legionTarget;
      const targetX=tauntClone?tauntClone.x:engineerTarget?engineerTarget.x:legionTarget?legionTarget.x:p.x;
      const targetY=tauntClone?tauntClone.y:engineerTarget?engineerTarget.y:legionTarget?legionTarget.y:p.y;
      const targetVx=blocker?0:p.vx;
      const targetVy=blocker?0:p.vy;
      const targetR=tauntClone?14:engineerTarget?(engineerTarget.r||18):legionTarget?(legionTarget.r||14):p.r;
      const a = angleTo(e.x, e.y, targetX, targetY);
      const d = distance(e.x, e.y, targetX, targetY);
      const slowFactor = 1 - clamp(e.slowAmount || 0, 0, e.type === 'boss' ? 0.25 : 0.68);
      const speed = e.speed * slowFactor;

      if(e.stunTimer>0){
        // Stun menghentikan pergerakan dan kemampuan. Boss mendapat durasi lebih pendek.
      }else if (e.domainFrozen > 0 && e.type !== 'boss') {
        // Infinite Void: musuh biasa berhenti total tetapi timer visual tetap berjalan.
      } else if (e.type === 'boss') {
        updateBoss(e, dt, p);
      } else if (e.charger) {
        e.abilityTimer -= dt;
        if ((e.chargeWindup || 0) > 0) {
          e.chargeWindup -= dt;
          if (Math.random() < 0.18) addLineEffect(e.x, e.y, e.x + Math.cos(e.chargeAngle) * 390, e.y + Math.sin(e.chargeAngle) * 390, '#ff7d66', 2, 0.1);
          if (e.chargeWindup <= 0) e.chargeTime = 0.55 + e.abilityTier * 0.025;
        } else if ((e.chargeTime || 0) > 0) {
          e.chargeTime -= dt;
          e.x += Math.cos(e.chargeAngle) * (520 + e.abilityTier * 24) * slowFactor * dt;
          e.y += Math.sin(e.chargeAngle) * (520 + e.abilityTier * 24) * slowFactor * dt;
          if (distance(e.x, e.y, targetX, targetY) < e.r + targetR + 10 && e.contactTimer <= 0) {
            if(tauntClone){
              tauntClone.flash=.34;
              damageEnemy(e,playerDamage(.10+Math.max(1,p.skills.nova.level||1)*.018),e.x,e.y,{skill:true,shadowSkill:true,noCrit:true,noChain:true});
              applyShadowMark(e,1);
            }else if(engineerTarget) damageEngineerAsset(engineerTarget,e.damage*1.3,e);
            else if(legionTarget) damageNecroAlly(legionTarget,e.damage*1.3);
            else damagePlayer(e.damage * 1.3, e);
            e.contactTimer = 0.78;
          }
        } else {
          e.x += Math.cos(a) * speed * dt;
          e.y += Math.sin(a) * speed * dt;
          if (e.abilityTimer <= 0 && d < 700) {
            e.chargeAngle = angleTo(e.x, e.y, targetX + targetVx * 0.18, targetY + targetVy * 0.18);
            e.chargeWindup = Math.max(0.48, 0.78 - e.abilityTier * 0.035);
            e.abilityTimer = rand(4.0, 6.0) / (1 + e.abilityTier * 0.06);
          }
        }
      } else if (e.bomber) {
        e.x += Math.cos(a) * speed * dt;
        e.y += Math.sin(a) * speed * dt;
        if (d < 82) {
          if(tauntClone){tauntClone.flash=.35;areaDamage(tauntClone.x,tauntClone.y,76,playerDamage(.14+Math.max(1,p.skills.nova.level||1)*.018),{skill:true,shadowSkill:true});}
          else if(engineerTarget)damageEngineerAsset(engineerTarget,e.damage*1.18,e);
          else if(legionTarget)damageNecroAlly(legionTarget,e.damage*1.18);
          else damagePlayer(e.damage * 1.18, e);
          e.volatile = true;
          e.hp = 0;
          killEnemy(e);
          continue;
        }
      } else if (e.breaker) {
        e.abilityTimer-=dt;
        const strafe=a+(e.flankDir||1)*Math.PI/2;
        const approach=d>175?1:d<105?-.35:.18;
        e.x+=(Math.cos(a)*approach+Math.cos(strafe)*.45)*speed*dt;
        e.y+=(Math.sin(a)*approach+Math.sin(strafe)*.45)*speed*dt;
        if(e.abilityTimer<=0&&d<310){
          e.x+=Math.cos(a)*Math.max(0,Math.min(95,d-70));e.y+=Math.sin(a)*Math.max(0,Math.min(95,d-70));
          e.abilityTimer=rand(3.8,5.4);addLineEffect(e.x,e.y,targetX,targetY,'#ffd15c',2,.18);
        }
      } else if (e.flanker) {
        e.abilityTimer -= dt;
        const tangent = a + e.flankDir * Math.PI / 2;
        const approach = d > 250 ? 0.82 : d < 125 ? -0.36 : 0.18;
        e.x += (Math.cos(a) * approach + Math.cos(tangent) * 0.92) * speed * dt;
        e.y += (Math.sin(a) * approach + Math.sin(tangent) * 0.92) * speed * dt;
        if (e.abilityTimer <= 0 && d < 330) {
          const dive = angleTo(e.x, e.y, targetX + targetVx * 0.15, targetY + targetVy * 0.15);
          e.x += Math.cos(dive) * (55 + e.abilityTier * 10);
          e.y += Math.sin(dive) * (55 + e.abilityTier * 10);
          e.abilityTimer = rand(2.4, 4.0) / (1 + e.abilityTier * 0.05);
        }
      } else if (e.ranged) {
        e.shootTimer -= dt;
        e.abilityTimer -= dt;
        const desired = e.sniper ? 450 : e.summoner ? 320 : e.trapper ? 330 : 255;
        if (d > desired + 55) { e.x += Math.cos(a) * speed * dt; e.y += Math.sin(a) * speed * dt; }
        else if (d < desired - 70) { e.x -= Math.cos(a) * speed * dt; e.y -= Math.sin(a) * speed * dt; }
        const orbitDir = Math.sin((e.angle || 0) + e.x * 0.001) > 0 ? 1 : -1;
        e.angle += dt * (e.sniper ? 0.75 : 1.35);
        e.x += Math.cos(a + orbitDir * Math.PI / 2) * (12 + e.abilityTier * 1.5) * dt;
        e.y += Math.sin(a + orbitDir * Math.PI / 2) * (12 + e.abilityTier * 1.5) * dt;

        if (e.sniper && e.shootTimer <= 0 && d < 800) {
          const leadA = angleTo(e.x, e.y, targetX + targetVx * 0.32, targetY + targetVy * 0.32);
          addLineEffect(e.x, e.y, targetX + targetVx * 0.32, targetY + targetVy * 0.32, '#72b7ff', 2, 0.28);
          enemyShoot(e, 1, 0, { angle: leadA, speed: 555 + e.abilityTier * 15, damage: e.damage * 1.16, r: 5, color: '#a7d4ff' });
          e.shootTimer = rand(2.1, 3.0) / (1 + e.abilityTier * 0.04);
        } else if (e.shardcaster && e.shootTimer <= 0 && d < 620) {
          const leadA = angleTo(e.x, e.y, targetX + targetVx * 0.18, targetY + targetVy * 0.18);
          enemyShoot(e, 3 + Math.floor(e.abilityTier / 3), 0.16, { angle: leadA, speed: 245, damage: e.damage * 0.68, slow: 0.20 + e.abilityTier * 0.015, color: '#b7a6ff' });
          e.shootTimer = rand(1.8, 2.6) / (1 + e.abilityTier * 0.04);
        } else if (!e.sniper && !e.trapper && e.shootTimer <= 0 && d < 580) {
          const leadA = angleTo(e.x, e.y, targetX + targetVx * 0.12, targetY + targetVy * 0.12);
          enemyShoot(e, e.summoner ? 3 : 1, e.summoner ? 0.18 : 0.1, { angle: leadA, speed: e.summoner ? 215 : 255, color: e.color });
          e.shootTimer = (e.summoner ? rand(2.4, 3.4) : rand(1.4, 2.2)) / (1 + e.abilityTier * 0.04);
        }
        if (e.trapper && e.abilityTimer <= 0) {
          game.fields.push({
            type: 'slow', x: clamp(targetX + targetVx * 0.35, 80, WORLD.width - 80), y: clamp(targetY + targetVy * 0.35, 80, WORLD.height - 80),
            r: 82 + e.abilityTier * 7, life: 3.2, maxLife: 3.2, damage: e.damage * 0.15,
            slow: Math.min(0.48, 0.24 + e.abilityTier * 0.025), tick: 0, color: '#ff72ba'
          });
          e.abilityTimer = rand(4.2, 6.0) / (1 + e.abilityTier * 0.05);
        }
        if (e.summoner && e.abilityTimer <= 0) {
          const summons = Math.min(4, 1 + Math.floor(game.wave / 14));
          for (let n = 0; n < summons; n++) {
            spawnEnemy('minion');
            const minion = game.enemies[game.enemies.length - 1];
            if (minion && minion !== e) {
              minion.x = clamp(e.x + rand(-55, 55), 60, WORLD.width - 60);
              minion.y = clamp(e.y + rand(-55, 55), 60, WORLD.height - 60);
            }
          }
          addRingEffect(e.x, e.y, 80, e.color, 0.5, 5);
          e.abilityTimer = rand(6.5, 9) / (1 + e.abilityTier * 0.04);
        }
      } else if (e.warden) {
        e.abilityTimer -= dt;
        e.x += Math.cos(a) * speed * dt;
        e.y += Math.sin(a) * speed * dt;
        if (e.abilityTimer <= 0) {
          for (const ally of game.enemies) {
            if (ally.dead || ally.type === 'boss' || distance(e.x, e.y, ally.x, ally.y) > 230) continue;
            const shield = ally.maxHp * Math.min(0.32, 0.17 + e.abilityTier * 0.018);
            ally.barrierMax = Math.max(ally.barrierMax || 0, shield);
            ally.barrier = Math.min(ally.barrierMax, (ally.barrier || 0) + shield);
          }
          addRingEffect(e.x, e.y, 230, '#d89cff', 0.65, 6);
          e.abilityTimer = rand(5, 7.2) / (1 + e.abilityTier * 0.05);
        }
      } else if (e.phantom) {
        e.abilityTimer -= dt;
        e.x += Math.cos(a) * speed * dt;
        e.y += Math.sin(a) * speed * dt;
        if (e.abilityTimer <= 0) {
          const ta = Math.random() * TAU;
          const minD = e.blinkstalker ? 100 : 145;
          const maxD = e.blinkstalker ? 245 : 320;
          e.x = clamp(targetX + Math.cos(ta) * rand(minD, maxD), 60, WORLD.width - 60);
          e.y = clamp(targetY + Math.sin(ta) * rand(minD, maxD), 60, WORLD.height - 60);
          addRingEffect(e.x, e.y, 48, e.color, 0.3, 4);
          e.abilityTimer = rand(e.blinkstalker ? 2.0 : 2.8, e.blinkstalker ? 3.2 : 4.3) / (1 + e.abilityTier * 0.04);
        }
      } else if (e.brute) {
        e.abilityTimer -= dt;
        e.x += Math.cos(a) * speed * dt;
        e.y += Math.sin(a) * speed * dt;
        if (e.abilityTimer <= 0 && d < 230) {
          game.hazards.push({ x: targetX + targetVx * 0.12, y: targetY + targetVy * 0.12, r: 10, maxR: 105 + e.abilityTier * 8, life: 0.95, damage: e.damage * 0.72, triggered: false, color: e.color });
          e.abilityTimer = rand(3.6, 5.2) / (1 + e.abilityTier * 0.05);
        }
      } else {
        e.x += Math.cos(a) * speed * dt;
        e.y += Math.sin(a) * speed * dt;
      }

      if (e.frostTouch) {
        e.abilityTimer -= dt;
        if (e.abilityTimer <= 0 && d < 210) {
          game.fields.push({ type: 'slow', x: targetX + targetVx * 0.18, y: targetY + targetVy * 0.18, r: 68 + e.abilityTier * 6, life: 2.4, maxLife: 2.4, damage: e.damage * 0.10, slow: Math.min(0.42, 0.20 + e.abilityTier * 0.025), tick: 0, color: '#9fdcff' });
          e.abilityTimer = rand(3.8, 5.4) / (1 + e.abilityTier * 0.05);
        }
      }

      e.x = clamp(e.x, WORLD.padding + e.r, WORLD.width - WORLD.padding - e.r);
      e.y = clamp(e.y, WORLD.padding + e.r, WORLD.height - WORLD.padding - e.r);

      if (e.domainFrozen <= 0 && distance(e.x, e.y, targetX, targetY) < e.r + targetR && e.contactTimer <= 0) {
        if (tauntClone) {
          const qLevel=Math.max(1,p.skills.nova.level||1);
          damageEnemy(e,playerDamage(.06+qLevel*.012),e.x,e.y,{skill:true,shadowSkill:true,noCrit:true,noChain:true});
          applyShadowMark(e,1);
          tauntClone.flash=.25;
          e.contactTimer=.55;
          e.x-=Math.cos(a)*(18+qLevel);
          e.y-=Math.sin(a)*(18+qLevel);
        } else if (engineerTarget) {
          damageEngineerAsset(engineerTarget,e.damage,e);
          e.contactTimer = Math.max(0.48, 0.76 - e.abilityTier * 0.018);
          e.x -= Math.cos(a) * 15;
          e.y -= Math.sin(a) * 15;
        } else if (legionTarget) {
          damageNecroAlly(legionTarget,e.damage);
          e.contactTimer = Math.max(0.48, 0.76 - e.abilityTier * 0.018);
          e.x -= Math.cos(a) * 15;
          e.y -= Math.sin(a) * 15;
        } else {
          if(e.breaker)applyBreakerPressure(e);
          damagePlayer(e.damage, e);
          if (e.frostTouch) {
            p.debuffSlowTimer = Math.max(p.debuffSlowTimer, 1.8);
            p.debuffSlowAmount = Math.max(p.debuffSlowAmount, 0.22 + Math.min(0.14, e.abilityTier * 0.015));
          }
          if (e.leech || e.vampiric) e.hp = Math.min(e.maxHp, e.hp + e.damage * (e.leech ? 3.0 : 2.0));
          e.contactTimer = Math.max(0.48, 0.76 - e.abilityTier * 0.018);
          e.x -= Math.cos(a) * 15;
          e.y -= Math.sin(a) * 15;
        }
      }
    }
  }

  function updateOrbitals(dt) {
    const p = game.player;
    if (p.orbit > 0) {
      const now = game.time * (1.9 + p.orbit * 0.035);
      for (let i = 0; i < p.orbit; i++) {
        const a = now + (i / p.orbit) * TAU;
        const x = p.x + Math.cos(a) * (54 + p.orbit * 4);
        const y = p.y + Math.sin(a) * (54 + p.orbit * 4);
        for (const e of game.enemies) {
          if (e.dead) continue;
          if ((e.orbitHit || 0) <= 0 && distance(x, y, e.x, e.y) < 10 + e.r) {
            damageEnemy(e, playerDamage(0.23 + p.orbit * 0.045), x, y, { noChain: false, skill: true });
            e.orbitHit = Math.max(0.18, 0.42 - p.orbit * 0.025);
          }
        }
      }
    }
    if (p.axes > 0) {
      const count = Math.min(5, 1 + Math.floor((p.axes - 1) / 2));
      const radius = 74 + p.axes * 5 + (p.character === 'tank' ? 10 : 0);
      const now = -game.time * (1.45 + p.axes * 0.055);
      for (let i = 0; i < count; i++) {
        const a = now + (i / count) * TAU;
        const x = p.x + Math.cos(a) * radius;
        const y = p.y + Math.sin(a) * radius;
        for (const e of game.enemies) {
          if (e.dead) continue;
          if ((e.axeHit || 0) <= 0 && distance(x, y, e.x, e.y) < 16 + e.r) {
            damageEnemy(e, playerDamage(0.28 + p.axes * 0.055), x, y, { noChain: false, skill: true });
            e.axeHit = Math.max(0.18, 0.36 - p.axes * 0.014);
          }
        }
      }
    }
  }

  function updateOrbs(dt) {
    const p = game.player;
    for (let i = game.orbs.length - 1; i >= 0; i--) {
      const o = game.orbs[i];
      o.life -= dt;
      o.x += o.vx * dt;
      o.y += o.vy * dt;
      o.vx *= Math.pow(0.1, dt);
      o.vy *= Math.pow(0.1, dt);
      const d = distance(o.x, o.y, p.x, p.y);
      const lateMagnet = lateWaveCount() * 16;
      if(d<p.magnet+lateMagnet||p.orbMagnetTime>0){
        const a=angleTo(o.x,o.y,p.x,p.y);
        const pull=p.orbMagnetTime>0
          ?900+Math.min(1400,d*2.4)
          :220+Math.max(0,p.magnet+lateMagnet-d)*6;
        o.x+=Math.cos(a)*pull*dt;
        o.y+=Math.sin(a)*pull*dt;
      }
      if (d < p.r + o.r + 5) {
        gainXp(o.value);
        game.orbs.splice(i, 1);
      } else if (o.life <= 0) {
        if (game.wave > 26) gainXp(o.value);
        game.orbs.splice(i, 1);
      }
    }
  }

  function updatePickups(dt) {
    const p = game.player;
    for (let i = game.pickups.length - 1; i >= 0; i--) {
      const item = game.pickups[i];
      item.life -= dt;
      item.spin += dt * 4;
      const pickupDistance = distance(item.x, item.y, p.x, p.y);
      // VOID MAGNET menarik SEMUA yang jatuh — med, shield, mana, point potion,
      // dan seluruh potion item — bukan cuma orb XP seperti sebelumnya. Kekuatan
      // tariknya disamakan dengan yang dipakai orb (game.js:8724) supaya terasa
      // satu efek yang sama, bukan dua kecepatan berbeda di layar yang sama.
      if (p.orbMagnetTime > 0) {
        const a = angleTo(item.x, item.y, p.x, p.y);
        const pull = 900 + Math.min(1400, pickupDistance * 2.4);
        item.x += Math.cos(a) * pull * dt;
        item.y += Math.sin(a) * pull * dt;
        // Umurnya diperpanjang selama ditarik: percuma menarik barang dari ujung
        // peta kalau ia kedaluwarsa di tengah jalan sebelum sampai.
        item.life = Math.max(item.life, 3);
      } else if (item.type === 'mana' && p.character === 'sorcerer' && pickupDistance < p.magnet + p.sixEyes * 32) {
        const a=angleTo(item.x,item.y,p.x,p.y);item.x+=Math.cos(a)*(180+p.sixEyes*35)*dt;item.y+=Math.sin(a)*(180+p.sixEyes*35)*dt;
      }
      if (pickupDistance < item.r + p.r + 8) {
        if (item.type === 'med') {
          const heal = Math.min(32, p.maxHp - p.hp);
          p.hp += heal;
          floatingText(p.x, p.y - 22, `+${Math.round(heal)} HP`, '#6cf5a2', 16);
          showToast('MED-KIT DIAMBIL');
          tone(510, 0.12, 'sine', 0.03, 270);
        } else if (item.type === 'mana') {
          if (p.character === 'sorcerer') {
            const value = item.value * (1 + p.sixEyes * .10);
            const before = p.mana;
            p.mana = Math.min(p.maxMana, p.mana + value);
            if (before >= p.maxMana - .01) gainXp(value * .45);
            floatingText(p.x,p.y-22,`+${Math.round(value)} MANA`,'#83aaff',15);
          } else gainXp((item.value || 4) * .4);
          tone(430,.08,'sine',.02,180);
        } else if(item.type==='xpBoost'){
          const mult=item.multiplier||2;
          p.xpBoostMultiplier=Math.max(p.xpBoostMultiplier||1,mult);
          p.xpBoostTimer=Math.max(p.xpBoostTimer||0,24+mult*4);
          showToast(`POINT POTION ×${mult} — ${Math.round(p.xpBoostTimer)} DETIK`);
          floatingText(p.x,p.y-24,`XP ×${mult}`,'#ffd86b',18);
          tone(520+mult*70,.16,'triangle',.04,240);
        } else if(item.type==='magnetAll'){
          p.orbMagnetTime=Math.max(p.orbMagnetTime||0,7);
          for(const orb of game.orbs)orb.life=Math.max(orb.life,8);
          // Semua yang tergeletak ikut diperpanjang umurnya, bukan cuma orb —
          // kalau tidak, potion langka yang baru saja ditarik bisa lenyap tepat
          // sebelum sampai ke player.
          for(const other of game.pickups)if(other!==item)other.life=Math.max(other.life,8);
          showToast('VOID MAGNET — SEMUA DROP DITARIK');
          floatingText(p.x,p.y-24,'MAGNET ALL','#8ffcff',17);
          tone(360,.2,'sine',.04,500);
        } else if(item.type==='item'){
          // Dipungut = dipakai. Kalau efeknya gagal jalan, item TIDAK dihapus:
          // ia tetap tergeletak, bukan hilang diam-diam tanpa memberi apa pun.
          if(!applyItemEffect(item.itemType))continue;
        } else {
          p.invuln = Math.max(p.invuln, 4.5);
          showToast('PERISAI 4,5 DETIK');
          tone(340, 0.18, 'triangle', 0.035, 420);
        }
        const pickupColor=item.type==='med'?'#6cf5a2':
          item.type==='mana'?'#7da9ff':
          item.type==='xpBoost'?'#ffd86b':
          item.type==='magnetAll'?'#8ffcff':
          item.type==='item'?(ITEM_DEFS[item.itemType]?.color||'#ffd86b'):'#6ff6ff';
        burst(item.x,item.y,pickupColor,18,180,3);
        game.pickups.splice(i, 1);
      } else if (item.life <= 0) game.pickups.splice(i, 1);
    }
  }

  function updateHazards(dt) {
    const p = game.player;
    for (let i = game.hazards.length - 1; i >= 0; i--) {
      const h = game.hazards[i];
      if(guardianTimeStopActive())continue;
      h.life -= dt;
      h.r += (h.maxR - h.r) * 6 * dt;
      if (!h.triggered && h.life < 0.48) {
        h.triggered = true;
        if (distance(h.x, h.y, p.x, p.y) < h.maxR) damagePlayer(h.damage,{type:'hazard',area:true,x:h.x,y:h.y,r:h.maxR,bossProjectile:true});
        burst(h.x, h.y, h.color || '#ff4d6d', 28, 250, 4);
        addRingEffect(h.x, h.y, h.maxR, h.color || '#ff4d6d', 0.34, 7);
        shake = Math.max(shake, 6);
      }
      if (h.life <= 0) game.hazards.splice(i, 1);
    }
  }

  function updateParticles(dt) {
    for (let i = game.particles.length - 1; i >= 0; i--) {
      const p = game.particles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= Math.pow(0.08, dt);
      p.vy *= Math.pow(0.08, dt);
      if (p.life <= 0) game.particles.splice(i, 1);
    }
  }

  function updateTexts(dt) {
    for (let i = game.texts.length - 1; i >= 0; i--) {
      const t = game.texts[i];
      t.life -= dt;
      t.y -= 35 * dt;
      if (t.life <= 0) game.texts.splice(i, 1);
    }
  }

  function updateHud() {
    const p=game.player;
    ui.hpFill.style.width=`${clamp(p.hp/p.maxHp*100,0,100)}%`;
    ui.hpText.textContent=p.character==='fighter'
      ?`${Math.ceil(p.hp)} / ${Math.round(p.maxHp)} · 🛡${p.shieldLayers}/${p.maxShieldLayers}`
      :p.barrierMax>0?`${Math.ceil(p.hp)} +${Math.ceil(p.barrier)}⚡`:`${Math.ceil(p.hp)} / ${Math.round(p.maxHp)}`;
    ui.xpFill.style.width=`${clamp(p.xp/p.xpNeed*100,0,100)}%`;ui.levelText.textContent=`LV ${p.level}`;
    const displayedDashCd=Math.max(.001,p.character==='shadow'
      ?effectiveShadowDashCooldown(p)
      :p.character==='guardian'
        ?Math.max(.28,p.dashCooldown-(p.guardianDash||0)*.025)
        :p.character==='fighter'&&p.jackpotTime>0
          ?p.dashCooldown*.5
          :p.dashCooldown);
    ui.dashFill.style.width=`${clamp(1-p.dashTimer/displayedDashCd,0,1)*100}%`;
    ui.dashText.textContent=p.dashTimer<=0?'READY':`${p.dashTimer.toFixed(1)}s`;
    // Di Boss Rush, "WAVE" tidak punya arti — yang dihitung adalah boss keberapa.
    if(bossRushActive()){
      const band=bossRushRankFor(bossRushIndex());
      ui.waveText.textContent=`BOSS ${bossRushIndex()}/${BOSS_RUSH_TOTAL} · RANK ${band.rank}`;
      ui.waveText.style.color=band.color;
    }else{
      ui.waveText.textContent=`WAVE ${game.wave}`;
      ui.waveText.style.color='';
    }
    ui.timerText.textContent=formatTime(game.time);if(ui.killText)ui.killText.textContent=`KILL ${game.kills}`;ui.scoreText.textContent=game.score;
    ui.enemyText.textContent=game.enemies.filter(e=>!e.dead).length;ui.highScoreText.textContent=Math.max(game.highScore,game.score);
    if(ui.sectorText)ui.sectorText.textContent=currentSectorName();if(ui.characterHudText)ui.characterHudText.textContent=p.characterName;if(ui.characterText)ui.characterText.textContent=p.characterName;
    const resourceHero=p.character==='sorcerer'||p.character==='necromancer'||p.character==='cursedking'||p.character==='engineer';
    ui.manaRow.classList.toggle('hidden',!resourceHero);
    if(ui.resourceLabel)ui.resourceLabel.textContent=p.character==='necromancer'?'SOUL':p.character==='cursedking'?'CURSE':p.character==='engineer'?'TECH':'MANA';
    if(p.character==='sorcerer'){
      ui.manaFill.style.width=`${clamp(p.mana/Math.max(1,p.maxMana)*100,0,100)}%`;ui.manaText.textContent=`${Math.floor(p.mana)} / ${Math.round(p.maxMana)}`;
    }else if(p.character==='necromancer'){
      ui.manaFill.style.width=`${clamp(p.soul/Math.max(1,p.maxSoul)*100,0,100)}%`;ui.manaText.textContent=`${Math.floor(p.soul)} / ${Math.round(p.maxSoul)}`;
    }else if(p.character==='cursedking'){
      ui.manaFill.style.width=`${clamp(p.curseEnergy/Math.max(1,p.maxCurseEnergy)*100,0,100)}%`;ui.manaText.textContent=`${Math.floor(p.curseEnergy)} / ${Math.round(p.maxCurseEnergy)}`;
    }else if(p.character==='engineer'){
      ui.manaFill.style.width=`${clamp(p.techEnergy/Math.max(1,p.maxTechEnergy)*100,0,100)}%`;ui.manaText.textContent=`${Math.floor(p.techEnergy)} / ${Math.round(p.maxTechEnergy)} · BUILD ${Math.floor(p.constructionCharge)}%`;
    }
    ui.modeRow.classList.remove('hidden');
    const aimLabel=p.aimMode==='auto'?'AUTO AIM':'MANUAL AIM';
    const attackLabel=p.character==='shadow'
      ?(p.autoAttack?'MODE SERANG':'MODE IDLE')
      :p.autoAttack?'AUTO FIRE':'MANUAL FIRE';
    const xpLabel=p.xpBoostMultiplier>1?` · XP×${p.xpBoostMultiplier}`:'';
    const cdLabel=SCALING_COOLDOWN_HEROES.has(p.character)?` · CD×${scalingCooldownMultiplier(p).toFixed(2)}`:'';
    // Buff item ditempel ke pressureLabel supaya muncul di SEMUA cabang karakter
    // di bawah tanpa harus menyisipkannya sembilan kali.
    const pressureLabel=((p.stationaryPressure||0)>.45?` · PRESSURE ${Math.round(p.stationaryPressure*100)}%`:'')
      +activeItemBuffLabel(p);
    if(p.character==='shadow'){
      const qLevel=Math.max(0,p.skills.nova.level||0),eLevel=Math.max(0,p.skills.singularity.level||0);
      const eclipse=p.perfectEclipseTime>0?' · PERFECT ECLIPSE':` · ENERGY ${Math.floor(p.shadowEnergy||0)}%`;
      ui.modeText.textContent=`${aimLabel} · ${attackLabel} · DECOY ${p.shadowClones.length}/${shadowRemnantCap(p)}${eclipse} · Q${qLevel} E${eLevel}${cdLabel}${xpLabel}${pressureLabel}`;
    }
    else if(p.character==='sorcerer'){const blueState=p.bluePhase==='anchor'?'EVENT HORIZON':p.bluePhase==='orbit'?'BLUE ORBIT':p.infinityActive?'TRUE INFINITY':p.redModeTime>0?'REVERSAL DRIVE':p.manaBreak>0?'MANA BREAK':'BLUE → BLUE → RED';ui.modeText.textContent=`${aimLabel} · ${attackLabel} · ${blueState} · MANA COST ×${sorcererWaveManaMultiplier().toFixed(2)} · PROJECTILE ×${sorcererProjectileCount(p)} · FOCUS ${Math.floor(p.sixEyesCharge||0)}${cdLabel}${xpLabel}${pressureLabel}`;}
    else if(p.character==='necromancer'){
      const mode=(p.armyMode||'guard').toUpperCase();const monarch=p.monarchTime>0?' · MONARCH ACTIVE':'';
      ui.modeText.textContent=`${aimLabel} · ${attackLabel} · ${mode} · SOUL LEGION ${p.necroArmy.length}/${p.armyCap} · LEGION LV.${p.legionLevel} ${Math.floor(p.legionXp)}/${p.legionXpNeed} · HEALER ${p.necroArmy.filter(a=>!a.dead&&a.healer).length} · SOUL ${game.corpses.length}${monarch}${cdLabel}${xpLabel}${pressureLabel}`;
    } else if(p.character==='fighter'){
      const chance=Math.round(fighterBlackFlashChance(p)*100);
      const stateLabel=p.lastStandTime>0?'LAST STAND':p.jackpotTime>0?'JACKPOT':p.counterGuardTime>0?'COUNTER':'BRAWLER';
      ui.modeText.textContent=`${aimLabel} · ${attackLabel} · ${stateLabel} · SHIELD ${p.shieldLayers}/${p.maxShieldLayers} · BLACK FLASH ${chance}%${cdLabel}${xpLabel}${pressureLabel}`;
    } else if(p.character==='guardian'){
      const syncPct=Math.round(guardianSyncRatio(p)*100);
      const stateLabel=p.astralOverdriveTime>0?'ASTRAL OVERDRIVE':p.guardianManifestTime>0?'MANIFEST':syncPct>=100?'PERFECT SYNC':'DUAL FIGHTER';
      ui.modeText.textContent=`${aimLabel} · ${attackLabel} · ${stateLabel} · SYNC ${syncPct}% · BARRAGE ${p.barrageHits||0} · HEAL ${Math.round(p.guardianKillHealing||0)}${cdLabel}${xpLabel}${pressureLabel}`;
    } else if(p.character==='cursedking'){
      const stateLabel=p.shrineTime>0?'MALEVOLENT SHRINE':p.trueKingTime>0?'KING OF CALAMITY':p.skills.tempest.unlocked&&p.skills.tempest.timer<=0?'WORLD CUT READY':'CURSED TECHNIQUES';
      ui.modeText.textContent=`${aimLabel} · ${attackLabel} · ${stateLabel} · CURSE ${Math.floor(p.curseEnergy)}/${Math.round(p.maxCurseEnergy)} · COMBO ${p.cursedSequenceStep||0}/3${cdLabel}${xpLabel}${pressureLabel}`;
    } else if(p.character==='engineer'){
      const stateLabel=p.genesisTime>0?'GENESIS PROTOCOL':p.omegaIndustryTime>0?'OMEGA INDUSTRY':p.vehicleActive?'PILOT MODE':'INFINITE FACTORY';
      ui.modeText.textContent=`${aimLabel} · ${attackLabel} · ${stateLabel} · TURRET ${p.turrets.length}/${engineerTurretCap(p)} · DRONE ${p.drones.length}/${engineerDroneCap(p)} · SAT ${p.satellites.length} · BLUEPRINT ${p.blueprints.length}${cdLabel}${xpLabel}${pressureLabel}`;
    } else ui.modeText.textContent=`${aimLabel} · ${attackLabel}${cdLabel}${xpLabel}${pressureLabel}`;
    updateAimModeUI();
    updateAutoAttackUI();
    if(ui.powerText){
      const ship=p.character==='ship'?1+Math.min(.8,p.combo*.006):1;
      const shadow=p.character==='shadow'?((p.ascensionTime>0?1.25+(p.skills.tempest.level-1)*.05:1)*(p.perfectEclipseTime>0?1.55:1)):1;
      const army=p.character==='necromancer'?(p.armyDamageAmp||1)*(p.monarchTime>0?1.65:1):1;
      const fighter=p.character==='fighter'?fighterLowHpPower(p)*(1+(p.neverGiveUpStacks||0)*.018):1;
      const guardian=p.character==='guardian'?(1+guardianSyncRatio(p)*(.55+(p.synchronizationMastery||0)*.018))*(p.guardianManifestTime>0?1.32+(p.manifestation||0)*.018:1)*(p.astralOverdriveTime>0?1.48+(p.astralLevel||0)*.025:1):1;
      const cursed=p.character==='cursedking'?(1+curseEnergyRatio(p)*(.12+effectiveRank(p.curseEnergyMastery||0)*.003))*(p.trueKingTime>0?1.12:1):1;
      const engineer=p.character==='engineer'?engineerTechPower(p):1;
      ui.powerText.textContent=`${Math.round(p.damageAmp*p.skillPower*ship*shadow*army*fighter*guardian*cursed*engineer*100)}%${p.character==='ship'&&p.combo>0?` · COMBO ${Math.floor(p.combo)}`:p.character==='shadow'&&p.rhythmTime>0?' · RHYTHM':p.character==='necromancer'?` · ARMY ${p.necroArmy.length}`:p.character==='fighter'?` · BF ${Math.round(fighterBlackFlashChance(p)*100)}%`:p.character==='guardian'?` · SYNC ${Math.round(guardianSyncRatio(p)*100)}%`:p.character==='cursedking'?` · CURSE ${Math.round(curseEnergyRatio(p)*100)}%`:p.character==='engineer'?` · TECH ${Math.round(engineerTechRatio(p)*100)}%`:''}`;
    }
    if(game.boss&&!game.boss.dead)ui.bossFill.style.width=`${clamp(game.boss.hp/game.boss.maxHp*100,0,100)}%`;

    const slots={nova:[ui.skillQ,ui.mobileSkillQ],singularity:[ui.skillE,ui.mobileSkillE],overdrive:[ui.skillF,ui.mobileSkillF],tempest:[ui.skillC,ui.mobileSkillC]};
    for(const [name,[desktop,mobile]] of Object.entries(slots)){
      const skill=p.skills[name],def=getSkillDef(name,p.character);
      const effectiveCd=Math.max(.001,skill.cooldown*Math.pow(.93,Math.max(0,skill.level-1))*Math.max(.55,1-p.cooldownReduction)*scalingCooldownMultiplier(p));
      let active=
        (name==='overdrive'&&(p.overdriveTime>0||p.fortressTime>0||p.shadowShurikenTime>0||p.redModeTime>0||p.jackpotTime>0||p.guardianManifestTime>0||game.fields.some(f=>f.type==='cursedFlame'||f.type==='furnaceSeal')||(p.character==='necromancer'&&p.necroArmy.length>0)||(p.character==='engineer'&&p.vehicleActive)))||
        (name==='tempest'&&(p.tempestTime>0||p.purpleAiming||p.blackFlashRushTime>0||p.worldChantTime>0||p.worldChantReadyTime>0||game.fields.some(f=>f.type==='shadowUltTrail')||(p.character==='necromancer'&&p.necroArmy.some(a=>a.commander))||(p.character==='engineer'&&p.satellites.length>0)))||
        (name==='nova'&&(p.infinityActive||p.barrageHits>0||(p.character==='shadow'&&p.shadowClones.length>0)||(p.character==='necromancer'&&p.necroArmy.length>0)||(p.character==='engineer'&&p.turrets.length>0)))||
        (name==='singularity'&&((p.character==='shadow'&&p.shadowClones.length>0)||p.bluePhase!=='idle'||p.counterGuardTime>0||p.guardianLeapTime>0||game.fields.some(f=>f.type==='dismantleGrid')||(p.character==='engineer'&&p.drones.length>0)));
      const ready=skill.unlocked&&(name==='nova'&&p.character==='sorcerer'?p.manaBreak<=0:skill.timer<=0);
      desktop.classList.toggle('locked',!skill.unlocked);desktop.classList.toggle('ready',ready);desktop.classList.toggle('active',!!active);
      desktop.style.setProperty('--charge',skill.unlocked?(skill.cooldown===0?1:clamp(1-skill.timer/effectiveCd,0,1)):0);
      desktop.querySelector('.skill-cooldown').textContent=!skill.unlocked?'LOCKED':
        (p.character==='sorcerer'&&name==='tempest'&&p.purpleHoldActive)
          ?`MAX PURPLE · ${p.purpleHoldTime.toFixed(1)}/${PURPLE_HOLD_SECONDS.toFixed(1)}s`
          :(p.character==='sorcerer'&&name==='tempest'&&p.purpleAiming)
            ?(p.purpleReady?'CLICK TO FIRE':`AIM · ${p.purpleChannel.toFixed(1)}s`)
          :(p.character==='cursedking'&&name==='tempest'&&p.worldChantTime>0)
            ?`CHANT ${p.worldChantTime.toFixed(1)}s`
            :(p.character==='cursedking'&&name==='tempest'&&p.worldChantReadyTime>0)
              ?`PRESS C · ${p.worldChantReadyTime.toFixed(1)}s`
              :(p.character==='cursedking'&&name==='singularity'&&game.fields.some(f=>f.type==='dismantleGrid'))
                ?'PRESS E · COLLAPSE'
                :active?'ACTIVE':ready?`LV ${skill.level} · READY`:`${skill.timer.toFixed(1)}s`;
      mobile.classList.toggle('locked',!skill.unlocked);mobile.classList.toggle('cooldown',skill.unlocked&&!ready);mobile.textContent=!skill.unlocked?def.key:ready?def.key:String(Math.ceil(skill.timer));
    }
    const engineer=p.character==='engineer';
    ui.skillR?.classList.toggle('hidden',!engineer);ui.skillT?.classList.toggle('hidden',!engineer);
    ui.mobileSkillR?.classList.toggle('hidden',!engineer);ui.mobileSkillT?.classList.toggle('hidden',!engineer);
    if(engineer){
      const rReady=p.nanoForgeCooldown<=0,tReady=p.warFactoryCooldown<=0;
      ui.skillR.classList.toggle('locked',false);ui.skillR.classList.toggle('ready',rReady);ui.skillR.classList.toggle('active',!!p.nanoCore);
      ui.skillR.style.setProperty('--charge',clamp(1-p.nanoForgeCooldown/Math.max(1,p.nanoForgeBaseCooldown),0,1));
      ui.skillR.querySelector('.skill-cooldown').textContent=p.nanoCore?'CORE ONLINE':rReady?'READY':`${p.nanoForgeCooldown.toFixed(1)}s`;
      ui.skillT.classList.toggle('locked',false);ui.skillT.classList.toggle('ready',tReady);ui.skillT.classList.toggle('active',p.warFactories.length>0);
      ui.skillT.style.setProperty('--charge',clamp(1-p.warFactoryCooldown/Math.max(1,p.warFactoryBaseCooldown),0,1));
      ui.skillT.querySelector('.skill-cooldown').textContent=p.warFactories.length?`ACTIVE ×${p.warFactories.length}`:tReady?'READY':`${p.warFactoryCooldown.toFixed(1)}s`;
      ui.mobileSkillR.classList.toggle('cooldown',!rReady);ui.mobileSkillR.textContent=rReady?'R':String(Math.ceil(p.nanoForgeCooldown));
      ui.mobileSkillT.classList.toggle('cooldown',!tReady);ui.mobileSkillT.textContent=tReady?'T':String(Math.ceil(p.warFactoryCooldown));
    }
    const showV=p.character==='sorcerer'||p.character==='necromancer'||p.character==='fighter'||p.character==='guardian'||p.character==='cursedking'||p.character==='engineer';ui.skillV.classList.toggle('hidden',!showV);ui.mobileSkillV.classList.toggle('hidden',!showV);
    if(showV&&p.character==='sorcerer'){
      ui.skillV.querySelector('.skill-name').textContent='INFINITE VOID';
      ui.skillV.classList.toggle('locked',!p.domainUnlocked);ui.skillV.classList.toggle('ready',p.domainUnlocked&&p.domainCooldown<=0&&p.mana>=p.maxMana*.65&&p.domainBurnout<=0);
      ui.skillV.classList.toggle('active',game.fields.some(f=>f.type==='domain'));
      ui.skillV.style.setProperty('--charge',p.domainUnlocked?clamp(1-p.domainCooldown/Math.max(1,p.domainBaseCooldown||75),0,1):0);
      ui.skillV.querySelector('.skill-cooldown').textContent=!p.domainUnlocked?'LEVEL 15':game.fields.some(f=>f.type==='domain')?'DOMAIN ACTIVE':p.domainBurnout>0?`BURNOUT ${p.domainBurnout.toFixed(1)}s`:p.domainCooldown<=0?`LV ${p.domainLevel} · READY`:`${Math.ceil(p.domainCooldown)}s`;
      ui.mobileSkillV.classList.toggle('locked',!p.domainUnlocked);ui.mobileSkillV.textContent=p.domainCooldown>0?String(Math.ceil(p.domainCooldown)):'V';
    }else if(showV&&p.character==='necromancer'){
      const cost=Math.min(p.maxSoul*.62,55+(p.monarchLevel||0)*3);
      ui.skillV.querySelector('.skill-name').textContent='SHADOW MONARCH';
      ui.skillV.classList.toggle('locked',!p.monarchUnlocked);ui.skillV.classList.toggle('ready',p.monarchUnlocked&&p.monarchCooldown<=0&&p.soul>=cost);
      ui.skillV.classList.toggle('active',p.monarchTime>0);
      ui.skillV.style.setProperty('--charge',p.monarchUnlocked?clamp(1-p.monarchCooldown/Math.max(1,p.monarchBaseCooldown||95),0,1):0);
      ui.skillV.querySelector('.skill-cooldown').textContent=!p.monarchUnlocked?'LEVEL 15':p.monarchTime>0?`MONARCH ${p.monarchTime.toFixed(1)}s`:p.monarchCooldown<=0?`LV ${p.monarchLevel} · ${Math.ceil(cost)} SOUL`:`${Math.ceil(p.monarchCooldown)}s`;
      ui.mobileSkillV.classList.toggle('locked',!p.monarchUnlocked);ui.mobileSkillV.textContent=p.monarchCooldown>0?String(Math.ceil(p.monarchCooldown)):'V';
    }else if(showV&&p.character==='fighter'){
      ui.skillV.querySelector('.skill-name').textContent='LAST STAND';
      ui.skillV.classList.toggle('locked',!p.lastStandUnlocked);ui.skillV.classList.toggle('ready',p.lastStandUnlocked&&p.lastStandCooldown<=0);
      ui.skillV.classList.toggle('active',p.lastStandTime>0);
      ui.skillV.style.setProperty('--charge',p.lastStandUnlocked?clamp(1-p.lastStandCooldown/Math.max(1,p.lastStandBaseCooldown||110),0,1):0);
      ui.skillV.querySelector('.skill-cooldown').textContent=!p.lastStandUnlocked?'LEVEL 15':p.lastStandTime>0?`IMMORTAL ${p.lastStandTime.toFixed(1)}s`:p.lastStandCooldown<=0?'AUTO <20% HP':`${Math.ceil(p.lastStandCooldown)}s`;
      ui.mobileSkillV.classList.toggle('locked',!p.lastStandUnlocked);ui.mobileSkillV.textContent=p.lastStandCooldown>0?String(Math.ceil(p.lastStandCooldown)):'V';
    }else if(showV&&p.character==='guardian'){
      ui.skillV.querySelector('.skill-name').textContent='ASTRAL OVERDRIVE';
      ui.skillV.classList.toggle('locked',!p.astralUnlocked);ui.skillV.classList.toggle('ready',p.astralUnlocked&&p.astralCooldown<=0);
      ui.skillV.classList.toggle('active',p.astralOverdriveTime>0);
      ui.skillV.style.setProperty('--charge',p.astralUnlocked?clamp(1-p.astralCooldown/Math.max(1,p.astralBaseCooldown||100),0,1):0);
      ui.skillV.querySelector('.skill-cooldown').textContent=!p.astralUnlocked?'LEVEL 15':p.astralOverdriveTime>0?`OVERDRIVE ${p.astralOverdriveTime.toFixed(1)}s`:p.astralCooldown<=0?`LV ${p.astralLevel} · READY`:`${Math.ceil(p.astralCooldown)}s`;
      ui.mobileSkillV.classList.toggle('locked',!p.astralUnlocked);ui.mobileSkillV.textContent=p.astralCooldown>0?String(Math.ceil(p.astralCooldown)):'V';
    }else if(showV&&p.character==='cursedking'){
      ui.skillV.querySelector('.skill-name').textContent='MALEVOLENT SHRINE';
      ui.skillV.classList.toggle('locked',!p.shrineUnlocked);ui.skillV.classList.toggle('ready',p.shrineUnlocked&&p.shrineCooldown<=0);
      ui.skillV.classList.toggle('active',p.shrineTime>0);
      ui.skillV.style.setProperty('--charge',p.shrineUnlocked?clamp(1-p.shrineCooldown/Math.max(1,p.shrineBaseCooldown||88),0,1):0);
      ui.skillV.querySelector('.skill-cooldown').textContent=!p.shrineUnlocked?'LEVEL 15':p.shrineTime>0?`SHRINE ${p.shrineTime.toFixed(1)}s`:p.shrineCooldown<=0?`LV ${p.shrineLevel} · READY`:`${Math.ceil(p.shrineCooldown)}s`;
      ui.mobileSkillV.classList.toggle('locked',!p.shrineUnlocked);ui.mobileSkillV.textContent=p.shrineCooldown>0?String(Math.ceil(p.shrineCooldown)):'V';
    }else if(showV&&p.character==='engineer'){
      const enough=p.techEnergy>=p.maxTechEnergy*.65;
      ui.skillV.querySelector('.skill-name').textContent='GENESIS PROTOCOL';
      ui.skillV.classList.toggle('locked',!p.genesisUnlocked);ui.skillV.classList.toggle('ready',p.genesisUnlocked&&p.genesisCooldown<=0&&enough);
      ui.skillV.classList.toggle('active',p.genesisTime>0);
      ui.skillV.style.setProperty('--charge',p.genesisUnlocked?clamp(1-p.genesisCooldown/Math.max(1,p.genesisBaseCooldown||90),0,1):0);
      ui.skillV.querySelector('.skill-cooldown').textContent=!p.genesisUnlocked?'LEVEL 15':p.genesisTime>0?`WAR FACTORY ${p.genesisTime.toFixed(1)}s`:p.genesisCooldown<=0?(enough?`LV ${p.genesisLevel} · READY`:'NEED 65% TECH'):`${Math.ceil(p.genesisCooldown)}s`;
      ui.mobileSkillV.classList.toggle('locked',!p.genesisUnlocked);ui.mobileSkillV.textContent=p.genesisCooldown>0?String(Math.ceil(p.genesisCooldown)):'V';
    }
  }

  // Boss 100 tumbang. Game ini sebelumnya TIDAK punya layar menang sama sekali —
  // ia endless, dan satu-satunya akhir adalah mati. Boss Rush butuh akhir yang
  // sebenarnya, jadi kemenangan dipasang lewat endGame() yang sama supaya seluruh
  // pembersihan UI (HUD, kontrol mobile, tombol) tetap konsisten.
  function winBossRush() {
    const rush = game.bossRush;
    saveBossRushRecord(BOSS_RUSH_TOTAL, 'slayer', true);
    if (game.boss) { game.boss = null; game.bossArena = null; }
    ui.bossHud.classList.add('hidden');
    for (const e of game.enemies) e.dead = true;
    game.bullets = game.bullets.filter(b => b.player);
    game.hazards.length = 0;
    flash = Math.max(flash, 1);
    shake = Math.max(shake, 26);
    addRingEffect(game.player.x, game.player.y, Math.max(WORLD.width, WORLD.height), '#ffd86b', 1.2, 20);
    tone(660, 1.4, 'sine', .09, 900);
    showToast('👑 SEMUA 100 BOSS TUMBANG — BOSS SLAYER');
    endGame(true);
  }

  function endGame(victory = false) {
    if (state === 'gameover') return;
    state = 'gameover';
    const newHigh = Math.max(game.highScore, game.score);
    saveHighScore(newHigh);
    if (bossRushActive()) saveBossRushRecord(game.bossRush?.bestIndex || 0, null, false);
    ui.gameOverScreen.classList.toggle('victory', !!victory);
    if (ui.gameOverTitle) {
      ui.gameOverTitle.textContent = victory ? '👑 BOSS SLAYER' : 'MISI GAGAL';
    }
    if (ui.gameOverEyebrow) {
      ui.gameOverEyebrow.textContent = victory ? 'SEMUA BOSS TUMBANG' : 'SINYAL TERPUTUS';
      ui.gameOverEyebrow.classList.toggle('danger', !victory);
    }
    if (ui.gameOverSub) {
      ui.gameOverSub.textContent = victory
        ? `Seluruh ${BOSS_RUSH_TOTAL} boss tumbang. True Cursed King jatuh.`
        : bossRushActive()
          ? `Tumbang di BOSS ${game.wave}/${BOSS_RUSH_TOTAL} · RANK ${bossRushRankFor(bossRushIndex()).rank}`
          : '';
    }
    ui.finalTime.textContent = formatTime(game.time);
    ui.finalWave.textContent = bossRushActive()
      ? `${game.bossRush?.cleared || 0}/${BOSS_RUSH_TOTAL}`
      : game.wave;
    ui.finalScore.textContent = game.score;
    ui.finalKills.textContent = game.kills;
    ui.gameOverScreen.classList.add('active');
    ui.bossHud.classList.add('hidden');
    ui.mobileControls.classList.add('hidden');
    ui.aimModeButton?.classList.add('hidden');
    ui.autoAttackButton?.classList.add('hidden');
    ui.autoUpgradeButton?.classList.add('hidden');
    tone(165, 0.6, 'sawtooth', 0.06, -100);
  }

  function togglePause(forceResume = false) {
    if (state === 'playing' && !forceResume) {
      state = 'paused';
      ui.pauseScreen.classList.add('active');
      ui.mobileControls.classList.add('hidden');
      ui.aimModeButton?.classList.add('hidden');
      ui.autoAttackButton?.classList.add('hidden');
    ui.autoUpgradeButton?.classList.add('hidden');
    } else if (state === 'paused') {
      state = 'playing';
      ui.pauseScreen.classList.remove('active');
      ui.mobileControls.classList.toggle('hidden', !isTouch);
      ui.aimModeButton?.classList.remove('hidden');
      ui.autoAttackButton?.classList.remove('hidden');
    ui.autoUpgradeButton?.classList.remove('hidden');
      lastTime = performance.now();
    }
  }

  function draw() {
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, vw, vh);
    drawBackground();
    if (!game) { ctx.restore(); return; }

    const sx = shake ? rand(-shake, shake) : 0;
    const sy = shake ? rand(-shake, shake) : 0;
    ctx.save();
    ctx.translate(vw / 2 - game.camera.x + sx, vh / 2 - game.camera.y + sy);
    drawWorldFloor();
    drawGrid();
    drawLandmarks();
    drawBossArena();
    drawBossRushDomain();
    drawFields();
    drawHazards();
    drawOrbs();
    drawPickups();
    drawBullets();
    drawCorpses();
    drawEnemies();
    drawNecroArmy();
    drawEngineerTechnology();
    drawPlayer();
    drawEffects();
    drawParticles();
    drawTexts();
    ctx.restore();

    // DARKNESS digambar SESUDAH ctx.restore() dunia: ia efek layar, bukan objek
    // di dunia, jadi tidak boleh ikut bergeser bersama kamera.
    drawBossRushDarkness();
    drawMinimap();
    if (flash > 0) {
      ctx.fillStyle = `rgba(255,45,82,${Math.min(0.2, flash)})`;
      ctx.fillRect(0, 0, vw, vh);
    }
    ctx.restore();
  }

  function drawBackground() {
    const g = ctx.createRadialGradient(vw * 0.5, vh * 0.45, 40, vw * 0.5, vh * 0.5, Math.max(vw, vh) * 0.75);
    g.addColorStop(0, '#0a1d31');
    g.addColorStop(0.55, '#06111f');
    g.addColorStop(1, '#02060e');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, vw, vh);

    if (game) {
      for (const s of game.stars) {
        ctx.globalAlpha = s.alpha;
        ctx.fillStyle = '#bfefff';
        ctx.fillRect(s.x, s.y, s.size, s.size);
      }
      ctx.globalAlpha = 1;
    }

    const vignette = ctx.createRadialGradient(vw / 2, vh / 2, Math.min(vw, vh) * 0.2, vw / 2, vh / 2, Math.max(vw, vh) * 0.78);
    vignette.addColorStop(0, 'rgba(0,0,0,0)');
    vignette.addColorStop(1, 'rgba(0,0,0,0.62)');
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, vw, vh);
  }

  function drawWorldFloor() {
    const g = ctx.createRadialGradient(WORLD.width / 2, WORLD.height / 2, 120, WORLD.width / 2, WORLD.height / 2, WORLD.width * 0.62);
    g.addColorStop(0, 'rgba(8,31,49,.95)');
    g.addColorStop(0.58, 'rgba(5,20,35,.96)');
    g.addColorStop(1, 'rgba(2,8,17,.99)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, WORLD.width, WORLD.height);

    const regionZones = [
      { x: 0, y: 0, w: WORLD.width / 2, h: WORLD.height / 2, color: 'rgba(128,100,255,.055)' },
      { x: WORLD.width / 2, y: 0, w: WORLD.width / 2, h: WORLD.height / 2, color: 'rgba(255,80,170,.045)' },
      { x: 0, y: WORLD.height / 2, w: WORLD.width / 2, h: WORLD.height / 2, color: 'rgba(255,170,55,.045)' },
      { x: WORLD.width / 2, y: WORLD.height / 2, w: WORLD.width / 2, h: WORLD.height / 2, color: 'rgba(255,55,75,.05)' },
      { x: 1650, y: 1050, w: 1900, h: 1500, color: 'rgba(60,220,255,.06)' }
    ];
    for (const zone of regionZones) { ctx.fillStyle = zone.color; ctx.fillRect(zone.x, zone.y, zone.w, zone.h); }

    ctx.save();
    ctx.setLineDash([18, 22]);
    ctx.strokeStyle = 'rgba(111,246,255,.09)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    for (let i = 1; i < game.landmarks.length; i++) {
      ctx.moveTo(game.landmarks[0].x, game.landmarks[0].y);
      ctx.lineTo(game.landmarks[i].x, game.landmarks[i].y);
    }
    ctx.stroke();
    ctx.restore();

    for (const d of game.decorations) {
      if (Math.abs(d.x - game.camera.x) > vw * 0.75 + 100 || Math.abs(d.y - game.camera.y) > vh * 0.75 + 100) continue;
      ctx.save();
      ctx.translate(d.x, d.y);
      ctx.rotate(d.rot);
      ctx.globalAlpha = d.alpha;
      if (d.type === 'crystal') {
        ctx.fillStyle = '#8a78d8';
        ctx.beginPath(); ctx.moveTo(0, -d.r * 1.8); ctx.lineTo(d.r * .7, 0); ctx.lineTo(0, d.r * 1.2); ctx.lineTo(-d.r * .7, 0); ctx.closePath(); ctx.fill();
      } else if (d.type === 'wreck') {
        ctx.strokeStyle = '#597487'; ctx.lineWidth = 3;
        ctx.strokeRect(-d.r, -d.r * .55, d.r * 2, d.r * 1.1);
        ctx.beginPath(); ctx.moveTo(-d.r * .7, -d.r); ctx.lineTo(d.r * .8, d.r); ctx.stroke();
      } else {
        ctx.fillStyle = '#314554';
        ctx.beginPath(); ctx.ellipse(0, 0, d.r * 1.25, d.r * .75, 0, 0, TAU); ctx.fill();
      }
      ctx.restore();
    }

    ctx.strokeStyle = 'rgba(111,246,255,.32)';
    ctx.lineWidth = 5;
    ctx.strokeRect(2, 2, WORLD.width - 4, WORLD.height - 4);
  }

  function drawGrid() {
    const spacing = 64;
    const left = Math.max(0, game.camera.x - vw / 2 - 80);
    const right = Math.min(WORLD.width, game.camera.x + vw / 2 + 80);
    const top = Math.max(0, game.camera.y - vh / 2 - 80);
    const bottom = Math.min(WORLD.height, game.camera.y + vh / 2 + 80);
    ctx.strokeStyle = 'rgba(91,191,220,0.055)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = Math.floor(left / spacing) * spacing; x <= right; x += spacing) { ctx.moveTo(x, top); ctx.lineTo(x, bottom); }
    for (let y = Math.floor(top / spacing) * spacing; y <= bottom; y += spacing) { ctx.moveTo(left, y); ctx.lineTo(right, y); }
    ctx.stroke();
  }

  function drawLandmarks() {
    for (const l of game.landmarks) {
      ctx.save();
      ctx.translate(l.x, l.y);
      ctx.globalAlpha = l.discovered ? 1 : 0.45;
      const pulse = 1 + Math.sin(game.time * 2 + l.x) * 0.035;
      ctx.shadowColor = l.color;
      ctx.shadowBlur = 32;
      ctx.strokeStyle = l.color;
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(0, 0, l.r * pulse, 0, TAU); ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.fillStyle = `${l.color}14`;
      ctx.beginPath(); ctx.arc(0, 0, l.r, 0, TAU); ctx.fill();

      ctx.strokeStyle = l.color;
      ctx.lineWidth = 3;
      if (l.id === 'outpost') {
        ctx.strokeRect(-48, -48, 96, 96);
        ctx.beginPath(); ctx.moveTo(-70, 0); ctx.lineTo(70, 0); ctx.moveTo(0, -70); ctx.lineTo(0, 70); ctx.stroke();
      } else if (l.id === 'crystal') {
        for (let i = -2; i <= 2; i++) {
          ctx.beginPath(); ctx.moveTo(i * 24, 45); ctx.lineTo(i * 19, -54 - Math.abs(i) * 8); ctx.lineTo(i * 24 + 15, 28); ctx.closePath(); ctx.stroke();
        }
      } else if (l.id === 'archive') {
        for (let i = 0; i < 3; i++) ctx.strokeRect(-62 + i * 43, -52 + i * 8, 34, 104 - i * 16);
      } else if (l.id === 'relay') {
        ctx.beginPath(); ctx.moveTo(0, -72); ctx.lineTo(-42, 58); ctx.lineTo(42, 58); ctx.closePath(); ctx.stroke();
        ctx.beginPath(); ctx.arc(0, -44, 22 + Math.sin(game.time * 4) * 3, Math.PI, TAU); ctx.stroke();
      } else {
        ctx.beginPath();
        for (let i = 0; i < 9; i++) {
          const a = i / 9 * TAU;
          const r = i % 2 ? 35 : 78;
          if (!i) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r); else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        ctx.closePath(); ctx.stroke();
      }

      ctx.font = '900 13px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = l.discovered ? '#eafcff' : '#6d7d88';
      ctx.fillText(l.discovered ? l.name : 'SEKTOR TIDAK DIKENAL', 0, l.r + 30);
      ctx.restore();
    }
  }

  // Marker arena boss dihapus total. Ring-nya bikin encounter terasa seperti arena
  // terpisah padahal kroco memang tetap spawn selama boss hidup, dan lingkarannya
  // kadang tertinggal di layar setelah boss mati. Boss sekarang cukup ditandai
  // lewat HUD dan titik berdenyut di minimap.
  // Arena boss kembali, tapi penyebab keluhan lama dijaga tidak terulang: dulu
  // lingkarannya kadang TERTINGGAL di layar setelah boss mati. Sekarang gambarnya
  // menolak tampil kecuali boss benar-benar masih hidup — jadi kalaupun
  // game.bossArena lupa dibersihkan, marker tetap hilang bersama bossnya.
  function drawBossArena() {
    const arena = game.bossArena;
    if (!arena) return;
    if (!game.boss || game.boss.dead) { game.bossArena = null; return; }

    // Arena mengikuti boss supaya tetap terasa "wilayah dia", bukan lingkaran mati
    // di tempat dia pernah muncul.
    arena.x += (game.boss.x - arena.x) * .04;
    arena.y += (game.boss.y - arena.y) * .04;
    arena.pulse = (arena.pulse || 0) + .016;

    const king = !!game.boss.isCursedKingBoss;
    const edge = king ? '#ff243f' : '#ff4d6d';
    const pulse = 1 + Math.sin(arena.pulse * 2.2) * .012;
    const r = arena.r * pulse;

    ctx.save();
    ctx.translate(arena.x, arena.y);

    const g = ctx.createRadialGradient(0, 0, r * .58, 0, 0, r);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, king ? 'rgba(255,36,63,.13)' : 'rgba(255,77,109,.10)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();

    ctx.strokeStyle = edge;
    ctx.globalAlpha = .38 + Math.sin(arena.pulse * 2.2) * .10;
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.stroke();

    // Guratan pendek berputar di tepi — membaca sebagai "medan", bukan sekadar ring.
    ctx.globalAlpha = .30;
    ctx.lineWidth = 4;
    const ticks = king ? 12 : 8;
    for (let i = 0; i < ticks; i++) {
      const a = arena.pulse * .32 + (i / ticks) * TAU;
      ctx.beginPath();
      ctx.arc(0, 0, r, a, a + .10);
      ctx.stroke();
    }
    ctx.restore();
  }

  // INFINITE DOMAIN — lingkaran arena yang terus menyusut. Digambar di world-space
  // supaya batasnya benar-benar menempel di peta, bukan di layar.
  function drawBossRushDomain() {
    const boss = game?.boss;
    if (!boss || boss.dead || !boss.rushDomain) return;
    const r = boss.rushDomainRadius || 0;
    if (r <= 0) return;
    ctx.save();
    ctx.strokeStyle = 'rgba(197,168,255,.75)';
    ctx.lineWidth = 4;
    ctx.setLineDash([18, 12]);
    ctx.beginPath(); ctx.arc(boss.x, boss.y, r, 0, TAU); ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(197,168,255,.22)';
    ctx.lineWidth = 26;
    ctx.beginPath(); ctx.arc(boss.x, boss.y, r + 13, 0, TAU); ctx.stroke();
    ctx.restore();
  }

  // DARKNESS — jarak pandang tinggal 50%. Vignette gelap pekat berpusat di player.
  function drawBossRushDarkness() {
    const radius = bossRushDarknessRadius();
    if (radius <= 0 || !game?.player) return;
    const cx = vw / 2, cy = vh / 2;
    const g = ctx.createRadialGradient(cx, cy, radius * .36, cx, cy, radius);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(.62, 'rgba(0,0,0,.72)');
    g.addColorStop(1, 'rgba(0,0,0,.97)');
    ctx.save();
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, vw, vh);
    ctx.restore();
  }

  function drawMinimap() {
    const w = isTouch ? 118 : 168;
    const h = isTouch ? 86 : 118;
    const x = vw - w - 18;
    const y = isTouch ? vh - h - 190 : vh - h - 18;
    const sx = w / WORLD.width;
    const sy = h / WORLD.height;
    ctx.save();
    ctx.fillStyle = 'rgba(3,10,20,.78)';
    ctx.strokeStyle = 'rgba(111,246,255,.30)';
    ctx.lineWidth = 1.5;
    ctx.fillRect(x, y, w, h);
    ctx.strokeRect(x, y, w, h);
    for (const l of game.landmarks) {
      ctx.fillStyle = l.discovered ? l.color : 'rgba(130,150,160,.38)';
      ctx.beginPath(); ctx.arc(x + l.x * sx, y + l.y * sy, l.discovered ? 3.2 : 2, 0, TAU); ctx.fill();
    }
    // Musuh biasa: titik kecil supaya player bisa membaca arah gerombolan datang.
    // Elite dan mutasi diberi warna berbeda agar ancaman serius langsung kelihatan.
    for (const e of game.enemies) {
      if (e.dead || e.type === 'boss') continue;
      const size = e.elite ? 2.1 : 1.35;
      ctx.fillStyle = e.elite ? '#ffcf4d' : (e.mutations && e.mutations.length) ? '#c98bff' : 'rgba(255,110,140,.82)';
      ctx.beginPath(); ctx.arc(x + e.x * sx, y + e.y * sy, size, 0, TAU); ctx.fill();
    }

    if (game.boss && !game.boss.dead) {
      // Boss berdenyut supaya tidak tenggelam di antara titik musuh biasa.
      const pulse = 4 + Math.sin(game.time * 5.5) * 1.4;
      ctx.fillStyle = 'rgba(255,77,109,.30)';
      ctx.beginPath(); ctx.arc(x + game.boss.x * sx, y + game.boss.y * sy, pulse + 3.5, 0, TAU); ctx.fill();
      ctx.fillStyle = game.boss.isCursedKingBoss ? '#ff243f' : '#ff4d6d';
      ctx.beginPath(); ctx.arc(x + game.boss.x * sx, y + game.boss.y * sy, pulse, 0, TAU); ctx.fill();
    }
    const mp=game.player;
    if(mp.character==='shadow'){
      ctx.fillStyle='#bb86ff';
      for(const clone of mp.shadowClones||[]){ctx.beginPath();ctx.arc(x+clone.x*sx,y+clone.y*sy,2.4,0,TAU);ctx.fill();}
    }
    if(mp.character==='engineer'){
      ctx.fillStyle='#62e8ff';
      for(const asset of [...(mp.turrets||[]),...(mp.warFactories||[])]){if(asset.dead)continue;ctx.fillRect(x+asset.x*sx-1.6,y+asset.y*sy-1.6,3.2,3.2);}
      ctx.fillStyle='#72ffcc';
      if(mp.nanoCore){ctx.beginPath();ctx.arc(x+mp.nanoCore.x*sx,y+mp.nanoCore.y*sy,3.4,0,TAU);ctx.fill();}
      for(const drone of mp.drones||[]){if(drone.dead)continue;ctx.fillRect(x+drone.x*sx-1,y+drone.y*sy-1,2,2);}
    }
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(x + game.player.x * sx, y + game.player.y * sy, 3.2, 0, TAU); ctx.fill();
    ctx.font = '800 9px Inter, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(220,248,255,.72)';
    ctx.fillText('PETA VOID', x + 7, y + 12);
    ctx.restore();
  }


  function drawCorpses() {
    if(!game?.corpses?.length)return;
    for(const corpse of game.corpses){
      const alpha=clamp(corpse.life/Math.max(1,corpse.maxLife||15),.18,.72);
      ctx.save();ctx.translate(corpse.x,corpse.y);ctx.globalAlpha=alpha;
      ctx.strokeStyle=corpse.isBoss?'#d0a7ff':'#587a61';ctx.lineWidth=corpse.isBoss?3:2;
      ctx.beginPath();ctx.arc(0,0,corpse.r+Math.sin(game.time*3+corpse.x)*2,0,TAU);ctx.stroke();
      ctx.fillStyle=corpse.isBoss?'rgba(126,78,160,.28)':'rgba(45,95,58,.24)';ctx.beginPath();ctx.arc(0,0,corpse.r,0,TAU);ctx.fill();
      ctx.fillStyle=corpse.isBoss?'#e2c8ff':'#8dc89a';ctx.beginPath();ctx.arc(-corpse.r*.28,-2,2.1,0,TAU);ctx.arc(corpse.r*.28,-2,2.1,0,TAU);ctx.fill();
      ctx.strokeStyle=ctx.fillStyle;ctx.beginPath();ctx.moveTo(-corpse.r*.35,corpse.r*.35);ctx.lineTo(corpse.r*.35,corpse.r*.35);ctx.stroke();
      ctx.restore();
    }
  }

  function drawNecroArmy() {
    const p=game.player;
    if(p.character!=='necromancer'||!p.necroArmy?.length)return;
    const margin=140;
    const left=game.camera.x-vw/2-margin,right=game.camera.x+vw/2+margin;
    const top=game.camera.y-vh/2-margin,bottom=game.camera.y+vh/2+margin;
    for(const ally of p.necroArmy){
      if(ally.dead||ally.x<left||ally.x>right||ally.y<top||ally.y>bottom)continue;
      ctx.save();ctx.translate(ally.x,ally.y);ctx.rotate(ally.angle||0);
      ctx.globalAlpha=.88;ctx.shadowColor=ally.color;ctx.shadowBlur=ally.hit>0?24:p.monarchTime>0?20:10;
      ctx.fillStyle=ally.hit>0?'#ffffff':ally.color;
      if(ally.commander){
        ctx.beginPath();ctx.moveTo(ally.r*1.15,0);ctx.lineTo(0,-ally.r);ctx.lineTo(-ally.r*.85,-ally.r*.45);ctx.lineTo(-ally.r*.6,0);ctx.lineTo(-ally.r*.85,ally.r*.45);ctx.lineTo(0,ally.r);ctx.closePath();ctx.fill();
        ctx.strokeStyle='#f0dcff';ctx.lineWidth=2;ctx.stroke();
      }else if(ally.bossShadow){
        ctx.globalAlpha=.94;ctx.lineWidth=4;ctx.strokeStyle='#e2ffe9';
        if(ally.bossHealer){ctx.beginPath();ctx.arc(0,0,ally.r*.78,0,TAU);ctx.fill();ctx.stroke();ctx.beginPath();ctx.moveTo(-ally.r*.42,0);ctx.lineTo(ally.r*.42,0);ctx.moveTo(0,-ally.r*.42);ctx.lineTo(0,ally.r*.42);ctx.stroke();}
        else if(ally.bossTank){ctx.fillRect(-ally.r*.82,-ally.r*.72,ally.r*1.64,ally.r*1.44);ctx.strokeRect(-ally.r*.82,-ally.r*.72,ally.r*1.64,ally.r*1.44);}
        else{ctx.beginPath();ctx.moveTo(ally.r*1.05,0);ctx.lineTo(ally.r*.18,-ally.r);ctx.lineTo(-ally.r*.9,-ally.r*.62);ctx.lineTo(-ally.r*.72,0);ctx.lineTo(-ally.r*.9,ally.r*.62);ctx.lineTo(ally.r*.18,ally.r);ctx.closePath();ctx.fill();ctx.stroke();}
      }else if(ally.healer){
        ctx.beginPath();ctx.arc(0,0,ally.r*.82,0,TAU);ctx.fill();ctx.strokeStyle='#effff4';ctx.lineWidth=2;ctx.stroke();ctx.beginPath();ctx.moveTo(-ally.r*.45,0);ctx.lineTo(ally.r*.45,0);ctx.moveTo(0,-ally.r*.45);ctx.lineTo(0,ally.r*.45);ctx.stroke();
      }else if(ally.tank){
        ctx.fillRect(-ally.r*.72,-ally.r*.62,ally.r*1.44,ally.r*1.24);
        ctx.fillStyle='#15261a';ctx.beginPath();ctx.arc(ally.r*.18,0,ally.r*.34,0,TAU);ctx.fill();
        ctx.strokeStyle=ally.color;ctx.lineWidth=3;ctx.strokeRect(-ally.r*.72,-ally.r*.62,ally.r*1.44,ally.r*1.24);
      }else if(ally.ranged){
        ctx.beginPath();ctx.moveTo(ally.r,0);ctx.lineTo(-ally.r*.7,-ally.r*.72);ctx.lineTo(-ally.r*.45,0);ctx.lineTo(-ally.r*.7,ally.r*.72);ctx.closePath();ctx.fill();
        ctx.strokeStyle=ally.mage?'#dfc6ff':'#d2ffe0';ctx.lineWidth=1.5;ctx.stroke();
      }else{
        ctx.beginPath();ctx.moveTo(ally.r,0);ctx.lineTo(0,-ally.r);ctx.lineTo(-ally.r*.8,0);ctx.lineTo(0,ally.r);ctx.closePath();ctx.fill();
        ctx.fillStyle='#142319';ctx.beginPath();ctx.arc(-ally.r*.08,0,ally.r*.3,0,TAU);ctx.fill();
      }
      ctx.restore();
      if(ally.hp<ally.maxHp){ctx.save();ctx.fillStyle='rgba(0,0,0,.55)';ctx.fillRect(ally.x-ally.r,ally.y-ally.r-8,ally.r*2,3);ctx.fillStyle=ally.color;ctx.fillRect(ally.x-ally.r,ally.y-ally.r-8,ally.r*2*clamp(ally.hp/ally.maxHp,0,1),3);ctx.restore();}
    }
  }

  function drawEngineerTechnology() {
    const p=game.player;
    if(p.character!=='engineer')return;
    const tech=engineerTechRatio(p);
    const pulse=.5+.5*Math.sin(game.time*4);
    const assets=[...(p.turrets||[]),...(p.warFactories||[])];
    if(p.nanoCore)assets.push(p.nanoCore);

    // As the run grows, the map visibly becomes a connected futuristic base.
    ctx.save();
    ctx.globalAlpha=.10+tech*.13;
    ctx.strokeStyle=p.genesisTime>0?'#ffffff':'#62e8ff';
    ctx.lineWidth=1.2+tech*1.8;
    ctx.setLineDash([7,10]);
    const hub=p.nanoCore||p;
    for(const asset of assets){
      if(!asset||asset.dead||distance(hub.x,hub.y,asset.x,asset.y)>1250)continue;
      ctx.beginPath();ctx.moveTo(hub.x,hub.y);ctx.lineTo(asset.x,asset.y);ctx.stroke();
    }
    ctx.setLineDash([]);ctx.restore();

    for(const bp of p.blueprints||[]){
      const ratio=clamp(bp.progress/Math.max(1,bp.need),0,1);
      ctx.save();ctx.translate(bp.x,bp.y);ctx.globalAlpha=.30+.35*pulse;
      ctx.strokeStyle='#72ffcc';ctx.lineWidth=2;ctx.setLineDash([4,5]);
      ctx.strokeRect(-13,-13,26,26);ctx.setLineDash([]);
      ctx.fillStyle='rgba(114,255,204,.16)';ctx.fillRect(-11,9,22*ratio,3);
      ctx.font='800 8px Inter, sans-serif';ctx.textAlign='center';ctx.fillStyle='#baffdf';ctx.fillText(`BLUEPRINT ${Math.floor(ratio*100)}%`,0,-18);ctx.restore();
    }

    if(p.nanoCore){
      const c=p.nanoCore,ratio=clamp(c.hp/c.maxHp,0,1);
      ctx.save();ctx.translate(c.x,c.y);ctx.shadowColor='#72ffcc';ctx.shadowBlur=p.genesisTime>0?46:28;
      ctx.fillStyle='#103e42';ctx.beginPath();ctx.arc(0,0,c.r,0,TAU);ctx.fill();
      ctx.strokeStyle=p.genesisTime>0?'#ffffff':'#72ffcc';ctx.lineWidth=4;ctx.beginPath();ctx.arc(0,0,c.r+4+pulse*3,0,TAU);ctx.stroke();
      for(let n=0;n<6;n++){const a=game.time*.45+n*TAU/6;ctx.fillStyle='#62e8ff';ctx.fillRect(Math.cos(a)*(c.r+10)-3,Math.sin(a)*(c.r+10)-3,6,6);}
      ctx.fillStyle='#e9ffff';ctx.beginPath();ctx.arc(0,0,8+pulse*3,0,TAU);ctx.fill();ctx.restore();
      drawEngineerAssetBar(c,'NANO CORE',ratio,'#72ffcc');
    }

    for(const t of p.turrets||[]){
      if(t.dead)continue;
      const tier=t.tier||1,ratio=clamp(t.hp/t.maxHp,0,1);
      ctx.save();ctx.translate(t.x,t.y);ctx.rotate(t.angle||0);
      ctx.shadowColor=tier>=8?'#ffffff':tier>=5?'#72ffcc':'#62e8ff';ctx.shadowBlur=t.hit>0?32:18+tier*2;
      ctx.fillStyle=t.hit>0?'#ffffff':tier>=8?'#dfffff':tier>=5?'#72ffcc':'#328fa3';
      if(tier<=2){ctx.fillRect(-11,-10,22,20);}
      else if(tier<=4){ctx.beginPath();ctx.moveTo(15,0);ctx.lineTo(5,-13);ctx.lineTo(-13,-10);ctx.lineTo(-13,10);ctx.lineTo(5,13);ctx.closePath();ctx.fill();}
      else{ctx.beginPath();for(let n=0;n<8;n++){const a=n*TAU/8,r=n%2?11:17;const px=Math.cos(a)*r,py=Math.sin(a)*r;n?ctx.lineTo(px,py):ctx.moveTo(px,py);}ctx.closePath();ctx.fill();}
      ctx.fillStyle='#071923';ctx.beginPath();ctx.arc(0,0,6,0,TAU);ctx.fill();
      ctx.fillStyle=tier>=7?'#ffffff':'#b9fbff';ctx.fillRect(5,-3,18+tier*3,6);
      if(tier>=6){ctx.strokeStyle='#72ffcc';ctx.lineWidth=2;ctx.beginPath();ctx.arc(0,0,20+pulse*3,0,TAU);ctx.stroke();}
      ctx.restore();
      if(!t.mini)drawEngineerAssetBar(t,ENGINEER_TURRET_NAMES[Math.min(7,tier-1)],ratio,tier>=5?'#72ffcc':'#62e8ff');
    }

    for(const d of p.drones||[]){
      if(d.dead)continue;
      const tier=d.tier||1;
      ctx.save();ctx.translate(d.x,d.y);ctx.rotate(d.angle||game.time*2+d.phase);
      ctx.shadowColor=tier>=9?'#ffffff':'#72ffcc';ctx.shadowBlur=10+tier;
      ctx.fillStyle=tier>=9?'#ffffff':tier>=5?'#72ffcc':'#62e8ff';
      ctx.beginPath();ctx.moveTo(10+d.r*.2,0);ctx.lineTo(-5,-7);ctx.lineTo(-2,0);ctx.lineTo(-5,7);ctx.closePath();ctx.fill();
      if(tier>=3){ctx.fillStyle='#6c78ff';ctx.beginPath();ctx.arc(-5,0,2.5,0,TAU);ctx.fill();}
      ctx.restore();
    }

    for(const sat of p.satellites||[]){
      if(sat.dead)continue;
      ctx.save();ctx.translate(sat.x,sat.y);ctx.rotate(sat.angle+game.time);
      ctx.shadowColor='#62e8ff';ctx.shadowBlur=20;ctx.fillStyle='#dffcff';ctx.fillRect(-6,-4,12,8);
      ctx.fillStyle='#4f7cff';ctx.fillRect(-21,-3,12,6);ctx.fillRect(9,-3,12,6);
      ctx.strokeStyle='#72ffcc';ctx.lineWidth=1.5;ctx.beginPath();ctx.arc(0,0,15+sat.tier,0,TAU);ctx.stroke();ctx.restore();
    }

    if(p.vehicle&&!p.vehicleActive&&!p.vehicle.dead){
      const v=p.vehicle;ctx.save();ctx.translate(v.x,v.y);ctx.rotate(v.angle||0);ctx.shadowColor='#62e8ff';ctx.shadowBlur=24;
      ctx.fillStyle='#274e5d';ctx.fillRect(-v.r,-v.r*.62,v.r*2,v.r*1.24);ctx.fillStyle='#b9fbff';ctx.fillRect(0,-4,v.r*1.2,8);
      ctx.strokeStyle='#72ffcc';ctx.lineWidth=3;ctx.strokeRect(-v.r,-v.r*.62,v.r*2,v.r*1.24);ctx.restore();
      drawEngineerAssetBar(v,ENGINEER_VEHICLE_NAMES[Math.min(7,v.tier-1)],clamp(v.hp/v.maxHp,0,1),'#62e8ff');
    }

    for(const wf of p.warFactories||[]){
      if(wf.dead)continue;
      ctx.save();ctx.translate(wf.x,wf.y);ctx.rotate(wf.angle||0);ctx.shadowColor='#6c78ff';ctx.shadowBlur=34;
      ctx.fillStyle='#29356f';ctx.fillRect(-wf.r,-wf.r*.60,wf.r*2,wf.r*1.2);
      ctx.fillStyle='#62e8ff';ctx.fillRect(wf.r*.05,-5,wf.r*1.15,10);
      ctx.strokeStyle='#b9fbff';ctx.lineWidth=3;ctx.strokeRect(-wf.r,-wf.r*.60,wf.r*2,wf.r*1.2);
      for(let n=-1;n<=1;n+=2){ctx.fillStyle='#101b3f';ctx.beginPath();ctx.arc(-wf.r*.55,n*wf.r*.62,wf.r*.22,0,TAU);ctx.fill();}
      ctx.restore();drawEngineerAssetBar(wf,'MOBILE WAR FACTORY',clamp(wf.hp/wf.maxHp,0,1),'#6c78ff');
    }
  }

  function drawEngineerAssetBar(asset,label,ratio,color){
    ctx.save();ctx.textAlign='center';ctx.font='900 8px Inter, sans-serif';ctx.fillStyle='#dffcff';ctx.globalAlpha=.85;ctx.fillText(label,asset.x,asset.y-(asset.r||15)-13);
    const w=Math.max(26,(asset.r||15)*2);ctx.fillStyle='rgba(0,0,0,.58)';ctx.fillRect(asset.x-w/2,asset.y-(asset.r||15)-9,w,3);
    ctx.fillStyle=color;ctx.fillRect(asset.x-w/2,asset.y-(asset.r||15)-9,w*clamp(ratio,0,1),3);ctx.restore();
  }

  function drawPlayer() {
    const p=game.player,aim=pointerToWorld(),a=angleTo(p.x,p.y,aim.x,aim.y);
    const active=p.character==='ship'?p.overdriveTime>0:
      p.character==='tank'?p.fortressTime>0||p.bulwarkTime>0:
      p.character==='shadow'?p.shadowShurikenTime>0||game.fields.some(f=>f.type==='shadowUltTrail'):
      p.character==='sorcerer'?p.infinityActive||p.redModeTime>0||p.bluePhase!=='idle':
      p.character==='necromancer'?p.monarchTime>0||p.necroArmy.length>0:
      p.character==='fighter'?p.jackpotTime>0||p.counterGuardTime>0||p.lastStandTime>0:
      p.character==='guardian'?p.guardianManifestTime>0||p.astralOverdriveTime>0||guardianSyncRatio(p)>=.999:
      p.character==='engineer'?p.genesisTime>0||p.omegaIndustryTime>0||!!p.vehicleActive:
      p.trueKingTime>0||p.shrineTime>0||p.worldChantTime>0||p.worldChantReadyTime>0;

    ctx.save();
    if(active){ctx.globalAlpha=.24+Math.sin(game.time*12)*.06;ctx.strokeStyle=p.character==='tank'?'#ffb84d':p.character==='shadow'?'#bb86ff':p.character==='sorcerer'?'#7da9ff':p.character==='necromancer'?'#7dff9b':p.character==='fighter'?'#ff5577':p.character==='guardian'?'#63e7ff':p.character==='engineer'?'#72ffcc':p.character==='cursedking'?'#ff243f':'#ffcf66';ctx.lineWidth=5;ctx.beginPath();ctx.arc(p.x,p.y,40+Math.sin(game.time*8)*6,0,TAU);ctx.stroke();}
    if(p.barrier>0){ctx.globalAlpha=.38;ctx.strokeStyle=p.character==='tank'?'#ffd37a':p.character==='necromancer'?'#8dff9e':p.character==='engineer'?'#72ffcc':'#6ff6ff';ctx.lineWidth=p.character==='tank'?5:3;ctx.beginPath();ctx.arc(p.x,p.y,p.r+18+Math.sin(game.time*5)*2,0,TAU);ctx.stroke();}
    if(p.character==='sorcerer'&&p.infinityActive){const r=infinityRadius(p);ctx.globalAlpha=.22;ctx.fillStyle='#7da9ff';ctx.beginPath();ctx.arc(p.x,p.y,r,0,TAU);ctx.fill();ctx.globalAlpha=.7;ctx.strokeStyle='#c8ddff';ctx.lineWidth=2;ctx.beginPath();ctx.arc(p.x,p.y,r+Math.sin(game.time*7)*3,0,TAU);ctx.stroke();}
    ctx.restore();

    ctx.save();ctx.translate(p.x,p.y);ctx.rotate(a);ctx.globalAlpha=p.invuln>0&&Math.floor(p.invuln*14)%2===0?.5:1;
    if(p.character==='tank'){
      ctx.shadowColor=active?'#fff0a6':'#ffb84d';ctx.shadowBlur=active?34:20;ctx.fillStyle=active?'#ffd37a':'#ff9f43';ctx.fillRect(-18,-15,34,30);ctx.fillStyle='#38210c';ctx.fillRect(-23,-20,38,7);ctx.fillRect(-23,13,38,7);ctx.fillStyle='#fff0a6';ctx.beginPath();ctx.arc(2,0,10,0,TAU);ctx.fill();ctx.fillStyle='#4a2b0e';ctx.fillRect(5,-4,31,8);ctx.fillStyle='#fff';ctx.fillRect(31,-2,8,4);
    }else if(p.character==='shadow'){
      ctx.shadowColor='#09060e';ctx.shadowBlur=p.shadowShurikenTime>0?38:24;ctx.fillStyle=p.shadowShurikenTime>0?'#d9c5ee':'#5f4177';ctx.beginPath();ctx.moveTo(18,0);ctx.lineTo(-6,-13);ctx.lineTo(-17,-7);ctx.lineTo(-10,0);ctx.lineTo(-17,7);ctx.lineTo(-6,13);ctx.closePath();ctx.fill();ctx.fillStyle='#120b21';ctx.beginPath();ctx.arc(-3,0,8,0,TAU);ctx.fill();ctx.strokeStyle='#f4ecff';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(2,-11);ctx.lineTo(21,-22);ctx.moveTo(2,11);ctx.lineTo(21,22);ctx.stroke();
      if(p.postDashTimer>0){ctx.globalAlpha=.45;ctx.strokeStyle='#fff';ctx.beginPath();ctx.arc(0,0,24+Math.sin(game.time*18)*3,0,TAU);ctx.stroke();}
    }else if(p.character==='sorcerer'){
      ctx.shadowColor='#7da9ff';ctx.shadowBlur=active?34:20;ctx.fillStyle='#e8efff';ctx.beginPath();ctx.arc(0,0,14,0,TAU);ctx.fill();ctx.fillStyle='#17234a';ctx.beginPath();ctx.arc(0,0,9,0,TAU);ctx.fill();ctx.strokeStyle='#9dbdff';ctx.lineWidth=2;ctx.beginPath();ctx.arc(0,0,19,0,TAU);ctx.stroke();ctx.beginPath();ctx.moveTo(-13,-13);ctx.lineTo(13,13);ctx.moveTo(-13,13);ctx.lineTo(13,-13);ctx.stroke();ctx.fillStyle=p.basicCycle===2?'#ff536f':'#4f8fff';ctx.beginPath();ctx.arc(7,-5,3.5,0,TAU);ctx.fill();
    }else if(p.character==='necromancer'){
      ctx.shadowColor=p.monarchTime>0?'#d0a7ff':'#7dff9b';ctx.shadowBlur=p.monarchTime>0?42:24;
      ctx.fillStyle=p.monarchTime>0?'#d7bcff':'#9be8b0';ctx.beginPath();ctx.moveTo(18,0);ctx.lineTo(4,-15);ctx.lineTo(-13,-12);ctx.lineTo(-18,0);ctx.lineTo(-13,12);ctx.lineTo(4,15);ctx.closePath();ctx.fill();
      ctx.fillStyle='#0e1d13';ctx.beginPath();ctx.arc(-1,0,9,0,TAU);ctx.fill();
      ctx.strokeStyle='#7dff9b';ctx.lineWidth=2;ctx.beginPath();ctx.arc(0,0,20+Math.sin(game.time*5)*1.5,0,TAU);ctx.stroke();
      ctx.fillStyle='#dfffe8';ctx.beginPath();ctx.arc(7,-4,3,0,TAU);ctx.fill();
      ctx.strokeStyle='#d0a7ff';ctx.beginPath();ctx.moveTo(-11,-16);ctx.lineTo(-4,-24);ctx.lineTo(3,-16);ctx.stroke();
    }else if(p.character==='fighter'){
      const jackpot=p.jackpotTime>0,last=p.lastStandTime>0,counter=p.counterGuardTime>0;
      ctx.shadowColor=last?'#ffffff':jackpot?'#ffcc55':'#ff335f';ctx.shadowBlur=last?46:jackpot?38:24;
      ctx.fillStyle=last?'#fff0f3':jackpot?'#ffd36b':'#ff5577';
      ctx.beginPath();ctx.arc(0,0,15,0,TAU);ctx.fill();
      ctx.fillStyle='#1a060b';ctx.beginPath();ctx.arc(-3,0,9,0,TAU);ctx.fill();
      ctx.fillStyle='#ffffff';ctx.fillRect(5,-4,12,8);
      ctx.strokeStyle=counter?'#ffffff':'#ff9bad';ctx.lineWidth=3;
      ctx.beginPath();ctx.moveTo(-5,-13);ctx.lineTo(13,-21);ctx.moveTo(-5,13);ctx.lineTo(13,21);ctx.stroke();
      if(last){ctx.strokeStyle='#ff335f';ctx.lineWidth=4;ctx.beginPath();ctx.arc(0,0,23+Math.sin(game.time*18)*3,0,TAU);ctx.stroke();}
    }else if(p.character==='cursedking'){
      const king=p.trueKingTime>0,shrine=p.shrineTime>0,chant=p.worldChantTime>0||p.worldChantReadyTime>0;
      ctx.shadowColor=chant?'#fff0d4':king?'#ffffff':'#ff243f';ctx.shadowBlur=chant?48:shrine?52:king?42:28;
      ctx.fillStyle=king?'#f7f0ee':'#d9c4bc';ctx.beginPath();ctx.arc(0,0,15,0,TAU);ctx.fill();
      ctx.fillStyle='#260307';ctx.beginPath();ctx.arc(-2,0,10,0,TAU);ctx.fill();
      ctx.fillStyle='#ff243f';ctx.fillRect(5,-5,13,4);ctx.fillRect(5,2,13,4);
      ctx.strokeStyle=king?'#ffffff':'#ff5266';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(-10,-15);ctx.lineTo(10,-23);ctx.moveTo(-10,15);ctx.lineTo(10,23);ctx.stroke();
      ctx.strokeStyle='#2a050b';ctx.lineWidth=4;ctx.beginPath();ctx.arc(0,0,22+Math.sin(game.time*9)*2,0,TAU);ctx.stroke();
    }else if(p.character==='guardian'){
      const perfect=guardianSyncRatio(p)>=.999;
      ctx.shadowColor=perfect?'#ffffff':'#63e7ff';ctx.shadowBlur=perfect?40:24;
      ctx.fillStyle=perfect?'#e9fdff':'#63e7ff';
      ctx.beginPath();ctx.moveTo(20,0);ctx.lineTo(-8,-13);ctx.lineTo(-16,0);ctx.lineTo(-8,13);ctx.closePath();ctx.fill();
      ctx.fillStyle='#071a22';ctx.beginPath();ctx.arc(-2,0,7,0,TAU);ctx.fill();
      ctx.strokeStyle='#dffcff';ctx.lineWidth=2;ctx.beginPath();ctx.arc(0,0,20,0,TAU);ctx.stroke();
    }else{
      ctx.shadowColor=p.overdriveTime>0?'#ffcf66':'#6ff6ff';ctx.shadowBlur=p.overdriveTime>0?38:22;ctx.fillStyle=p.overdriveTime>0?'#fff0a6':'#6ff6ff';ctx.beginPath();ctx.moveTo(23,0);ctx.lineTo(-13,-13);ctx.lineTo(-7,0);ctx.lineTo(-13,13);ctx.closePath();ctx.fill();ctx.fillStyle='#05111e';ctx.beginPath();ctx.arc(-1,0,6,0,TAU);ctx.fill();ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(6,0,2.7,0,TAU);ctx.fill();
    }
    ctx.restore();

    if(p.character==='fighter'){
      const count=Math.min(12,p.shieldLayers||0);
      for(let i=0;i<count;i++){
        const sa=-Math.PI/2+i/Math.max(1,count)*TAU+game.time*.12;
        const rr=p.r+24+Math.floor(i/6)*9;
        ctx.save();ctx.translate(p.x+Math.cos(sa)*rr,p.y+Math.sin(sa)*rr);ctx.rotate(sa);
        ctx.shadowColor='#ff9bad';ctx.shadowBlur=10;ctx.fillStyle=p.lastStandTime>0?'#ffffff':'#ff9bad';
        ctx.beginPath();ctx.moveTo(-5,-7);ctx.lineTo(7,0);ctx.lineTo(-5,7);ctx.closePath();ctx.fill();ctx.restore();
      }
    }

    if(p.character==='guardian'){
      const scale=p.guardianScale||1;
      const perfect=guardianSyncRatio(p)>=.999;
      ctx.save();ctx.translate(p.guardianX,p.guardianY);ctx.rotate(p.guardianAngle||0);ctx.scale(scale,scale);
      ctx.globalAlpha=.72+(p.astralOverdriveTime>0?.20:0);
      ctx.shadowColor=perfect?'#ffffff':'#63e7ff';ctx.shadowBlur=perfect?46:30;
      ctx.fillStyle=perfect?'#ffffff':p.guardianManifestTime>0?'#b8f6ff':'#339bb0';
      ctx.beginPath();ctx.moveTo(22,0);ctx.lineTo(5,-17);ctx.lineTo(-14,-12);ctx.lineTo(-20,0);ctx.lineTo(-14,12);ctx.lineTo(5,17);ctx.closePath();ctx.fill();
      ctx.fillStyle='#071a22';ctx.beginPath();ctx.arc(-1,0,9,0,TAU);ctx.fill();
      ctx.strokeStyle='#dffcff';ctx.lineWidth=3;ctx.beginPath();ctx.arc(0,0,22,0,TAU);ctx.stroke();
      ctx.restore();
      if(p.timeStopTime>0){
        ctx.save();ctx.globalAlpha=.18;ctx.fillStyle='#63e7ff';ctx.beginPath();ctx.arc(p.x,p.y,520+Math.sin(game.time*4)*18,0,TAU);ctx.fill();ctx.restore();
      }
    }

    if(p.shadowClones?.length){
      const qLevel=Math.max(1,p.skills.nova.level||1);
      const tauntRadius=190+qLevel*12+(p.markMastery||0)*6;
      for(let i=0;i<p.shadowClones.length;i++){
        const clone=p.shadowClones[i];
        ctx.save();
        ctx.globalAlpha=.07+.025*Math.sin(game.time*5+i);
        ctx.fillStyle='#9a6dc1';
        ctx.beginPath();ctx.arc(clone.x,clone.y,tauntRadius,0,TAU);ctx.fill();
        ctx.restore();

        ctx.save();
        ctx.translate(clone.x,clone.y);
        ctx.rotate(clone.angle||0);
        ctx.globalAlpha=.48+.16*Math.sin(game.time*7+i)+(clone.flash||0)*.8;
        ctx.shadowColor=(clone.flash||0)>0?'#d8bdff':'#08050d';ctx.shadowBlur=(clone.flash||0)>0?38:26;
        ctx.fillStyle=(clone.flash||0)>0?'#b98cdb':'#100b17';
        ctx.beginPath();ctx.moveTo(19,0);ctx.lineTo(-5,-14);ctx.lineTo(-18,-7);ctx.lineTo(-10,0);ctx.lineTo(-18,7);ctx.lineTo(-5,14);ctx.closePath();ctx.fill();
        ctx.strokeStyle='#b986dd';ctx.lineWidth=2.2;ctx.stroke();
        ctx.fillStyle='#eadbff';
        ctx.beginPath();ctx.moveTo(4,-9);ctx.lineTo(18,-17);ctx.lineTo(9,-3);ctx.closePath();ctx.fill();
        ctx.restore();

        ctx.save();
        ctx.textAlign='center';ctx.font='900 9px Inter, sans-serif';ctx.fillStyle='#d9b8ff';ctx.globalAlpha=.8;
        ctx.fillText(`D${i+1} · ${Math.ceil(clone.life||0)}s · Q${qLevel}${qLevel<2?' IDLE':qLevel===2?' SLOW':qLevel===3?' STRIKE':' POISON'}`,clone.x,clone.y-24);
        ctx.restore();
      }
    }
    if(p.character==='shadow'&&p.shadowShurikenTime>0){
      const level=Math.max(1,p.skills.overdrive.level);
      const count=Math.min(20,3+Math.floor(level*1.5));
      const radius=82+level*5;
      for(let i=0;i<count;i++){
        const ring=i>=10?1:0;
        const rr=radius+ring*(48+level*2);
        const sa=game.time*(2.8+level*.04)+i/count*TAU+(ring?Math.PI/count:0);
        const sx=p.x+Math.cos(sa)*rr,sy=p.y+Math.sin(sa)*rr;
        ctx.save();ctx.translate(sx,sy);ctx.rotate(-game.time*12+i);
        ctx.shadowColor='#bb86ff';ctx.shadowBlur=14;ctx.fillStyle='#d8bdff';
        ctx.beginPath();ctx.moveTo(0,-10);ctx.lineTo(5,0);ctx.lineTo(0,10);ctx.lineTo(-5,0);ctx.closePath();ctx.fill();
        ctx.restore();
      }
    }
    if(p.character==='sorcerer'&&p.purpleAiming){
      const guideLength=1150+p.skills.tempest.level*45;
      const gx=p.x+Math.cos(p.purpleAim)*guideLength;
      const gy=p.y+Math.sin(p.purpleAim)*guideLength;
      ctx.save();
      ctx.globalAlpha=p.purpleReady?.92:.58;
      ctx.strokeStyle=p.purpleReady?'#f2d9ff':'#b567ff';
      ctx.lineWidth=p.purpleReady?5:3;
      ctx.setLineDash(p.purpleReady?[18,10]:[10,12]);
      ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(gx,gy);ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle='rgba(181,103,255,.18)';
      ctx.beginPath();ctx.arc(gx,gy,42+p.skills.tempest.level*5,0,TAU);ctx.fill();
      ctx.strokeStyle='#d59cff';ctx.lineWidth=3;
      ctx.beginPath();ctx.arc(gx,gy,42+p.skills.tempest.level*5,0,TAU);ctx.stroke();
      ctx.restore();
    }

    if(p.character==='sorcerer'&&p.bluePhase!=='idle'){
      const level=Math.max(1,p.skills.singularity.level||1);
      const scaling=getBlueScaling(level,p);
      if(p.bluePhase==='orbit'){
        // Geometri identik dengan logic — lihat blueOrbitGeometry().
        const geo=blueOrbitGeometry(p,level,scaling);
        const count=geo.count;
        const orbitDistance=geo.orbitDistance;
        const blueRadius=geo.blueRadius;
        const suctionRadius=geo.suctionRadius;
        for(let i=0;i<count;i++){
          const oa=game.time*geo.angularSpeed+i*TAU/count;
          const bx=p.x+Math.cos(oa)*orbitDistance;
          const by=p.y+Math.sin(oa)*orbitDistance;
          ctx.save();
          ctx.globalAlpha=.12;ctx.fillStyle='#4f8fff';ctx.beginPath();ctx.arc(bx,by,suctionRadius,0,TAU);ctx.fill();
          ctx.globalAlpha=.32;ctx.strokeStyle='#8cb7ff';ctx.lineWidth=3;ctx.beginPath();ctx.arc(bx,by,suctionRadius,0,TAU);ctx.stroke();
          ctx.globalAlpha=1;ctx.shadowColor='#4f8fff';ctx.shadowBlur=38;ctx.fillStyle='#4f8fff';ctx.beginPath();ctx.arc(bx,by,blueRadius,0,TAU);ctx.fill();
          ctx.strokeStyle='#d5e4ff';ctx.lineWidth=3;ctx.beginPath();ctx.arc(bx,by,blueRadius*.72,0,TAU);ctx.stroke();
          ctx.restore();
        }
      }else{
        const elapsed=1-clamp(p.bluePhaseTime/Math.max(.01,p.blueAnchorMax),0,1);
        const growth=.45+.55*Math.min(1,elapsed/.22);
        const anchorGeo=blueAnchorGeometry(p,level,scaling,growth);
        const coreRadius=anchorGeo.coreRadius;
        const suctionRadius=anchorGeo.suctionRadius;
        const pulse=1+Math.sin(game.time*8)*.035;
        ctx.save();
        ctx.globalAlpha=.14;ctx.fillStyle='#315dcc';ctx.beginPath();ctx.arc(p.blueAnchorX,p.blueAnchorY,suctionRadius,0,TAU);ctx.fill();
        ctx.globalAlpha=.5;ctx.strokeStyle='#8cb7ff';ctx.lineWidth=4;ctx.beginPath();ctx.arc(p.blueAnchorX,p.blueAnchorY,suctionRadius*pulse,0,TAU);ctx.stroke();
        for(let ring=0;ring<3;ring++){
          ctx.globalAlpha=.35-ring*.08;ctx.strokeStyle=ring%2?'#d5e4ff':'#4f8fff';ctx.lineWidth=3;
          ctx.beginPath();ctx.arc(p.blueAnchorX,p.blueAnchorY,coreRadius*(1.45+ring*.42)+Math.sin(game.time*(5+ring))*8,game.time*(ring%2?-.8:.9),game.time*(ring%2?-.8:.9)+Math.PI*1.45);ctx.stroke();
        }
        ctx.globalAlpha=1;ctx.shadowColor='#4f8fff';ctx.shadowBlur=55;ctx.fillStyle='#244fb8';ctx.beginPath();ctx.arc(p.blueAnchorX,p.blueAnchorY,coreRadius,0,TAU);ctx.fill();
        ctx.fillStyle='#071329';ctx.beginPath();ctx.arc(p.blueAnchorX,p.blueAnchorY,coreRadius*.58,0,TAU);ctx.fill();
        ctx.strokeStyle='#e2ecff';ctx.lineWidth=4;ctx.beginPath();ctx.arc(p.blueAnchorX,p.blueAnchorY,coreRadius*.76,0,TAU);ctx.stroke();
        ctx.restore();
      }
    }

    if(p.aura>0){const r=72+p.aura*10+(p.character==='tank'?12:0);ctx.save();ctx.globalAlpha=.12;ctx.fillStyle=p.character==='tank'?'#ffb84d':p.character==='shadow'?'#7b46b8':p.character==='sorcerer'?'#5f78ff':'#a875ff';ctx.beginPath();ctx.arc(p.x,p.y,r,0,TAU);ctx.fill();ctx.globalAlpha=.35;ctx.strokeStyle=p.character==='tank'?'#ffd37a':p.character==='shadow'?'#cda8ff':p.character==='sorcerer'?'#9fbaff':'#cdb5ff';ctx.lineWidth=2;ctx.beginPath();ctx.arc(p.x,p.y,r,0,TAU);ctx.stroke();ctx.restore();}
    if(p.orbit>0){for(let i=0;i<p.orbit;i++){const oa=game.time*(1.9+p.orbit*.035)+i/p.orbit*TAU,x=p.x+Math.cos(oa)*(58+p.orbit*4),y=p.y+Math.sin(oa)*(58+p.orbit*4);ctx.shadowColor=p.character==='tank'?'#ffb84d':p.character==='shadow'?'#bb86ff':'#8ffcff';ctx.shadowBlur=14;ctx.fillStyle=ctx.shadowColor;ctx.beginPath();ctx.arc(x,y,6+Math.min(3,p.orbit*.24),0,TAU);ctx.fill();ctx.shadowBlur=0;}}
    if(p.axes>0){const count=Math.min(5,1+Math.floor((p.axes-1)/2)),r=74+p.axes*5+(p.character==='tank'?10:0);for(let i=0;i<count;i++){const oa=-game.time*(1.45+p.axes*.055)+i/count*TAU,x=p.x+Math.cos(oa)*r,y=p.y+Math.sin(oa)*r;ctx.save();ctx.translate(x,y);ctx.rotate(oa+game.time*4);ctx.shadowColor='#ffcf66';ctx.shadowBlur=13;ctx.fillStyle=p.character==='tank'?'#ff9f43':p.character==='shadow'?'#c8a8ff':'#d7edff';ctx.beginPath();ctx.moveTo(-14,-4);ctx.lineTo(5,-11);ctx.lineTo(15,0);ctx.lineTo(5,11);ctx.lineTo(-14,4);ctx.closePath();ctx.fill();ctx.fillStyle='#6f4b26';ctx.fillRect(-4,-3,18,6);ctx.restore();}}
  }

  function drawEnemies() {
    for (const e of game.enemies) {
      if (e.dead) continue;
      ctx.save();
      ctx.translate(e.x, e.y);
      ctx.rotate(e.angle || 0);
      ctx.globalAlpha = e.phaseActive ? 0.28 : 1;
      ctx.shadowColor = e.color;
      ctx.shadowBlur = e.hit > 0 ? 28 : e.elite ? 20 : 12;
      ctx.fillStyle = e.hit > 0 ? '#ffffff' : e.color;

      if (e.type === 'boss') {
        if(e.bossKind==='cursedking'){
          ctx.fillStyle=e.hit>0?'#ffffff':'#d8c4bc';ctx.beginPath();ctx.arc(0,0,e.r*.72,0,TAU);ctx.fill();
          ctx.fillStyle='#260307';ctx.beginPath();ctx.arc(-e.r*.08,0,e.r*.44,0,TAU);ctx.fill();
          ctx.fillStyle='#ff243f';ctx.fillRect(e.r*.08,-e.r*.20,e.r*.72,e.r*.10);ctx.fillRect(e.r*.08,e.r*.10,e.r*.72,e.r*.10);
          ctx.strokeStyle='#ff5266';ctx.lineWidth=6;ctx.beginPath();ctx.moveTo(-e.r*.35,-e.r*.72);ctx.lineTo(e.r*.46,-e.r*1.02);ctx.moveTo(-e.r*.35,e.r*.72);ctx.lineTo(e.r*.46,e.r*1.02);ctx.stroke();
          ctx.strokeStyle='#2a050b';ctx.lineWidth=7;ctx.beginPath();ctx.arc(0,0,e.r*.96,0,TAU);ctx.stroke();
          if(e.shrineTime>0){ctx.globalAlpha=.55;ctx.strokeStyle='#ff243f';ctx.lineWidth=4;ctx.setLineDash([10,7]);ctx.beginPath();ctx.arc(0,0,e.r*1.28+Math.sin(game.time*9)*4,0,TAU);ctx.stroke();ctx.setLineDash([]);}
        } else if (e.bossKind === 'ship') {
          ctx.fillStyle = e.hit > 0 ? '#ffffff' : e.color;
          ctx.beginPath();
          ctx.moveTo(e.r * 1.25, 0);
          ctx.lineTo(-e.r * .72, -e.r * .72);
          ctx.lineTo(-e.r * .38, 0);
          ctx.lineTo(-e.r * .72, e.r * .72);
          ctx.closePath(); ctx.fill();
          ctx.fillStyle = '#07111f';
          ctx.beginPath(); ctx.arc(-e.r*.05,0,e.r*.25,0,TAU); ctx.fill();
          ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3;
          ctx.beginPath(); ctx.moveTo(-e.r*.55,-e.r*.68); ctx.lineTo(e.r*.22,-e.r*.32); ctx.moveTo(-e.r*.55,e.r*.68); ctx.lineTo(e.r*.22,e.r*.32); ctx.stroke();
        } else if (e.bossKind === 'tank') {
          ctx.fillRect(-e.r*.82,-e.r*.72,e.r*1.64,e.r*1.44);
          ctx.fillStyle='#38210c'; ctx.fillRect(-e.r*.98,-e.r*.92,e.r*1.36,e.r*.28); ctx.fillRect(-e.r*.98,e.r*.64,e.r*1.36,e.r*.28);
          ctx.fillStyle='#fff0a6'; ctx.beginPath(); ctx.arc(0,0,e.r*.34,0,TAU); ctx.fill();
          ctx.fillStyle='#4a2b0e'; ctx.fillRect(e.r*.08,-e.r*.09,e.r*1.18,e.r*.18);
        } else if (e.bossKind === 'shadow') {
          ctx.fillStyle = e.hit > 0 ? '#ffffff' : '#5f4177';
          ctx.beginPath(); ctx.arc(0,0,e.r*.92,-Math.PI*.72,Math.PI*.72); ctx.arc(e.r*.30,0,e.r*.62,Math.PI*.72,-Math.PI*.72,true); ctx.closePath(); ctx.fill();
          ctx.strokeStyle='#eadbff';ctx.lineWidth=3;
          ctx.beginPath();ctx.moveTo(e.r*.15,-e.r*.42);ctx.lineTo(e.r*1.02,-e.r*.92);ctx.moveTo(e.r*.15,e.r*.42);ctx.lineTo(e.r*1.02,e.r*.92);ctx.stroke();
        } else if(e.bossKind==='necromancer') {
          ctx.fillStyle=e.hit>0?'#ffffff':'#6ed98d';
          ctx.beginPath();ctx.moveTo(e.r*1.05,0);ctx.lineTo(e.r*.28,-e.r*.92);ctx.lineTo(-e.r*.75,-e.r*.72);ctx.lineTo(-e.r,0);ctx.lineTo(-e.r*.75,e.r*.72);ctx.lineTo(e.r*.28,e.r*.92);ctx.closePath();ctx.fill();
          ctx.fillStyle='#0e1d13';ctx.beginPath();ctx.arc(-e.r*.05,0,e.r*.38,0,TAU);ctx.fill();
          ctx.strokeStyle='#d0a7ff';ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(-e.r*.42,-e.r*.82);ctx.lineTo(0,-e.r*1.28);ctx.lineTo(e.r*.42,-e.r*.82);ctx.stroke();
          ctx.strokeStyle='#7dff9b';ctx.lineWidth=3;ctx.beginPath();ctx.arc(0,0,e.r*.72,0,TAU);ctx.stroke();
        } else if(e.bossKind==='engineer'){
          ctx.fillStyle=e.hit>0?'#ffffff':'#315a68';ctx.fillRect(-e.r*.82,-e.r*.62,e.r*1.64,e.r*1.24);
          ctx.fillStyle='#72ffcc';ctx.fillRect(e.r*.05,-e.r*.10,e.r*1.20,e.r*.20);
          ctx.fillStyle='#0b222b';ctx.beginPath();ctx.arc(-e.r*.12,0,e.r*.32,0,TAU);ctx.fill();
          ctx.strokeStyle='#b9fbff';ctx.lineWidth=4;ctx.strokeRect(-e.r*.82,-e.r*.62,e.r*1.64,e.r*1.24);
          ctx.strokeStyle='#6c78ff';ctx.lineWidth=3;ctx.beginPath();ctx.arc(0,0,e.r*.98+Math.sin(game.time*6)*3,0,TAU);ctx.stroke();
        } else if(e.bossKind==='fighter'){
          ctx.fillStyle=e.hit>0?'#ffffff':'#ff5577';
          ctx.beginPath();ctx.arc(0,0,e.r*.78,0,TAU);ctx.fill();
          ctx.fillStyle='#19060b';ctx.beginPath();ctx.arc(-e.r*.08,0,e.r*.42,0,TAU);ctx.fill();
          ctx.strokeStyle='#ffb0bf';ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(-e.r*.15,-e.r*.70);ctx.lineTo(e.r*.68,-e.r*.95);ctx.moveTo(-e.r*.15,e.r*.70);ctx.lineTo(e.r*.68,e.r*.95);ctx.stroke();
          ctx.strokeStyle='#ff335f';ctx.lineWidth=4;ctx.beginPath();ctx.arc(0,0,e.r*.98,0,TAU);ctx.stroke();
        } else if(e.bossKind==='guardian'){
          ctx.fillStyle=e.hit>0?'#ffffff':'#63e7ff';
          ctx.beginPath();ctx.moveTo(e.r*1.08,0);ctx.lineTo(e.r*.18,-e.r*.82);ctx.lineTo(-e.r*.82,-e.r*.52);ctx.lineTo(-e.r*.95,0);ctx.lineTo(-e.r*.82,e.r*.52);ctx.lineTo(e.r*.18,e.r*.82);ctx.closePath();ctx.fill();
          ctx.fillStyle='#071a22';ctx.beginPath();ctx.arc(-e.r*.05,0,e.r*.36,0,TAU);ctx.fill();
          ctx.strokeStyle='#dffcff';ctx.lineWidth=4;ctx.beginPath();ctx.arc(0,0,e.r*.78,0,TAU);ctx.stroke();
          ctx.globalAlpha=.45;ctx.beginPath();ctx.arc(-e.r*.55,e.r*.35,e.r*.44,0,TAU);ctx.stroke();
        } else {
          ctx.save();
          ctx.rotate(-e.angle + game.time*.55);
          ctx.strokeStyle=e.color;ctx.lineWidth=8;
          ctx.beginPath();ctx.arc(-e.r*.24,0,e.r*.46,0,TAU);ctx.stroke();
          ctx.beginPath();ctx.arc(e.r*.24,0,e.r*.46,0,TAU);ctx.stroke();
          ctx.restore();
          ctx.fillStyle='#e8efff';ctx.beginPath();ctx.arc(0,0,e.r*.34,0,TAU);ctx.fill();
          ctx.fillStyle='#17234a';ctx.beginPath();ctx.arc(0,0,e.r*.20,0,TAU);ctx.fill();
        }
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(e.r * .20, -e.r * .10, Math.max(3,e.r*.07), 0, TAU); ctx.fill();
      } else if (e.type === 'tank' || e.type === 'warden') {
        ctx.fillRect(-e.r, -e.r, e.r * 2, e.r * 2);
        ctx.fillStyle = '#160e24';
        ctx.fillRect(-e.r * 0.55, -e.r * 0.55, e.r * 1.1, e.r * 1.1);
        if (e.type === 'warden') {
          ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(0, 0, e.r * .75, 0, TAU); ctx.stroke();
        }
      } else if (e.type === 'runner' || e.type === 'charger') {
        ctx.beginPath();
        ctx.moveTo(e.r * 1.35, 0); ctx.lineTo(-e.r, -e.r); ctx.lineTo(-e.r * 0.38, 0); ctx.lineTo(-e.r, e.r); ctx.closePath();
        ctx.fill();
        if (e.type === 'charger') {
          ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(-e.r, -e.r * .55); ctx.lineTo(e.r * .7, 0); ctx.lineTo(-e.r, e.r * .55); ctx.stroke();
        }
      } else if (e.type === 'shooter' || e.type === 'sniper' || e.type === 'summoner') {
        const sides = e.type === 'sniper' ? 4 : e.type === 'summoner' ? 8 : 6;
        ctx.beginPath();
        for (let i = 0; i < sides; i++) {
          const pa = i / sides * TAU + (e.type === 'sniper' ? Math.PI / 4 : 0);
          const px = Math.cos(pa) * e.r, py = Math.sin(pa) * e.r;
          if (!i) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#071522'; ctx.beginPath(); ctx.arc(0, 0, e.type === 'summoner' ? 8 : 6, 0, TAU); ctx.fill();
      } else if (e.type === 'splitter' || e.type === 'leech') {
        ctx.beginPath(); ctx.arc(-5, 0, e.r * .72, 0, TAU); ctx.arc(7, 0, e.r * .72, 0, TAU); ctx.fill();
        if (e.type === 'leech') {
          ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(2, 0, e.r * .42, 0, Math.PI); ctx.stroke();
        }
      } else if (e.type === 'bomber') {
        ctx.beginPath();
        for (let i = 0; i < 10; i++) {
          const pa = i / 10 * TAU;
          const rr = i % 2 ? e.r * .72 : e.r * 1.18;
          if (!i) ctx.moveTo(Math.cos(pa) * rr, Math.sin(pa) * rr); else ctx.lineTo(Math.cos(pa) * rr, Math.sin(pa) * rr);
        }
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#1b1100'; ctx.beginPath(); ctx.arc(0, 0, 5, 0, TAU); ctx.fill();
      } else if (e.type === 'phantom') {
        ctx.beginPath(); ctx.arc(0, -3, e.r, Math.PI, TAU); ctx.lineTo(e.r, e.r);
        ctx.lineTo(e.r * .35, e.r * .55); ctx.lineTo(0, e.r); ctx.lineTo(-e.r * .35, e.r * .55); ctx.lineTo(-e.r, e.r); ctx.closePath(); ctx.fill();
      } else {
        ctx.beginPath(); ctx.arc(0, 0, e.r, 0, TAU); ctx.fill();
        ctx.fillStyle = '#180712';
        ctx.beginPath(); ctx.arc(e.r * .25, -e.r * .12, e.r * .22, 0, TAU); ctx.fill();
      }
      ctx.restore();

      if ((e.curseMarks || 0) > 0) {
        const shown=Math.min(8,e.curseMarks);for(let m=0;m<shown;m++){const ma=m/shown*TAU+game.time*.9;ctx.fillStyle='#ff5266';ctx.fillRect(e.x+Math.cos(ma)*(e.r+13)-2,e.y+Math.sin(ma)*(e.r+13)-5,4,10);}
      }
      if ((e.shadowMarks || 0) > 0) {
        const shown=Math.min(8,e.shadowMarks);for(let m=0;m<shown;m++){const ma=m/shown*TAU-game.time*.7;ctx.fillStyle='#cda8ff';ctx.beginPath();ctx.arc(e.x+Math.cos(ma)*(e.r+10),e.y+Math.sin(ma)*(e.r+10),2.2,0,TAU);ctx.fill();}
      }
      if ((e.exposedTimer || 0) > 0) {ctx.strokeStyle='rgba(220,190,255,.9)';ctx.lineWidth=2.5;ctx.setLineDash([5,4]);ctx.beginPath();ctx.arc(e.x,e.y,e.r+12+Math.sin(game.time*8)*2,0,TAU);ctx.stroke();ctx.setLineDash([]);}

      if (e.elite && e.type !== 'boss') {
        ctx.strokeStyle = 'rgba(255,220,120,.8)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(e.x, e.y, e.r + 8 + Math.sin(game.time * 6) * 2, 0, TAU); ctx.stroke();
      }
      if ((e.barrier || 0) > 0) {
        ctx.strokeStyle = 'rgba(111,246,255,.72)'; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(e.x, e.y, e.r + 6, 0, TAU); ctx.stroke();
      }
      if (e.mutations?.length) {
        for (let m = 0; m < e.mutations.length; m++) {
          const ma = m / e.mutations.length * TAU + game.time;
          ctx.fillStyle = ['#d3d8df','#ffcf66','#ff5e9c','#6cf5a2','#ffb84d','#a875ff','#6ff6ff','#e44783'][MUTATION_POOL.indexOf(e.mutations[m])] || '#fff';
          ctx.beginPath(); ctx.arc(e.x + Math.cos(ma) * (e.r + 11), e.y + Math.sin(ma) * (e.r + 11), 2.7, 0, TAU); ctx.fill();
        }
      }

      if (e.type === 'boss' || e.elite || e.type === 'tank' || e.type === 'warden') {
        const w = e.r * 2.25;
        ctx.fillStyle = 'rgba(0,0,0,.58)'; ctx.fillRect(e.x - w / 2, e.y - e.r - 15, w, 5);
        ctx.fillStyle = e.color; ctx.fillRect(e.x - w / 2, e.y - e.r - 15, w * clamp(e.hp / e.maxHp, 0, 1), 5);
        if ((e.barrier || 0) > 0 && e.barrierMax) {
          ctx.fillStyle = '#8ffcff'; ctx.fillRect(e.x - w / 2, e.y - e.r - 20, w * clamp(e.barrier / e.barrierMax, 0, 1), 3);
        }
      }
    }
  }

  function drawBullets() {
    for(const b of game.bullets){
      ctx.save();ctx.translate(b.x,b.y);ctx.shadowColor=b.color;ctx.shadowBlur=b.purple?28:14;ctx.fillStyle=b.color;
      if(b.purple){
        ctx.beginPath();ctx.arc(0,0,b.r,0,TAU);ctx.fill();
        ctx.globalAlpha=.46;ctx.fillStyle='#fff';
        ctx.beginPath();ctx.arc(-b.r*.16,-b.r*.18,b.r*.48,0,TAU);ctx.fill();
        ctx.globalAlpha=.75;ctx.strokeStyle='#ead8ff';ctx.lineWidth=Math.max(3,b.r*.08);
        ctx.beginPath();ctx.arc(0,0,b.r*.76,0,TAU);ctx.stroke();
      }
      else if(b.shadowProjectile){ctx.rotate(Math.atan2(b.vy,b.vx)+game.time*9);ctx.beginPath();ctx.moveTo(0,-b.r*1.6);ctx.lineTo(b.r*.55,0);ctx.lineTo(0,b.r*1.6);ctx.lineTo(-b.r*.55,0);ctx.closePath();ctx.fill();}
      else {ctx.beginPath();ctx.arc(0,0,b.r,0,TAU);ctx.fill();}
      ctx.restore();
    }
  }

  function drawOrbs() {
    for (const o of game.orbs) {
      ctx.shadowColor = '#a875ff';
      ctx.shadowBlur = 14;
      ctx.fillStyle = '#b997ff';
      ctx.beginPath(); ctx.arc(o.x, o.y, o.r + Math.sin(game.time * 7 + o.x) * 1.2, 0, TAU); ctx.fill();
      ctx.shadowBlur = 0;
    }
  }

  function drawPickups() {
    for(const item of game.pickups){
      ctx.save();ctx.translate(item.x,item.y);ctx.rotate(item.spin);
      const c=item.type==='med'?'#6cf5a2':
        item.type==='mana'?'#7da9ff':
        item.type==='xpBoost'?'#ffd86b':
        item.type==='magnetAll'?'#8ffcff':
        item.type==='item'?(ITEM_DEFS[item.itemType]?.color||'#ffd86b'):'#6ff6ff';
      ctx.shadowColor=c;ctx.shadowBlur=18;ctx.strokeStyle=c;ctx.lineWidth=3;

      if(item.type==='med'){
        ctx.beginPath();ctx.moveTo(-8,0);ctx.lineTo(8,0);ctx.moveTo(0,-8);ctx.lineTo(0,8);ctx.stroke();
      }else if(item.type==='mana'){
        ctx.fillStyle=c;ctx.beginPath();ctx.moveTo(0,-10);ctx.lineTo(8,0);ctx.lineTo(0,10);ctx.lineTo(-8,0);ctx.closePath();ctx.fill();
        ctx.fillStyle='#eaf1ff';ctx.beginPath();ctx.arc(0,0,3,0,TAU);ctx.fill();
      }else if(item.type==='xpBoost'){
        ctx.fillStyle='rgba(255,216,107,.20)';ctx.beginPath();ctx.arc(0,0,12,0,TAU);ctx.fill();
        ctx.strokeStyle=c;ctx.beginPath();ctx.arc(0,0,10,0,TAU);ctx.stroke();
        ctx.rotate(-item.spin);ctx.fillStyle='#fff4bd';ctx.font='1000 9px Inter, sans-serif';
        ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(`×${item.multiplier||2}`,0,0);
      }else if(item.type==='magnetAll'){
        ctx.beginPath();ctx.arc(0,0,11,.15*Math.PI,.85*Math.PI);ctx.stroke();
        ctx.beginPath();ctx.arc(0,0,11,1.15*Math.PI,1.85*Math.PI);ctx.stroke();
        ctx.fillStyle=c;ctx.fillRect(-12,-7,5,7);ctx.fillRect(7,-7,5,7);
      }else if(item.type==='item'){
        // Kotak berwarna sesuai potionnya, dengan ikon di tengah. Warnanya yang
        // membedakan satu potion dari yang lain dari kejauhan — begitu dipungut
        // efeknya langsung jalan, jadi pemain harus bisa memilih sebelum menyentuh.
        ctx.beginPath();ctx.roundRect?.(-10,-10,20,20,5);
        if(!ctx.roundRect)ctx.rect(-10,-10,20,20);
        ctx.stroke();
        ctx.rotate(-item.spin);
        ctx.font='13px Inter, sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
        ctx.fillText(ITEM_DEFS[item.itemType]?.icon||'?',0,1);
      }else{
        ctx.beginPath();ctx.arc(0,0,9,0,TAU);ctx.stroke();
      }
      ctx.restore();
    }
  }

  function drawFields() {
    for (const field of game.fields) {
      const alpha = clamp(field.life / (field.maxLife || field.life), 0, 1);
      ctx.save();
      ctx.translate(field.x, field.y);
      if(field.type==='malevolentShrine'||field.type==='enemyShrine'){
        const hostile=field.type==='enemyShrine';
        // Saat Divine Flame menyala di dalam Shrine, seluruh domain memanas:
        // gradasinya bergeser ke jingga membara dan denyutnya lebih cepat.
        const burning=!hostile&&!!divineFlameState(game.player);
        const pulse=.95+Math.sin(game.time*(burning?6.5:4))*(burning?.040:.025);
        const g=ctx.createRadialGradient(0,0,20,0,0,field.r);
        if(burning){
          g.addColorStop(0,'rgba(150,26,0,.52)');
          g.addColorStop(.45,'rgba(255,96,20,.34)');
          g.addColorStop(.75,'rgba(180,18,26,.24)');
          g.addColorStop(1,'rgba(40,4,0,.05)');
        }else{
          g.addColorStop(0,hostile?'rgba(70,0,8,.40)':'rgba(55,0,8,.34)');
          g.addColorStop(.6,'rgba(135,10,24,.21)');g.addColorStop(1,'rgba(20,0,3,.03)');
        }
        ctx.globalAlpha=.9*alpha;ctx.fillStyle=g;ctx.beginPath();ctx.arc(0,0,field.r*pulse,0,TAU);ctx.fill();
        ctx.strokeStyle=burning?`rgba(255,150,50,${.88*alpha})`:`rgba(255,70,90,${.75*alpha})`;
        ctx.lineWidth=burning?7:5;ctx.setLineDash([24,13]);ctx.beginPath();ctx.arc(0,0,field.r*pulse,game.time*.2,game.time*.2+TAU);ctx.stroke();ctx.setLineDash([]);
        if(burning){
          // Cincin panas kedua yang berputar berlawanan arah.
          ctx.globalAlpha=.55*alpha;ctx.strokeStyle='rgba(255,205,120,.75)';ctx.lineWidth=3;
          ctx.setLineDash([9,26]);ctx.beginPath();ctx.arc(0,0,field.r*.88,-game.time*.5,-game.time*.5+TAU);ctx.stroke();ctx.setLineDash([]);
        }
        ctx.globalAlpha=.45*alpha;ctx.fillStyle='#170207';ctx.fillRect(-72,-115,144,180);
        ctx.fillStyle=burning?'#ff7a2a':'#ff243f';ctx.fillRect(-55,-92,110,12);ctx.fillRect(-48,-55,96,10);ctx.fillRect(-36,-18,72,8);
        for(let n=0;n<9;n++){const aa=-game.time*(burning?.30:.18)+n/9*TAU;
          ctx.strokeStyle=burning?'rgba(255,150,60,.30)':'rgba(255,80,95,.18)';ctx.lineWidth=burning?3:2;
          ctx.beginPath();ctx.moveTo(Math.cos(aa)*90,Math.sin(aa)*90);ctx.lineTo(Math.cos(aa)*field.r,Math.sin(aa)*field.r);ctx.stroke();}
      } else if(field.type==='dismantleGrid'){
        ctx.globalAlpha=.28*alpha;ctx.fillStyle='#3a050b';ctx.beginPath();ctx.arc(0,0,field.r,0,TAU);ctx.fill();
        ctx.globalAlpha=.72*alpha;ctx.strokeStyle='#ff5266';ctx.lineWidth=2;ctx.setLineDash([11,8]);ctx.beginPath();ctx.arc(0,0,field.r,0,TAU);ctx.stroke();ctx.setLineDash([]);
        for(let n=0;n<6;n++){const a=n/6*TAU+game.time*.08;ctx.globalAlpha=.30*alpha;ctx.beginPath();ctx.moveTo(Math.cos(a)*18,Math.sin(a)*18);ctx.lineTo(Math.cos(a)*field.r,Math.sin(a)*field.r);ctx.stroke();}
      } else if(field.type==='furnaceSeal'){
        const progress=1-clamp((field.armTime||0)/(field.maxLife||1),0,1);ctx.globalAlpha=.42*alpha;ctx.fillStyle='#4b0a05';ctx.beginPath();ctx.arc(0,0,field.r,0,TAU);ctx.fill();
        ctx.globalAlpha=.92*alpha;ctx.strokeStyle='#ff8a45';ctx.lineWidth=5;ctx.beginPath();ctx.arc(0,0,field.r,-Math.PI/2,-Math.PI/2+TAU*progress);ctx.stroke();
        ctx.strokeStyle='#fff0d4';ctx.lineWidth=2;for(let n=0;n<4;n++){const a=n/4*TAU+game.time*.4;ctx.beginPath();ctx.moveTo(Math.cos(a)*field.r*.25,Math.sin(a)*field.r*.25);ctx.lineTo(Math.cos(a)*field.r*.78,Math.sin(a)*field.r*.78);ctx.stroke();}
      } else if(field.type==='cursedFlame'||field.type==='enemyCursedFlame'){
        const g=ctx.createRadialGradient(0,0,5,0,0,field.r);g.addColorStop(0,'rgba(255,80,45,.72)');g.addColorStop(.45,'rgba(170,5,20,.36)');g.addColorStop(1,'rgba(30,0,5,0)');ctx.fillStyle=g;ctx.beginPath();ctx.arc(0,0,field.r,0,TAU);ctx.fill();ctx.strokeStyle=`rgba(255,70,70,${.7*alpha})`;ctx.lineWidth=4;ctx.beginPath();ctx.arc(0,0,field.r*(.9+Math.sin(game.time*7)*.05),0,TAU);ctx.stroke();
      } else if(field.type==='shadowUltTrail'){
        ctx.globalAlpha=.20*alpha;
        ctx.strokeStyle='#09070c';ctx.lineWidth=field.r*2;
        ctx.lineCap='round';ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(field.dx,field.dy);ctx.stroke();
        ctx.globalAlpha=.70*alpha;
        ctx.strokeStyle='#9d73bd';ctx.lineWidth=Math.max(5,field.r*.16);
        ctx.setLineDash([20,12]);ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(field.dx,field.dy);ctx.stroke();
        ctx.setLineDash([]);ctx.lineCap='butt';
      } else if (field.type === 'afterimage') {
        ctx.globalAlpha = .24 * alpha; ctx.fillStyle = '#bb86ff'; ctx.beginPath(); ctx.arc(0,0,field.r,0,TAU); ctx.fill();
        ctx.globalAlpha = .65 * alpha; ctx.strokeStyle = '#d9b8ff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0,0,18+Math.sin(game.time*10)*4,0,TAU); ctx.stroke();
      } else if (field.type === 'shadowDomain') {
        const g=ctx.createRadialGradient(0,0,10,0,0,field.r);g.addColorStop(0,'rgba(50,18,86,.42)');g.addColorStop(.72,'rgba(96,45,155,.18)');g.addColorStop(1,'rgba(120,65,180,0)');ctx.fillStyle=g;ctx.beginPath();ctx.arc(0,0,field.r,0,TAU);ctx.fill();ctx.strokeStyle=`rgba(205,168,255,${.65*alpha})`;ctx.lineWidth=3;ctx.setLineDash([14,10]);ctx.beginPath();ctx.arc(0,0,field.r+Math.sin(game.time*5)*4,0,TAU);ctx.stroke();ctx.setLineDash([]);
      } else if (field.type === 'purpleVoid') {
        const pulse=.88+Math.sin(game.time*5.5)*.06;
        const g=ctx.createRadialGradient(0,0,8,0,0,field.r);
        g.addColorStop(0,'rgba(5,0,12,.96)');g.addColorStop(.28,'rgba(88,20,145,.58)');g.addColorStop(.72,'rgba(181,103,255,.24)');g.addColorStop(1,'rgba(181,103,255,0)');
        ctx.globalAlpha=.92*alpha;ctx.fillStyle=g;ctx.beginPath();ctx.arc(0,0,field.r*pulse,0,TAU);ctx.fill();
        ctx.strokeStyle=`rgba(226,196,255,${.88*alpha})`;ctx.lineWidth=5;ctx.setLineDash([18,11]);ctx.beginPath();ctx.arc(0,0,field.r*pulse,game.time*.7,game.time*.7+TAU);ctx.stroke();ctx.setLineDash([]);
        for(let n=0;n<4;n++){const a=-game.time*(.7+n*.12)+n*TAU/4;ctx.strokeStyle=`rgba(203,150,255,${.34*alpha})`;ctx.lineWidth=3;ctx.beginPath();ctx.arc(0,0,field.r*(.25+n*.16),a,a+Math.PI*1.35);ctx.stroke();}
      } else if (field.type === 'domain') {
        const g=ctx.createRadialGradient(0,0,20,0,0,field.r);g.addColorStop(0,'rgba(80,90,200,.28)');g.addColorStop(.65,'rgba(75,55,155,.22)');g.addColorStop(1,'rgba(15,10,45,.06)');ctx.fillStyle=g;ctx.beginPath();ctx.arc(0,0,field.r,0,TAU);ctx.fill();ctx.strokeStyle=`rgba(210,205,255,${.85*alpha})`;ctx.lineWidth=6;ctx.beginPath();ctx.arc(0,0,field.r,0,TAU);ctx.stroke();for(let i=0;i<7;i++){const a=game.time*.2+i/7*TAU;ctx.strokeStyle='rgba(180,170,255,.2)';ctx.beginPath();ctx.moveTo(Math.cos(a)*40,Math.sin(a)*40);ctx.lineTo(Math.cos(a)*field.r,Math.sin(a)*field.r);ctx.stroke();}
      } else if (field.type === 'singularity') {
        const g = ctx.createRadialGradient(0, 0, 5, 0, 0, field.r);
        g.addColorStop(0, 'rgba(0,0,0,.92)');
        g.addColorStop(.45, 'rgba(95,55,170,.38)');
        g.addColorStop(1, 'rgba(168,117,255,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, field.r, 0, TAU); ctx.fill();
        ctx.strokeStyle = `rgba(205,181,255,${.65 * alpha})`; ctx.lineWidth = 4;
        for (let n = 0; n < 3; n++) {
          ctx.beginPath(); ctx.arc(0, 0, field.r * (.32 + n * .22), game.time * (1.3 + n * .3), game.time * (1.3 + n * .3) + Math.PI * 1.3); ctx.stroke();
        }
      } else if (field.type === 'siege') {
        ctx.globalAlpha = .14 * alpha;
        ctx.fillStyle = field.color || '#ffb84d';
        ctx.beginPath(); ctx.arc(0, 0, field.r, 0, TAU); ctx.fill();
        ctx.globalAlpha = .78 * alpha;
        ctx.strokeStyle = '#fff0a6'; ctx.lineWidth = 5;
        ctx.setLineDash([12, 9]);
        ctx.beginPath(); ctx.arc(0, 0, field.r * (0.75 + Math.sin(game.time * 8) * 0.05), 0, TAU); ctx.stroke();
        ctx.setLineDash([]);
        for (let n = 0; n < 4; n++) {
          const a = game.time * (1.4 + n * .2) + n * TAU / 4;
          ctx.beginPath(); ctx.moveTo(Math.cos(a) * field.r * .35, Math.sin(a) * field.r * .35); ctx.lineTo(Math.cos(a) * field.r, Math.sin(a) * field.r); ctx.stroke();
        }
      } else {
        ctx.globalAlpha = .13 * alpha;
        ctx.fillStyle = field.color || (field.type === 'poison' ? '#6cf5a2' : '#a875ff');
        ctx.beginPath(); ctx.arc(0, 0, field.r, 0, TAU); ctx.fill();
        ctx.globalAlpha = .55 * alpha;
        ctx.strokeStyle = field.color || '#a875ff'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(0, 0, field.r + Math.sin(game.time * 4) * 4, 0, TAU); ctx.stroke();
      }
      ctx.restore();
    }
  }

  function drawHazards() {
    for (const h of game.hazards) {
      const color = h.color || '#ff4d6d';
      ctx.save();
      ctx.globalAlpha = clamp(h.life, 0, 1);
      ctx.strokeStyle = color;
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(h.x, h.y, h.r, 0, TAU); ctx.stroke();
      if (!h.triggered) {
        ctx.globalAlpha *= .14;
        ctx.fillStyle = color;
        ctx.beginPath(); ctx.arc(h.x, h.y, h.maxR, 0, TAU); ctx.fill();
        ctx.globalAlpha = clamp(h.life, 0, 1);
        ctx.setLineDash([8, 8]);
        ctx.beginPath(); ctx.arc(h.x, h.y, h.maxR, 0, TAU); ctx.stroke();
      }
      ctx.restore();
    }
  }

  function drawEffects() {
    for (const effect of game.effects) {
      const alpha = clamp(effect.life / effect.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = alpha;
      if (effect.type === 'line') {
        ctx.strokeStyle = effect.color;
        ctx.lineWidth = effect.width;
        ctx.shadowColor = effect.color;
        ctx.shadowBlur = 14;
        ctx.beginPath();
        ctx.moveTo(effect.x1, effect.y1);
        const segments = 5;
        for (let i = 1; i < segments; i++) {
          const t = i / segments;
          const x = effect.x1 + (effect.x2 - effect.x1) * t + rand(-7, 7) * alpha;
          const y = effect.y1 + (effect.y2 - effect.y1) * t + rand(-7, 7) * alpha;
          ctx.lineTo(x, y);
        }
        ctx.lineTo(effect.x2, effect.y2);
        ctx.stroke();
      } else if (effect.type === 'ring') {
        const progress = 1 - alpha;
        ctx.strokeStyle = effect.color;
        ctx.lineWidth = effect.width * alpha;
        ctx.beginPath(); ctx.arc(effect.x, effect.y, effect.radius * (.3 + progress * .7), 0, TAU); ctx.stroke();
      } else if (effect.type === 'slash') {
        ctx.strokeStyle=effect.color;ctx.lineWidth=8*alpha;ctx.shadowColor=effect.color;ctx.shadowBlur=16;ctx.beginPath();ctx.arc(effect.x,effect.y,effect.radius,effect.angle-effect.arc/2,effect.angle+effect.arc/2);ctx.stroke();
      } else if (effect.type === 'blade') {
        // TEBASAN, bukan garis. Bentuknya bilah: runcing di kedua ujung, paling
        // tebal di tengah, sedikit melengkung. Digambar sebagai dua kurva bezier
        // yang bertemu di dua titik tajam — inilah bedanya dengan `line` yang
        // lebarnya rata sehingga terbaca sebagai laser.
        const dx = effect.x2 - effect.x1, dy = effect.y2 - effect.y1;
        const len = Math.hypot(dx, dy) || 1;
        const ux = dx / len, uy = dy / len;
        const nx = -uy, ny = ux;
        const w = effect.width * (.45 + alpha * .55);
        const bow = Math.min(w * .8, (effect.curve || 0) * alpha);
        // Kontrol di 28% dan 72% membuat ujungnya benar-benar runcing.
        const c1x = effect.x1 + ux * len * .28, c1y = effect.y1 + uy * len * .28;
        const c2x = effect.x1 + ux * len * .72, c2y = effect.y1 + uy * len * .72;
        const wa = w + bow, wb = Math.max(w * .18, w - bow);

        const path = (scale) => {
          ctx.beginPath();
          ctx.moveTo(effect.x1, effect.y1);
          ctx.bezierCurveTo(c1x + nx * wa * scale, c1y + ny * wa * scale,
                            c2x + nx * wa * scale, c2y + ny * wa * scale, effect.x2, effect.y2);
          ctx.bezierCurveTo(c2x - nx * wb * scale, c2y - ny * wb * scale,
                            c1x - nx * wb * scale, c1y - ny * wb * scale, effect.x1, effect.y1);
          ctx.closePath();
        };

        ctx.shadowColor = effect.color;
        ctx.shadowBlur = 30;
        ctx.fillStyle = effect.core || '#0b0004';
        path(1); ctx.fill();
        ctx.lineWidth = Math.max(1.4, w * .13);
        ctx.strokeStyle = effect.color;
        ctx.stroke();
        // Inti menyala di tengah bilah.
        ctx.globalAlpha = alpha * .55;
        ctx.shadowBlur = 20;
        ctx.fillStyle = effect.color;
        path(.34); ctx.fill();
      } else if (effect.type === 'shadowTrail') {
        ctx.lineCap='round';
        ctx.strokeStyle=effect.color;ctx.lineWidth=effect.width*alpha;ctx.shadowColor='#000';ctx.shadowBlur=20;
        ctx.beginPath();ctx.moveTo(effect.x1,effect.y1);ctx.lineTo(effect.x2,effect.y2);ctx.stroke();
        if(effect.edgeColor){
          ctx.strokeStyle=effect.edgeColor;ctx.lineWidth=Math.max(2,effect.width*.22*alpha);
          ctx.shadowColor=effect.edgeColor;ctx.shadowBlur=12;
          ctx.beginPath();ctx.moveTo(effect.x1,effect.y1);ctx.lineTo(effect.x2,effect.y2);ctx.stroke();
        }
        ctx.lineCap='butt';
      }
      ctx.restore();
    }
  }

  function drawParticles() {
    for (const p of game.particles) {
      const alpha = clamp(p.life / (p.maxLife || 0.65), 0, 1);
      ctx.globalAlpha = alpha;
      if (p.ring) {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 4 * alpha;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (1 - alpha * .25), 0, TAU); ctx.stroke();
      } else {
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawTexts() {
    ctx.textAlign = 'center';
    ctx.font = '800 14px Inter, sans-serif';
    for (const t of game.texts) {
      ctx.globalAlpha = clamp(t.life / 0.75, 0, 1);
      ctx.fillStyle = t.color;
      ctx.font = `900 ${t.size}px Inter, sans-serif`;
      ctx.fillText(t.text, t.x, t.y);
    }
    ctx.globalAlpha = 1;
  }

  function loop(now) {
    const dt = Math.min(0.033, (now - lastTime) / 1000 || 0);
    lastTime = now;
    update(dt);
    draw();
    requestAnimationFrame(loop);
  }

  ui.aimModeButton?.addEventListener('click', toggleAimMode);
  ui.autoAttackButton?.addEventListener('click', toggleAutoAttack);
  ui.autoUpgradeButton?.addEventListener('click', toggleAutoUpgrade);

  window.addEventListener('resize', resize);
  window.addEventListener('blur', () => { if (state === 'playing') togglePause(); });
  window.addEventListener('contextmenu', e => e.preventDefault());

  window.addEventListener('keydown', e => {
    keys[e.code] = true;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    if(e.code==='Space'&&state==='playing'&&!e.repeat)tryDash();
    if(
      (e.code==='ShiftLeft'||e.code==='ShiftRight')&&
      state==='playing'&&
      game?.player?.character==='shadow'&&
      !e.repeat
    )tryDash();
    if (e.code === 'KeyQ') activateSkill('nova');
    if (e.code === 'KeyE') activateSkill('singularity');
    if (e.code === 'KeyF') activateSkill('overdrive');
    if (e.code === 'KeyC' && !e.repeat) { if(!beginPurpleHold('keyboard')) activateSkill('tempest'); }
    if (e.code === 'KeyV') activateDomain();
    if (e.code === 'KeyR' && state === 'playing' && game?.player?.character === 'engineer' && !e.repeat) activateEngineerExtra('nano');
    if (e.code === 'KeyT' && state === 'playing' && game?.player?.character === 'engineer' && !e.repeat) activateEngineerExtra('factory');
    if (e.code === 'KeyX' && state === 'playing' && !e.repeat) {
      toggleAimMode();
      return;
    }
    if (e.code === 'KeyZ' && state === 'playing' && !e.repeat) {
      toggleAutoAttack();
      return;
    }
    if (e.code === 'KeyU' && (state === 'playing' || state === 'upgrading') && !e.repeat) {
      toggleAutoUpgrade();
      return;
    }
    if ((e.code === 'KeyP' || e.code === 'Escape') && (state === 'playing' || state === 'paused')) togglePause();
    if (e.code === 'KeyR' && state === 'gameover') resetGame();
  });
  window.addEventListener('keyup', e => { keys[e.code] = false; if(e.code==='KeyC')releasePurpleHold(); });

  canvas.addEventListener('pointermove', e => {
    const rect = canvas.getBoundingClientRect();
    pointer.x = e.clientX - rect.left;
    pointer.y = e.clientY - rect.top;
    pointer.active = true;
  });
  canvas.addEventListener('pointerdown', e => {
    ensureAudio();

    const rect=canvas.getBoundingClientRect();
    pointer.x=e.clientX-rect.left;
    pointer.y=e.clientY-rect.top;
    pointer.active=true;

    if(e.pointerType!=='touch'){
      // Klik kanan = dash untuk SEMUA hero. Arahnya tetap mengikuti aturan lama di
      // tryDash(): Shadow dash ke kursor, hero lain dash ke arah WASD.
      if(e.button===2){
        if(state==='playing')tryDash();
        return;
      }
      if(e.button!==0)return;

      // SHADOW: klik kiri = dash, bukan menembak. Basic attack-nya berjalan
      // otomatis (auto-aim + auto-attack), jadi tombol utama dibebaskan untuk
      // spam dash — itu inti gameplay-nya. Hero lain: klik kiri tetap menembak.
      if(state==='playing'&&game?.player?.character==='shadow'){
        tryDash();
        return;
      }
      pointer.down=true;
    }
  });
  window.addEventListener('pointerup', e => { if (e.pointerType !== 'touch') pointer.down = false; });

  document.querySelectorAll('.character-card').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.character-card').forEach(card => card.classList.remove('selected'));
      btn.classList.add('selected');
      selectedCharacter = btn.dataset.character;
      document.body.dataset.character = selectedCharacter;
      updateSkillLabels();
      const freq=selectedCharacter==='tank'?150:selectedCharacter==='shadow'?250:selectedCharacter==='sorcerer'?330:selectedCharacter==='necromancer'?92:selectedCharacter==='fighter'?78:selectedCharacter==='guardian'?520:selectedCharacter==='engineer'?610:430;
      tone(freq,.09,selectedCharacter==='tank'||selectedCharacter==='necromancer'||selectedCharacter==='fighter'?'sawtooth':'triangle',.028,120);
    });
  });

  document.querySelectorAll('.difficulty').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.difficulty').forEach(b => b.classList.remove('selected'));
      btn.classList.add('selected');
      difficulty = btn.dataset.difficulty;
      tone(360, 0.05, 'sine', 0.02, 60);
    });
  });

  document.getElementById('start-btn').addEventListener('click', resetGame);
  document.getElementById('restart-btn').addEventListener('click', resetGame);
  document.getElementById('restart-btn-pause').addEventListener('click', resetGame);
  document.getElementById('menu-btn').addEventListener('click', goMenu);
  document.getElementById('resume-btn').addEventListener('click', () => togglePause(true));

  function updateJoystick(e) {
    const r = ui.joystickZone.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    let dx = e.clientX - cx;
    let dy = e.clientY - cy;
    const max = r.width * 0.32;
    const len = Math.hypot(dx, dy) || 1;
    if (len > max) { dx = dx / len * max; dy = dy / len * max; }
    joystick.x = dx / max;
    joystick.y = dy / max;
    ui.joystickKnob.style.transform = `translate(${dx}px, ${dy}px)`;
  }

  ui.joystickZone.addEventListener('pointerdown', e => {
    joystick.active = true;
    joystick.id = e.pointerId;
    ui.joystickZone.setPointerCapture(e.pointerId);
    updateJoystick(e);
  });
  ui.joystickZone.addEventListener('pointermove', e => {
    if (joystick.active && e.pointerId === joystick.id) updateJoystick(e);
  });
  const endJoy = e => {
    if (e.pointerId !== joystick.id) return;
    joystick.active = false; joystick.id = null; joystick.x = 0; joystick.y = 0;
    ui.joystickKnob.style.transform = 'translate(0, 0)';
  };
  ui.joystickZone.addEventListener('pointerup', endJoy);
  ui.joystickZone.addEventListener('pointercancel', endJoy);

  ui.mobileFire.addEventListener('pointerdown', e => {
    e.preventDefault();
    ui.mobileFire.dataset.held = '1';
    ensureAudio();
  });
  const stopFire = () => { ui.mobileFire.dataset.held = '0'; };
  ui.mobileFire.addEventListener('pointerup', stopFire);
  ui.mobileFire.addEventListener('pointercancel', stopFire);
  ui.mobileFire.addEventListener('pointerleave', stopFire);
  ui.mobileDash.addEventListener('pointerdown', e => { e.preventDefault(); tryDash(); });

  ui.skillQ.addEventListener('click', () => activateSkill('nova'));
  ui.skillE.addEventListener('click', () => activateSkill('singularity'));
  ui.skillF.addEventListener('click', () => activateSkill('overdrive'));
  ui.skillC.addEventListener('pointerdown', e => { e.preventDefault(); if(!beginPurpleHold('desktop-skill'))activateSkill('tempest'); });
  ui.skillC.addEventListener('pointerup', e => { e.preventDefault(); releasePurpleHold(); });
  ui.skillC.addEventListener('pointercancel', releasePurpleHold);
  ui.skillC.addEventListener('pointerleave', e => { if(e.buttons===0)releasePurpleHold(); });
  ui.skillR?.addEventListener('click', () => activateEngineerExtra('nano'));
  ui.skillT?.addEventListener('click', () => activateEngineerExtra('factory'));
  ui.mobileSkillQ.addEventListener('pointerdown', e => { e.preventDefault(); activateSkill('nova'); });
  ui.mobileSkillE.addEventListener('pointerdown', e => { e.preventDefault(); activateSkill('singularity'); });
  ui.mobileSkillF.addEventListener('pointerdown', e => { e.preventDefault(); activateSkill('overdrive'); });
  ui.mobileSkillC.addEventListener('pointerdown', e => { e.preventDefault(); if(!beginPurpleHold('mobile-skill'))activateSkill('tempest'); });
  ui.mobileSkillC.addEventListener('pointerup', e => { e.preventDefault(); releasePurpleHold(); });
  ui.mobileSkillC.addEventListener('pointercancel', releasePurpleHold);
  ui.mobileSkillC.addEventListener('pointerleave', releasePurpleHold);
  ui.mobileSkillR?.addEventListener('pointerdown', e => { e.preventDefault(); activateEngineerExtra('nano'); });
  ui.mobileSkillT?.addEventListener('pointerdown', e => { e.preventDefault(); activateEngineerExtra('factory'); });
  ui.skillV.addEventListener('click', activateDomain);
  ui.mobileSkillV.addEventListener('pointerdown', e => { e.preventDefault(); activateDomain(); });
  ui.mobileMode.addEventListener('pointerdown', e => {
    e.preventDefault();
    if (game?.player?.character !== 'shadow') return;
    const modes=['auto','blade','shuriken'];
    game.player.stance=modes[(modes.indexOf(game.player.stance)+1)%modes.length];
    showToast(`SHADOW MODE: ${game.player.stance.toUpperCase()}`);
  });

  resize();
  game = createGame();
  updateSkillLabels();
  ui.highScoreText.textContent = game.highScore;
  requestAnimationFrame(loop);
})();
