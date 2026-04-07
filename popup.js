// FTUデータ
const ADULT_FTU = {
  face_neck:    { name: '顔・首',           ftu: 2.5, paired: false },
  chest:        { name: '胸・腹',           ftu: 7,   paired: false },
  back:         { name: '背中（臀部含む）', ftu: 7,   paired: false },
  arm:          { name: '片腕',             ftu: 3,   paired: true,  pairLabel: '両腕' },
  hand:         { name: '片手',             ftu: 1,   paired: true,  pairLabel: '両手' },
  leg:          { name: '片脚',             ftu: 6,   paired: true,  pairLabel: '両脚' },
  foot:         { name: '片足',             ftu: 2,   paired: true,  pairLabel: '両足' },
};

const CHILD_FTU = {
  '3-6m':  { face_neck: 1,   arm_hand: 1,   leg_foot: 1.5, chest: 1,   back: 1.5 },
  '1-2y':  { face_neck: 1.5, arm_hand: 1.5, leg_foot: 2,   chest: 2,   back: 3   },
  '3-5y':  { face_neck: 1.5, arm_hand: 2,   leg_foot: 3,   chest: 3,   back: 3.5 },
  '6-10y': { face_neck: 2,   arm_hand: 2.5, leg_foot: 4.5, chest: 3.5, back: 5   },
};

const CHILD_PARTS = {
  face_neck: { name: '顔・首',       paired: false },
  arm_hand:  { name: '片腕・片手',   paired: true,  pairLabel: '両腕・両手' },
  leg_foot:  { name: '片脚・片足',   paired: true,  pairLabel: '両脚・両足' },
  chest:     { name: '胸・腹',       paired: false },
  back:      { name: '背中',         paired: false },
};

let GEMINI_API_KEY = '';

let state = {
  ageType: 'adult',
  childAge: '3-6m',
  selectedParts: {},
  frequency: 1,
  days: 7,
  lastCalcResult: null,  // FTU計算結果を保持
  rxDrugs: [],           // 処方薬リスト
};

let rxIdCounter = 0;

function esc(s) {
  if (!s) return '';
  return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

function init() {
  setupAgeToggle();
  setupFrequency();
  setupDays();
  renderParts();
  document.getElementById('calc-btn').addEventListener('click', calculate);
  document.getElementById('rx-add').addEventListener('click', addRxDrug);
  document.getElementById('diff-btn').addEventListener('click', calculateDiff);
  document.getElementById('ai-btn').addEventListener('click', generateAiText);
  document.getElementById('ai-apply-btn').addEventListener('click', generateApplyComment);
  document.getElementById('copy-btn').addEventListener('click', copyAiText);
  document.getElementById('paste-btn').addEventListener('click', pasteToPage);

  // セレクタを復元 & 入力時に即保存
  chrome.storage.local.get('pasteSelector', (data) => {
    if (data.pasteSelector) {
      document.getElementById('paste-selector').value = data.pasteSelector;
    }
  });
  document.getElementById('paste-selector').addEventListener('input', (e) => {
    chrome.storage.local.set({ pasteSelector: e.target.value.trim() });
  });

  // APIキー復元
  chrome.storage.local.get('geminiApiKey', (data) => {
    if (data.geminiApiKey) {
      GEMINI_API_KEY = data.geminiApiKey;
      document.getElementById('api-key-input').value = data.geminiApiKey;
      document.getElementById('api-key-status').textContent = '設定済み';
    }
  });

  // APIキー設定UI
  document.getElementById('api-key-toggle').addEventListener('click', () => {
    document.getElementById('api-key-section').classList.toggle('hidden');
  });
  document.getElementById('api-key-save').addEventListener('click', () => {
    const key = document.getElementById('api-key-input').value.trim();
    if (!key) return;
    GEMINI_API_KEY = key;
    chrome.storage.local.set({ geminiApiKey: key });
    document.getElementById('api-key-status').textContent = '保存しました';
    setTimeout(() => {
      document.getElementById('api-key-status').textContent = '設定済み';
    }, 1500);
  });

  // 初期薬品1行
  addRxDrug();
}

// ===== 年齢・部位・回数（既存機能） =====

function setupAgeToggle() {
  document.querySelectorAll('.toggle-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.toggle-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      state.ageType = btn.dataset.age;
      const childGroup = document.getElementById('child-age-group');
      childGroup.classList.toggle('hidden', state.ageType !== 'child');
      state.selectedParts = {};
      renderParts();
      document.getElementById('result').classList.add('hidden');
    });
  });

  document.getElementById('child-age-select').addEventListener('change', (e) => {
    state.childAge = e.target.value;
    renderParts();
    document.getElementById('result').classList.add('hidden');
  });
}

