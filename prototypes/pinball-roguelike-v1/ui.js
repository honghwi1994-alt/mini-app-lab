/* ============================================================================
 * ui.js — DOM HUD · 오버레이 화면(시작/결과/보상/시설/요약) · 배너 · 카드 선택
 * ========================================================================== */
(function (root) {
  'use strict';

  var E = root.PinballEffects;
  var R = root.PinballRewards;
  var G = root.PinballGame;

  var $ = function (id) { return document.getElementById(id); };

  var U = {
    handlers: null,
    lastPhase: null,
    lastScore: -1,
    lastGoal: -1,
    lastBalls: -1,
    lastBoss: -1,
    lastBossMax: -1,
    lastGameIndex: -1,
    lastPhaseKey: '',
    chipsKey: '',
    chipsAt: 0,
    bannerQueue: [],
    bannerBusy: false,
    bannerTimer: null
  };

  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c];
    });
  }

  function fmt(n) {
    return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  function fmtTime(sec) {
    var s = Math.round(sec);
    var m = Math.floor(s / 60);
    s = s % 60;
    return m + ':' + (s < 10 ? '0' : '') + s;
  }

  function showScreen(id) {
    var ids = ['screenStart', 'screenResult', 'screenRewardEffect', 'screenRewardFacility', 'screenSummary'];
    for (var i = 0; i < ids.length; i++) {
      var el = $(ids[i]);
      if (ids[i] === id) el.classList.remove('hidden');
      else el.classList.add('hidden');
    }
  }

  U.init = function (handlers) {
    U.handlers = handlers;
    $('btnStart').addEventListener('click', function () { handlers.onStart(); });
    $('btnResultNext').addEventListener('click', function () { handlers.onAdvance(); });
    $('btnNewGame').addEventListener('click', function () { handlers.onNewGame(); });
    // 카드 선택은 이벤트 위임
    $('rewardEffectBody').addEventListener('click', function (ev) {
      var el = ev.target;
      while (el && el !== this && !el.getAttribute('data-id')) el = el.parentNode;
      if (el && el !== this) handlers.onChooseEffect(el.getAttribute('data-id'));
    });
    $('rewardFacilityBody').addEventListener('click', function (ev) {
      var el = ev.target;
      while (el && el !== this && !el.getAttribute('data-id')) el = el.parentNode;
      if (el && el !== this) handlers.onChooseFacility(el.getAttribute('data-id'));
    });
  };

  /* ---- 화면별 렌더 ------------------------------------------------------- */
  function renderResult(run) {
    var res = run.lastResult;
    if (!res) return;
    var t = $('resultTitle');
    t.textContent = res.label + (res.cleared ? ' — 클리어!' : ' — 실패');
    t.className = 'ovTitle ' + (res.cleared ? 'win' : 'fail');
    $('resultSub').textContent = res.cleared
      ? (res.game === 3 ? '보스를 쓰러뜨렸다!' : '목표를 달성했다.')
      : '공을 모두 잃었다.';

    var html = '<div class="statGrid">';
    html += '<div class="stat"><div class="k">획득 점수</div><div class="v">' + fmt(res.score) + '</div></div>';
    html += '<div class="stat"><div class="k">남은 공</div><div class="v">' + res.ballsLeft + '</div></div>';
    html += '<div class="stat"><div class="k">클리어 여부</div><div class="v small ' + (res.cleared ? 'clearYes' : 'clearNo') + '">' + (res.cleared ? '클리어' : '실패') + '</div></div>';
    html += '<div class="stat"><div class="k">플레이 시간</div><div class="v small">' + fmtTime(res.time) + '</div></div>';
    if (res.kind === 'boss') {
      html += '<div class="stat"><div class="k">보스 HP</div><div class="v small">' + res.bossHp + ' / ' + res.bossMaxHp + '</div></div>';
    }
    html += '<div class="stat"><div class="k">보너스 재화</div><div class="v">' + res.currency + '</div></div>';
    html += '</div>';

    // v1.1 점수 출처 내역: 실시간 팝업은 합산 총점 1개만, 상세는 결과 화면에서 기본·이펙트·시너지로 분리
    if (res.scoreSrc) {
      html += '<div class="ovSection">점수 구성</div><div class="listBox">' +
        '<div class="row"><span>기본 점수</span><b>' + fmt(res.scoreSrc.base) + '</b></div>' +
        '<div class="row"><span>✦ 이펙트 보너스</span><b>+' + fmt(res.scoreSrc.effect) + '</b></div>' +
        '<div class="row"><span>✧ 시너지 보너스</span><b>+' + fmt(res.scoreSrc.synergy) + '</b></div>' +
        '</div>';
    }

    html += '<div class="ovSection">발동한 효과</div><div class="listBox">';
    var act = res.activations || {};
    var any = false;
    for (var id in act) {
      if (!act[id]) continue;
      any = true;
      var def = E.defOf(id);
      html += '<div class="row"><span>' + esc(def ? def.name : id) + ' <span style="color:#64748b">' + esc(id) + '</span></span><b>×' + act[id] + '</b></div>';
    }
    if (!any) html += '<div class="none">' + (res.effects.length ? '이번 게임에는 발동하지 않음' : '보유 효과 없음') + '</div>';
    html += '</div>';

    html += '<div class="ovSection">시너지 발동 횟수</div><div class="listBox">';
    var sp = res.synergyProcs || {}, total = 0;
    for (var sid in sp) total += sp[sid];
    if (total === 0) html += '<div class="none">' + (res.effects.length < 2 ? '효과 2개 이상 보유 시 시너지가 열린다' : '시너지 발동 0회') + '</div>';
    else {
      html += '<div class="row"><span>합계</span><b>' + total + '회</b></div>';
      for (var k in sp) {
        if (!sp[k]) continue;
        var sdef = root.PinballSynergy.byId[k];
        html += '<div class="row"><span>' + esc(sdef ? sdef.name + ' (' + k + ')' : k) + '</span><b>×' + sp[k] + '</b></div>';
      }
    }
    html += '</div>';

    html += '<div class="ovSection">보유 효과</div><div class="listBox">';
    if (!res.effects.length) html += '<div class="none">없음</div>';
    else html += res.effects.map(function (id) {
      var d = E.defOf(id);
      return '<div class="row"><span>' + esc(d.name) + ' <span style="color:#64748b">' + esc(E.GRADES[d.grade]) + '</span></span></div>';
    }).join('');
    html += '</div>';

    $('resultBody').innerHTML = html;
    $('btnResultNext').textContent = res.cleared
      ? (res.game === 3 ? '런 요약 보기' : '다음: 효과 카드 선택')
      : '런 요약 보기';
  }

  function renderRewardEffect(run) {
    var elite = run.rewardMode === 'elite';
    $('rewardEffectTitle').textContent = elite ? '효과 카드 선택 · 정예 보상' : '효과 카드 선택 · 일반 보상';
    $('rewardEffectSub').textContent = elite
      ? '정예 보상 확률 — 레어 80% · 레전드 20% (칸마다, 레어 이상 보장). 3장 중 1장을 고른다.'
      : '일반 보상 확률 — 노멀 55% · 스페셜 30% · 레어 13% · 레전드 2% (칸마다). 3장 중 1장을 고른다.';
    var html = '';
    var list = run.rewardChoices || [];
    for (var i = 0; i < list.length; i++) {
      var d = E.defOf(list[i]);
      html += '<button class="card" data-id="' + d.id + '" data-grade="' + d.grade + '">' +
        '<div class="cardTop"><span class="gradeBadge">' + esc(E.GRADES[d.grade]) + '</span><span class="cardId">' + d.id + '</span></div>' +
        '<div class="cardName">' + esc(d.name) + '</div>' +
        '<div class="cardRow"><span class="lbl">도전</span><span>' + esc(d.challenge) + '</span></div>' +
        '<div class="cardRow"><span class="lbl fx">효과</span><span>' + esc(d.effect) + '</span></div>' +
        '<div class="cardFoot">' + esc(d.tag) + ' · 재발동 대기 ' + d.cooldown + '초</div>' +
        '</button>';
    }
    if (!list.length) html = '<div class="listBox none">받을 수 있는 효과가 없다.</div>';
    $('rewardEffectBody').innerHTML = html;
  }

  function renderRewardFacility(run) {
    var html = '';
    var ids = R.facilityChoices();
    for (var i = 0; i < ids.length; i++) {
      var f = R.facilityDef(ids[i]);
      html += '<button class="card" data-id="' + f.id + '" data-grade="RARE">' +
        '<div class="cardTop"><span class="gradeBadge">시설 강화</span><span class="cardId">' + (f.id === 'bumper' ? 'A' : 'B') + '</span></div>' +
        '<div class="cardName">' + esc(f.name) + '</div>' +
        '<div class="cardRow"><span class="lbl fx">효과</span><span>' + esc(f.desc) + '</span></div>' +
        '</button>';
    }
    $('rewardFacilityBody').innerHTML = html;
  }

  function renderSummary(run) {
    var v = run.victory === true;
    var t = $('summaryTitle');
    t.textContent = v ? '🏆 런 클리어!' : '런 실패';
    t.className = 'ovTitle ' + (v ? 'win' : 'fail');
    $('summarySub').textContent = v
      ? '일반전 → 정예전 → 보스전을 모두 통과했다.'
      : '보스를 쓰러뜨리지 못했다. 새 게임으로 다시 도전.';

    var html = '<div class="statGrid">';
    html += '<div class="stat"><div class="k">총점</div><div class="v">' + fmt(run.totalScore) + '</div></div>';
    html += '<div class="stat"><div class="k">보너스 재화</div><div class="v">' + run.currency + '</div></div>';
    html += '</div>';

    if (run.runScoreSrc) {
      html += '<div class="ovSection">점수 구성 (런 전체)</div><div class="listBox">' +
        '<div class="row"><span>기본 점수</span><b>' + fmt(run.runScoreSrc.base) + '</b></div>' +
        '<div class="row"><span>✦ 이펙트 보너스</span><b>+' + fmt(run.runScoreSrc.effect) + '</b></div>' +
        '<div class="row"><span>✧ 시너지 보너스</span><b>+' + fmt(run.runScoreSrc.synergy) + '</b></div>' +
        '</div>';
    }

    html += '<div class="ovSection">게임별 기록</div><div class="listBox">';
    for (var i = 0; i < run.gameLog.length; i++) {
      var g = run.gameLog[i];
      html += '<div class="gRow"><div class="gl"><span>' + esc(g.label) + '</span><span class="' + (g.cleared ? 'clearYes' : 'clearNo') + '">' +
        (g.cleared ? '클리어' : '실패') + '</span></div>' +
        '<div class="gs">점수 ' + fmt(g.score) + ' · 남은 공 ' + g.ballsLeft + ' · ' + fmtTime(g.time) +
        (g.kind === 'boss' ? ' · 보스 HP ' + g.bossHp : '') + '</div></div>';
    }
    html += '</div>';

    html += '<div class="ovSection">획득한 효과</div><div class="listBox">';
    if (!run.effects.owned.length) html += '<div class="none">없음</div>';
    else html += run.effects.owned.map(function (id, idx) {
      var d = E.defOf(id);
      return '<div class="row"><span>' + (idx + 1) + '. ' + esc(d.name) + ' <span style="color:#64748b">' + esc(E.GRADES[d.grade]) + '</span></span><b>' + (run.effectTotals[id] || 0) + '회</b></div>';
    }).join('');
    html += '</div>';

    html += '<div class="ovSection">시너지 총 발동</div><div class="listBox">';
    var total = 0, rows = '';
    for (var sid in run.synergyTotals) {
      total += run.synergyTotals[sid];
      var s = root.PinballSynergy.byId[sid];
      rows += '<div class="row"><span>' + esc(s ? s.name + ' (' + sid + ')' : sid) + '</span><b>×' + run.synergyTotals[sid] + '</b></div>';
    }
    if (!total) html += '<div class="none">없음</div>';
    else html += '<div class="row"><span>합계</span><b>' + total + '회</b></div>' + rows;
    html += '</div>';

    if (run.pickedFacilities.length) {
      html += '<div class="ovSection">시설 강화</div><div class="listBox">' + run.pickedFacilities.map(function (id) {
        var f = R.facilityDef(id);
        return '<div class="row"><span>' + esc(f ? f.name : id) + '</span></div>';
      }).join('') + '</div>';
    }

    $('summaryBody').innerHTML = html;
  }

  /* ---- HUD --------------------------------------------------------------- */
  function updateHud(run) {
    var info = G.STAGES[run.gameIndex] || G.STAGES[1];
    if (run.gameIndex !== U.lastGameIndex) {
      U.lastGameIndex = run.gameIndex;
      $('gameNo').textContent = info.label;
      $('gameNo').className = info.kind === 'elite' ? 'elite' : (info.kind === 'boss' ? 'boss' : '');
      $('gameName').textContent = info.name;
    }

    if (run.score !== U.lastScore) {
      U.lastScore = run.score;
      $('scoreVal').textContent = fmt(run.score);
    }

    // 공 표시
    if (run.ballsLeft !== U.lastBalls) {
      U.lastBalls = run.ballsLeft;
      var dots = $('ballsLeft').children;
      for (var i = 0; i < dots.length; i++) dots[i].className = 'ballDot' + (i < run.ballsLeft ? '' : ' off');
    }

    var isBoss = run.stageKind === 'boss';
    $('bossRow').className = isBoss ? 'show' : '';
    if (isBoss) {
      if (run.bossHp !== U.lastBoss || run.bossMaxHp !== U.lastBossMax) {
        U.lastBoss = run.bossHp; U.lastBossMax = run.bossMaxHp;
        $('bossBar').style.width = Math.max(0, run.bossHp / run.bossMaxHp * 100) + '%';
        $('bossHpText').textContent = run.bossHp + ' / ' + run.bossMaxHp;
      }
    }

    if (!isBoss) {
      if (run.score !== U.lastScore || run.goal !== U.lastGoal) {
        U.lastGoal = run.goal;
        var pct = run.goal ? Math.min(100, run.score / run.goal * 100) : 0;
        $('objBar').style.width = pct.toFixed(1) + '%';
        $('objText').textContent = '목표 ' + fmt(run.goal) + '점 · ' + Math.floor(pct) + '%';
        $('scoreGoal').textContent = '/ ' + fmt(run.goal);
      }
    } else {
      $('objBar').style.width = Math.max(0, run.bossHp / run.bossMaxHp * 100).toFixed(1) + '%';
      $('objText').textContent = '보스 약점을 맞혀 HP 0으로';
      $('scoreGoal').textContent = '';
    }

    // 효과 칩 (10Hz 갱신)
    var now = (typeof performance !== 'undefined' ? performance.now() : Date.now());
    if (now - U.chipsAt > 100) {
      U.chipsAt = now;
      var st = E.getStatus(run);
      var key = st.map(function (s) { return s.id + ':' + s.state + ':' + s.text; }).join('|') + '#' + run.phase + run.gameIndex;
      if (key !== U.chipsKey) {
        U.chipsKey = key;
        var chips = $('effectChips');
        if (!st.length) {
          chips.innerHTML = '<span class="chipEmpty">보유 효과 없음 — 클리어 후 카드 선택</span>';
        } else {
          chips.innerHTML = st.map(function (s) {
            return '<span class="chip" data-state="' + s.state + '" data-grade="' + s.grade + '">' +
              '<span class="cid">' + s.id + '</span><span>' + esc(s.name) + '</span><span class="ctext">' + esc(s.text) + '</span></span>';
          }).join('');
        }
      }
    }

    // v1.1 하단 HUD: ACTIVE CHALLENGE (CURRENT COMBO 상시 표시 없음)
    updateChallenge(run);

    // 배너
    if (run.banners.length) {
      for (var b = 0; b < run.banners.length; b++) U.enqueueBanner(run.banners[b]);
      run.banners.length = 0;
    }
    if (!U.bannerBusy && U.bannerQueue.length) {
      showNextBanner();
    }
  }

  /* ---- v1.2 하단 ACTIVE CHALLENGE 카드: 상세 최대 2개 + 나머지 '+N개 진행 중' 축약 ---- */
  var CH_IDS = [
    { item: 'chItem0', name: 'chName', id: 'chId', count: 'chCount', seq: 'chSeq', time: 'chTime', bar: 'chBar', note: 'chNote' },
    { item: 'chItemB', name: 'chNameB', id: 'chIdB', count: 'chCountB', seq: 'chSeqB', time: 'chTimeB', bar: 'chBarB', note: 'chNoteB' }
  ];
  function seqHtml(seq) {
    if (!seq) return '';
    var labels = seq.kind === 'flipper' ? seq.pattern : seq.nums;
    var html = '';
    for (var i = 0; i < labels.length; i++) {
      if (i) html += '<span class="arrow">→</span>';
      var cls = i < seq.lit ? 'step on' : (i === seq.lit ? 'step next' : 'step');
      html += '<span class="' + cls + '">' + esc(String(labels[i])) + '</span>';
    }
    return html;
  }
  function setTxt(el, v) {
    v = v == null ? '' : String(v);
    if (el._v !== v) { el._v = v; el.textContent = v; }
  }
  function setBar(el, frac) {
    var p = Math.round(Math.max(0, Math.min(1, frac || 0)) * 100);
    if (el._p !== p) { el._p = p; el.style.width = p + '%'; }
  }
  function updateChallenge(run) {
    var list = E.getChallengeHudList ? E.getChallengeHudList(run) : null;
    var card = $('chCard');
    var els = U._chEls;
    if (!els) {
      els = U._chEls = CH_IDS.map(function (c) {
        return { item: $(c.item), name: $(c.name), id: $(c.id), count: $(c.count), seq: $(c.seq), time: $(c.time), bar: $(c.bar), note: $(c.note) };
      });
    }
    var items = (list && list.items) ? list.items : [];
    var key = items.map(function (it) {
      var seqKey = it.seq ? (it.seq.kind + ':' + (it.seq.kind === 'flipper' ? it.seq.pattern.join('') : it.seq.nums.join('')) + ':' + it.seq.lit) : '';
      return [it.id, it.state, it.countText, it.note, seqKey].join('|');
    }).join('##') + '#' + (list ? list.more : 'none');
    if (key !== U.chKey) {
      U.chKey = key;
      if (!items.length) {
        card.setAttribute('data-state', 'none');
        els[0].item.style.visibility = 'visible';
        els[0].item.setAttribute('data-state', 'none');
        els[0].name.textContent = '보유 효과 없음';
        els[0].id.textContent = '';
        els[0].count.textContent = '';
        els[0].seq.innerHTML = '';
        els[0].note.textContent = '클리어 후 효과를 고르면 도전 조건이 여기 표시된다';
        els[1].item.style.visibility = 'hidden';
        $('chMore').textContent = '';
      } else {
        card.setAttribute('data-state', items[0].state);
        for (var k = 0; k < 2; k++) {
          var it = items[k], eEl = els[k];
          if (!it) { eEl.item.style.visibility = 'hidden'; continue; }
          eEl.item.style.visibility = 'visible';
          eEl.item.setAttribute('data-state', it.state);
          eEl.name.textContent = it.name;
          eEl.id.textContent = it.id;
          eEl.count.textContent = it.countText || '';
          eEl.note.textContent = it.note || '';
          eEl.seq.innerHTML = seqHtml(it.seq);
        }
        $('chMore').textContent = list.more > 0 ? ('+ ' + list.more + '개 진행 중') : '';
      }
    }
    // 시간·게이지는 매 프레임 — 값이 바뀔 때만 DOM 반영 (변경 체크)
    for (var j = 0; j < 2; j++) {
      var it2 = items[j], el = els[j];
      if (!it2) { setTxt(el.time, ''); setBar(el.bar, 0); continue; }
      setTxt(el.time, it2.timeLeft != null ? Math.max(0, it2.timeLeft).toFixed(1) + 's' : '');
      setBar(el.bar, it2.barFrac || 0);
    }
  }

  /* ---- 배너 큐: 우선순위(보스 > 시너지 > 효과)와 중복 방지 -------------- */
  var BANNER_PRIORITY = { save: 4, bossHit: 3, synergy: 2, effect: 1 };
  U.enqueueBanner = function (b) {
    var prio = BANNER_PRIORITY[b.kind] || 0;
    var key = (b.kind || '') + '|' + (b.text || '');
    var now = (typeof performance !== 'undefined' ? performance.now() : Date.now());
    if (b.kind === 'save') {
      // v1.2 생존 구제는 발동 순간 즉시 보여준다 — 이전 EFFECT 배너·대기열을 밀어낸다
      U.bannerQueue.length = 0;
      U.lastBannerKey = null;
      if (U.bannerBusy) {
        if (U.bannerTimer) { clearTimeout(U.bannerTimer); U.bannerTimer = null; }
        $('banner').classList.remove('show');
        U.bannerBusy = false;
      }
    }
    if (U.lastBannerKey === key && now - (U.lastBannerShownAt || 0) < 500) return;
    for (var i = 0; i < U.bannerQueue.length; i++) {
      if (((U.bannerQueue[i].kind || '') + '|' + (U.bannerQueue[i].text || '')) === key) return;
    }
    b._prio = prio;
    var idx = U.bannerQueue.length;
    for (var j = 0; j < U.bannerQueue.length; j++) {
      if ((U.bannerQueue[j]._prio || 0) < prio) { idx = j; break; }
    }
    U.bannerQueue.splice(idx, 0, b);
    if (U.bannerQueue.length > 3) U.bannerQueue.length = 3;
  };

  function showNextBanner() {
    var b = U.bannerQueue.shift();
    if (!b) return;
    U.bannerBusy = true;
    var el = $('banner');
    if (b.kicker) {
      el.innerHTML = '<span class="bnrKick">' + esc(b.kicker) + '</span><span class="bnrMain">' + esc(b.text || '') + '</span>';
    } else {
      el.textContent = b.text || '';
    }
    el.setAttribute('data-kind', b.kind || 'effect');
    el.classList.add('show');
    U.lastBannerKey = (b.kind || '') + '|' + (b.text || '');
    U.lastBannerShownAt = (typeof performance !== 'undefined' ? performance.now() : Date.now());
    U.bannerTimer = setTimeout(function () {
      el.classList.remove('show');
      U.bannerTimer = setTimeout(function () {
        U.bannerBusy = false;
        if (U.bannerQueue.length) showNextBanner();
      }, 120);
    }, 1150);
  }

  U.setPlungerCharge = function (v) {
    $('plungerFill').style.height = Math.round(Math.max(0, Math.min(1, v)) * 100) + '%';
    $('btnPlunger').classList.toggle('down', v > 0);
  };

  U.setPaused = function (p) {
    $('pausedNote').classList.toggle('show', !!p);
  };

  U.update = function (run) {
    var phase = run.phase;
    var key = phase + ':' + run.gameIndex + ':' + (run.lastResult ? run.lastResult.game + ':' + run.lastResult.cleared : '');
    if (key !== U.lastPhaseKey) {
      U.lastPhaseKey = key;
      document.getElementById('app').setAttribute('data-phase', phase);
      if (phase === 'intro') showScreen('screenStart');
      else if (phase === 'playing') { showScreen(''); U.lastScore = -1; U.lastBalls = -1; U.lastBoss = -1; U.lastGoal = -1; }
      else if (phase === 'result') { renderResult(run); showScreen('screenResult'); }
      else if (phase === 'rewardEffect') { renderRewardEffect(run); showScreen('screenRewardEffect'); }
      else if (phase === 'rewardFacility') { renderRewardFacility(run); showScreen('screenRewardFacility'); }
      else if (phase === 'summary') { renderSummary(run); showScreen('screenSummary'); }
    }
    updateHud(run);
  };

  root.PinballUI = U;

})(typeof globalThis !== 'undefined' ? globalThis : this);
