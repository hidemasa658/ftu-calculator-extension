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

// 小児FTUデータ（子供は片腕・片手がまとまっている、片脚・片足がまとまっている）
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

let state = {
  ageType: 'adult',
  childAge: '3-6m',
  selectedParts: {},  // { partKey: { selected: bool, both: bool } }
  frequency: 1,
  days: 7,
};

function init() {
  setupAgeToggle();
  setupFrequency();
  setupDays();
  renderParts();
  document.getElementById('calc-btn').addEventListener('click', calculate);
}

function setupAgeToggle() {
  document.querySelectorAll('.toggle-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.toggle-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      state.ageType = btn.dataset.age;

      const childGroup = document.getElementById('child-age-group');
      if (state.ageType === 'child') {
        childGroup.classList.remove('hidden');
      } else {
        childGroup.classList.add('hidden');
      }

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
    let v = parseInt(input.value) || 1;
    v = Math.max(1, Math.min(365, v));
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
      bothBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        toggleBoth(key);
      });
      right.appendChild(bothBtn);
      card.appendChild(right);
    }

    container.appendChild(card);
  });
}

function togglePart(key) {
  if (!state.selectedParts[key]) {
    state.selectedParts[key] = { selected: false, both: false };
  }
  state.selectedParts[key].selected = !state.selectedParts[key].selected;
  if (!state.selectedParts[key].selected) {
    state.selectedParts[key].both = false;
  }
  renderParts();
}

function toggleBoth(key) {
  if (!state.selectedParts[key]) {
    state.selectedParts[key] = { selected: false, both: false };
  }
  // 両方を押したら自動的にselectedもtrue
  state.selectedParts[key].both = !state.selectedParts[key].both;
  if (state.selectedParts[key].both) {
    state.selectedParts[key].selected = true;
  }
  renderParts();
}

function formatFtu(v) {
  if (v === Math.floor(v)) return v.toString();
  return v % 1 === 0.5 ? v.toFixed(1) : v.toFixed(1);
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
    if (part.paired && ps.both) {
      label = part.pairLabel;
    }

    details.push({ label, ftu });
  });

  if (totalOnce === 0) {
    alert('塗布部位を1つ以上選択してください');
    return;
  }

  state.days = parseInt(document.getElementById('days').value) || 7;

  const daily = totalOnce * state.frequency;
  const total = daily * state.days;

  // 表示更新
  document.getElementById('ftu-once').textContent = formatFtu(totalOnce);
  document.getElementById('gram-once').textContent = `（${formatFtu(totalOnce * 0.5)} g）`;

  document.getElementById('ftu-daily').textContent = formatFtu(daily);
  document.getElementById('gram-daily').textContent = `（${formatFtu(daily * 0.5)} g）`;

  document.getElementById('ftu-total').textContent = formatFtu(total);
  document.getElementById('gram-total').textContent = `（${formatFtu(total * 0.5)} g）`;

  // 詳細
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

  // 回数・日数のサマリー行
  const summaryRow = document.createElement('div');
  summaryRow.className = 'detail-row';
  summaryRow.innerHTML = `
    <span class="detail-name">処方計算</span>
    <span class="detail-value">${formatFtu(totalOnce)} FTU × ${state.frequency}回/日 × ${state.days}日</span>
  `;
  detailEl.appendChild(summaryRow);

  // チューブ本数の目安（5g, 10g, 25g）
  const totalGram = total * 0.5;
  const tubeInfo = getTubeEstimate(totalGram);
  const tubeRow = document.createElement('div');
  tubeRow.className = 'detail-row';
  tubeRow.innerHTML = `
    <span class="detail-name">チューブ目安</span>
    <span class="detail-value">${tubeInfo}</span>
  `;
  detailEl.appendChild(tubeRow);

  document.getElementById('result').classList.remove('hidden');

  // スクロール
  document.getElementById('result').scrollIntoView({ behavior: 'smooth' });
}

function getTubeEstimate(grams) {
  const tubes = [5, 10, 25];
  const results = tubes.map(size => {
    const count = Math.ceil(grams / size);
    return `${size}g×${count}本`;
  });
  return results.join('  /  ');
}

document.addEventListener('DOMContentLoaded', init);