function setupFrequency() {
  document.querySelectorAll('.freq-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.freq-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      state.frequency = parseInt(btn.dataset.freq);
    });
  });
}

function setupDays() {
  const input = document.getElementById('days');
  const minus = document.getElementById('days-minus');
  const plus = document.getElementById('days-plus');

  input.addEventListener('change', () => {
    let v = Math.max(1, Math.min(365, parseInt(input.value) || 1));
    input.value = v;
    state.days = v;
  });

  minus.addEventListener('click', () => {
    let v = Math.max(1, (parseInt(input.value) || 1) - 1);
    input.value = v;
    state.days = v;
  });

  plus.addEventListener('click', () => {
    let v = Math.min(365, (parseInt(input.value) || 1) + 1);
    input.value = v;
    state.days = v;
  });
}

function renderParts() {
  const container = document.getElementById('body-parts');
  container.innerHTML = '';
  const parts = state.ageType === 'adult' ? ADULT_FTU : CHILD_PARTS;
  const ftuData = state.ageType === 'child' ? CHILD_FTU[state.childAge] : null;

  Object.entries(parts).forEach(([key, part]) => {
    const ftu = state.ageType === 'adult' ? part.ftu : ftuData[key];
    const partState = state.selectedParts[key] || { selected: false, both: false };

    const card = document.createElement('div');
    card.className = `body-part-card${partState.selected ? ' selected' : ''}`;

    const left = document.createElement('div');
    left.className = 'part-left';

    const check = document.createElement('div');
    check.className = `part-check${partState.selected ? ' checked' : ''}`;
    check.addEventListener('click', () => togglePart(key));

    const nameSpan = document.createElement('span');
    nameSpan.className = 'part-name';
    nameSpan.textContent = part.name;

    const ftuSpan = document.createElement('span');
    ftuSpan.className = 'part-ftu';
    ftuSpan.textContent = `${ftu} FTU`;

    left.appendChild(check);
    left.appendChild(nameSpan);
    left.appendChild(ftuSpan);
    card.appendChild(left);

    if (part.paired) {
      const right = document.createElement('div');
      right.className = 'part-right';
      const bothBtn = document.createElement('button');
      bothBtn.className = `both-btn${partState.both ? ' active' : ''}`;
      bothBtn.textContent = part.pairLabel;
      bothBtn.addEventListener('click', (e) => { e.stopPropagation(); toggleBoth(key); });
      right.appendChild(bothBtn);
      card.appendChild(right);
    }

    container.appendChild(card);
  });
}

function togglePart(key) {
  if (!state.selectedParts[key]) state.selectedParts[key] = { selected: false, both: false };
  state.selectedParts[key].selected = !state.selectedParts[key].selected;
  if (!state.selectedParts[key].selected) state.selectedParts[key].both = false;
  renderParts();
}

function toggleBoth(key) {
  if (!state.selectedParts[key]) state.selectedParts[key] = { selected: false, both: false };
  state.selectedParts[key].both = !state.selectedParts[key].both;
  if (state.selectedParts[key].both) state.selectedParts[key].selected = true;
  renderParts();
}

function formatFtu(v) {
  return v === Math.floor(v) ? v.toString() : v.toFixed(1);
}

function calculate() {
  const parts = state.ageType === 'adult' ? ADULT_FTU : CHILD_PARTS;
  const ftuData = state.ageType === 'child' ? CHILD_FTU[state.childAge] : null;

  let totalOnce = 0;
  const details = [];

  Object.entries(parts).forEach(([key, part]) => {
    const ps = state.selectedParts[key];
    if (!ps || !ps.selected) return;
    const baseFtu = state.ageType === 'adult' ? part.ftu : ftuData[key];
    const multiplier = (part.paired && ps.both) ? 2 : 1;
    const ftu = baseFtu * multiplier;
    totalOnce += ftu;
    let label = part.name;
    if (part.paired && ps.both) label = part.pairLabel;
    details.push({ label, ftu });
  });

  if (totalOnce === 0) {
    alert('塗布部位を1つ以上選択してください');
    return;
  }

  state.days = parseInt(document.getElementById('days').value) || 7;
  const daily = totalOnce * state.frequency;
  const total = daily * state.days;
  const totalGram = total * 0.5;

  // 結果を保持
  state.lastCalcResult = { totalOnce, daily, total, totalGram, details };

  // 表示更新
  document.getElementById('ftu-once').textContent = formatFtu(totalOnce);
  document.getElementById('gram-once').textContent = `（${formatFtu(totalOnce * 0.5)} g）`;
  document.getElementById('ftu-daily').textContent = formatFtu(daily);
  document.getElementById('gram-daily').textContent = `（${formatFtu(daily * 0.5)} g）`;
  document.getElementById('ftu-total').textContent = formatFtu(total);
  document.getElementById('gram-total').textContent = `（${formatFtu(total * 0.5)} g）`;

  const detailEl = document.getElementById('result-detail');
  detailEl.innerHTML = '';
  details.forEach(d => {
    const row = document.createElement('div');
    row.className = 'detail-row';
    row.innerHTML = `
      <span class="detail-name">${d.label}</span>
      <span class="detail-value">${formatFtu(d.ftu)} FTU（${formatFtu(d.ftu * 0.5)} g）</span>
    `;
    detailEl.appendChild(row);
  });

  const summaryRow = document.createElement('div');
  summaryRow.className = 'detail-row';
  summaryRow.innerHTML = `
    <span class="detail-name">処方計算</span>
    <span class="detail-value">${formatFtu(totalOnce)} FTU × ${state.frequency}回/日 × ${state.days}日</span>
  `;
  detailEl.appendChild(summaryRow);

  const tubeInfo = getTubeEstimate(totalGram);
  const tubeRow = document.createElement('div');
  tubeRow.className = 'detail-row';
  tubeRow.innerHTML = `
    <span class="detail-name">チューブ目安</span>
    <span class="detail-value">${tubeInfo}</span>
  `;
  detailEl.appendChild(tubeRow);

  document.getElementById('result').classList.remove('hidden');
  document.getElementById('rx-section').classList.remove('hidden');
  document.getElementById('result').scrollIntoView({ behavior: 'smooth' });
}

function getTubeEstimate(grams) {
  return [5, 10, 25].map(size => `${size}g×${Math.ceil(grams / size)}本`).join('  /  ');
}

// ===== 処方内容入力 =====

function addRxDrug() {
  const id = ++rxIdCounter;
  state.rxDrugs.push({ id, name: '', quantity: '', unit: 'g' });
  renderRxList();
}

function removeRxDrug(id) {
  state.rxDrugs = state.rxDrugs.filter(d => d.id !== id);
  renderRxList();
}

function renderRxList() {
  const container = document.getElementById('rx-list');
  container.innerHTML = '';

  state.rxDrugs.forEach((drug, idx) => {
    const div = document.createElement('div');
    div.className = 'rx-row';
    div.innerHTML = `
      <div class="rx-row-header">
        <span class="rx-row-label">薬品 ${idx + 1}</span>
        ${state.rxDrugs.length > 1 ? `<button class="rx-remove-btn" data-id="${drug.id}">×</button>` : ''}
      </div>
      <div class="rx-fields three-col">
        <div class="rx-field">
          <label>薬品名</label>
          <input type="text" data-id="${drug.id}" data-field="name" value="${esc(drug.name)}" placeholder="例: ヒルドイドソフト軟膏">
        </div>
        <div class="rx-field">
          <label>処方量</label>
          <input type="number" data-id="${drug.id}" data-field="quantity" value="${esc(drug.quantity)}" placeholder="25" step="any">
        </div>
        <div class="rx-field">
          <label>単位</label>
          <input type="text" data-id="${drug.id}" data-field="unit" value="${esc(drug.unit)}" placeholder="g">
        </div>
      </div>
    `;
    container.appendChild(div);
  });

  // イベント
  container.querySelectorAll('.rx-remove-btn').forEach(btn => {
    btn.addEventListener('click', () => removeRxDrug(parseInt(btn.dataset.id)));
  });
  container.querySelectorAll('.rx-field input').forEach(input => {
    input.addEventListener('input', (e) => {
      const drug = state.rxDrugs.find(d => d.id === parseInt(e.target.dataset.id));
      if (drug) drug[e.target.dataset.field] = e.target.value;
    });
  });
}

// ===== 差分計算 =====

function calculateDiff() {
  if (!state.lastCalcResult) {
    alert('先にFTU計算を行ってください');
    return;
  }

  // 処方入力値を最新化
  document.querySelectorAll('.rx-field input').forEach(input => {
    const drug = state.rxDrugs.find(d => d.id === parseInt(input.dataset.id));
    if (drug) drug[input.dataset.field] = input.value;
  });

  const validDrugs = state.rxDrugs.filter(d => d.name && d.quantity);
  if (validDrugs.length === 0) {
    alert('薬品名と処方量を入力してください');
    return;
  }

  const idealGram = state.lastCalcResult.totalGram;
  const rxTotalGram = validDrugs.reduce((sum, d) => sum + parseFloat(d.quantity || 0), 0);
  const diff = rxTotalGram - idealGram;

  const container = document.getElementById('diff-detail');
  container.innerHTML = '';

  // 各薬品行
  validDrugs.forEach(d => {
    const row = document.createElement('div');
    row.className = 'diff-row';
    row.innerHTML = `
      <span class="diff-name">${esc(d.name)}</span>
      <span class="diff-rx">${esc(d.quantity)}${esc(d.unit)}</span>
    `;
    container.appendChild(row);
  });

  // 合計行
  const totalRow = document.createElement('div');
  totalRow.className = 'diff-row';
  totalRow.style.borderTop = '2px solid #eee';
  totalRow.style.paddingTop = '8px';
  totalRow.style.marginTop = '4px';

  let gapClass, gapText;
  if (Math.abs(diff) < 0.5) {
    gapClass = 'diff-ok';
    gapText = '適量';
  } else if (diff > 0) {
    gapClass = 'diff-over';
    gapText = `+${formatFtu(diff)}g 余裕あり`;
  } else {
    gapClass = 'diff-short';
    gapText = `${formatFtu(diff)}g 不足`;
  }

  totalRow.innerHTML = `
    <span class="diff-name">
      処方量合計 <strong>${formatFtu(rxTotalGram)}g</strong>
      ／ FTU推奨 <strong>${formatFtu(idealGram)}g</strong>
    </span>
    <span class="diff-gap ${gapClass}">${gapText}</span>
  `;
  container.appendChild(totalRow);

  document.getElementById('diff-result').classList.remove('hidden');
  document.getElementById('diff-result').scrollIntoView({ behavior: 'smooth' });
}

// ===== AI分析文生成 =====

async function generateAiText() {
  if (!GEMINI_API_KEY) {
    alert('API設定からGemini APIキーを入力してください');
    return;
  }
  const btn = document.getElementById('ai-btn');
  btn.disabled = true;
  btn.textContent = '生成中...';

  // 処方入力値を最新化
  document.querySelectorAll('.rx-field input').forEach(input => {
    const drug = state.rxDrugs.find(d => d.id === parseInt(input.dataset.id));
    if (drug) drug[input.dataset.field] = input.value;
  });

  const validDrugs = state.rxDrugs.filter(d => d.name && d.quantity);
  const idealGram = state.lastCalcResult.totalGram;
  const rxTotalGram = validDrugs.reduce((sum, d) => sum + parseFloat(d.quantity || 0), 0);
  const diff = rxTotalGram - idealGram;

  const partsText = state.lastCalcResult.details.map(d => d.label).join('、');

  const drugList = validDrugs.map(d => `${d.name} ${d.quantity}${d.unit}`).join('\n');

  const prompt = `あなたは薬局の薬剤師です。以下の外用薬処方について、FTU（Finger Tip Unit）に基づく適正使用量との差分を分析し、疑義照会用のコメントを作成してください。

【患者情報】
- 年齢区分: ${state.ageType === 'adult' ? '成人' : '小児（' + state.childAge + '）'}

【塗布条件】
- 塗布部位: ${partsText}
- 塗布回数: 1日${state.frequency}回
- 処方日数: ${state.days}日分

【FTU計算による推奨量】
- 1回あたり: ${formatFtu(state.lastCalcResult.totalOnce * 0.5)}g
- トータル推奨量: ${formatFtu(idealGram)}g

【実際の処方内容】
${drugList}
- 処方量合計: ${formatFtu(rxTotalGram)}g

【差分】
${formatFtu(diff)}g（${diff >= 0 ? '余裕あり' : '不足'}）

上記を踏まえ、以下の形式で簡潔にコメントを作成してください：
- 処方量と推奨量の比較
- 不足の場合は追加処方の提案、過剰の場合は適正使用の確認
- 丁寧かつ簡潔な薬剤師としての文体
- 200文字以内`;

  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${GEMINI_API_KEY}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.3, maxOutputTokens: 500 },
      }),
    });

    if (!res.ok) {
      throw new Error(`APIエラー: ${res.status} ${res.statusText}`);
    }
    const data = await res.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) {
      throw new Error('AIからの応答が空でした。APIキーやリクエスト内容を確認してください。');
    }

    document.getElementById('ai-text').value = text.trim();
    document.getElementById('ai-result').classList.remove('hidden');
    document.getElementById('ai-result').scrollIntoView({ behavior: 'smooth' });

  } catch (err) {
    alert('AI生成エラー: ' + err.message);
  } finally {
    btn.disabled = false;
    btn.textContent = '疑義照会文';
  }
}

// ===== 適用コメント生成 =====

async function generateApplyComment() {
  if (!GEMINI_API_KEY) {
    alert('API設定からGemini APIキーを入力してください');
    return;
  }
  const btn = document.getElementById('ai-apply-btn');
  btn.disabled = true;
  btn.textContent = '生成中...';

  document.querySelectorAll('.rx-field input').forEach(input => {
    const drug = state.rxDrugs.find(d => d.id === parseInt(input.dataset.id));
    if (drug) drug[input.dataset.field] = input.value;
  });

  const validDrugs = state.rxDrugs.filter(d => d.name && d.quantity);
  const calc = state.lastCalcResult;
  if (!calc) {
    alert('先にFTU計算と差分計算を行ってください');
    btn.disabled = false;
    btn.textContent = '適用コメント';
    return;
  }

  const idealGram = calc.totalGram;
  const rxTotalGram = validDrugs.reduce((sum, d) => sum + parseFloat(d.quantity || 0), 0);
  const diff = rxTotalGram - idealGram;
  const dailyGram = calc.daily * 0.5;
  const partsText = calc.details.map(d => d.label).join('、');
  const drugList = validDrugs.map(d => `${d.name} ${d.quantity}${d.unit}`).join('、');

  const prompt = `あなたは薬局の薬剤師です。外用薬の処方量とFTU（Finger Tip Unit）に基づく推奨量の差分から、適用コメント（処方提案コメント）を作成してください。

【計算根拠】
- 塗布部位: ${partsText}
- 1日${state.frequency}回塗布 × ${state.days}日分
- 1回あたり: ${formatFtu(calc.totalOnce)} FTU（${formatFtu(calc.totalOnce * 0.5)}g）
- 1日あたり: ${formatFtu(calc.daily)} FTU（${formatFtu(dailyGram)}g）
- FTU推奨総量: ${formatFtu(idealGram)}g

【処方内容】
${drugList}
処方量合計: ${formatFtu(rxTotalGram)}g

【差分】
${diff >= 0 ? formatFtu(diff) + 'g余裕あり' : formatFtu(Math.abs(diff)) + 'g不足'}

以下の形式で簡潔な適用コメントを作成してください：
- FTU計算に基づき、○○（部位）に1日${state.frequency}回・${state.days}日間塗布する場合、推奨量は${formatFtu(idealGram)}gである
- 現在の処方量${formatFtu(rxTotalGram)}gでは${diff >= 0 ? '十分である' : formatFtu(Math.abs(diff)) + 'g不足する'}
${diff < 0 ? `- 追加でXg処方すると、Y日分の使用が可能になる（1日あたり${formatFtu(dailyGram)}g使用のため）` : ''}
- 具体的な数値を用いて根拠を明確にする
- 薬品名を含める
- 150文字以内で簡潔に

コメント本文のみ出力してください。`;

  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${GEMINI_API_KEY}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.2, maxOutputTokens: 400 },
      }),
    });

    if (!res.ok) {
      throw new Error(`APIエラー: ${res.status} ${res.statusText}`);
    }
    const data = await res.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) {
      throw new Error('AIからの応答が空でした。APIキーやリクエスト内容を確認してください。');
    }

    document.getElementById('ai-text').value = text.trim();
    document.getElementById('ai-result').classList.remove('hidden');
    document.getElementById('ai-result').scrollIntoView({ behavior: 'smooth' });

  } catch (err) {
    alert('AI生成エラー: ' + err.message);
  } finally {
    btn.disabled = false;
    btn.textContent = '適用コメント';
  }
}

// ===== コピー =====

function copyAiText() {
  const textarea = document.getElementById('ai-text');
  textarea.select();
  navigator.clipboard.writeText(textarea.value).then(() => {
    const btn = document.getElementById('copy-btn');
    btn.textContent = '✓';
    setTimeout(() => btn.textContent = 'コピー', 1500);
  }).catch(() => {
    alert('コピーに失敗しました');
  });
}

// ===== ページへの自動入力 =====

async function pasteToPage() {
  const selector = document.getElementById('paste-selector').value.trim();
  const text = document.getElementById('ai-text').value;
  const statusEl = document.getElementById('paste-status');

  if (!selector) {
    statusEl.className = 'paste-status paste-err';
    statusEl.textContent = 'セレクタを入力してください';
    return;
  }
  if (!text) {
    statusEl.className = 'paste-status paste-err';
    statusEl.textContent = '先にAI文を生成してください';
    return;
  }

  // セレクタを保存
  chrome.storage.local.set({ pasteSelector: selector });

  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

    const results = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: (sel, val) => {
        let el = null;
        if (sel.startsWith('/') || sel.startsWith('(')) {
          const result = document.evaluate(sel, document, null, XPathResult.FIRST_ORDERED_NODE_TYPE, null);
          el = result.singleNodeValue;
        } else {
          el = document.querySelector(sel);
        }
        if (!el) return { ok: false, error: '要素が見つかりません' };
        if (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT') {
          el.focus();
          el.value = val;
          el.dispatchEvent(new Event('input', { bubbles: true }));
          el.dispatchEvent(new Event('change', { bubbles: true }));
        } else if (el.isContentEditable) {
          el.focus();
          el.textContent = val;
          el.dispatchEvent(new Event('input', { bubbles: true }));
        } else {
          return { ok: false, error: 'テキスト入力可能な要素ではありません' };
        }
        return { ok: true };
      },
      args: [selector, text],
    });

    const result = results[0]?.result;
    if (result?.ok) {
      statusEl.className = 'paste-status paste-ok';
      statusEl.textContent = '入力しました';
    } else {
      statusEl.className = 'paste-status paste-err';
      statusEl.textContent = result?.error || '入力失敗';
    }

  } catch (err) {
    statusEl.className = 'paste-status paste-err';
    statusEl.textContent = 'エラー: ' + err.message;
  }
}

document.addEventListener('DOMContentLoaded', init);
