/* CodeBloom interactive lesson demos (chapters 1-2). Loaded once by lesson-detail; inline onclick handlers in the lesson HTML call these globals. */
const mockOutputs = {
  "car-demo": "Toyota Yaris\nHonda Civic",
  "student-attr": "[Compile OK] สร้างโครงสร้าง Student พร้อม Attribute 4 ตัวสำเร็จ",
  "student-method": "Pemika กำลังเรียน\nPemika ส่งงานแล้ว",
  "bank-encap": "deposit(500.0) -> OK\ndeposit(-200.0) -> Rejected (amount <= 0)\nBalance: 500.0",
  "student-getter": "setAge(20) -> OK\ngetAge() -> 20",
  "vehicle-inherit": "Vehicle is starting\nOpening car door",
  "calc-overload": "add(3, 5) -> 8\nadd(3, 5, 2) -> 10\nadd(2.5, 1.5) -> 4.0",
  "animal-override": "Animal makes a sound\nDog barks\nCat meows",
  "runtime-poly": "Dog barks\nCat meows",
  "animal-abstract": "Dog barks\nAnimal is sleeping",
  "payment-interface": "Pay by cash: 350.0\nPay by card: 1290.0",
  "book-ctor": "Created book1: Java Basics (Somchai)\nCreated book2: OOP Guide (Suda)",
  "calc-mul": "multiply(6, 7) -> 42\nCalculation completed",
  "vehicle-override": "Car is driving",
  "ch2-var-demo": "favFruit = apple\nscore = 15",
  "ch2-array-ops": "พบ 30 ที่ index: 2\nเรียงลำดับแล้ว: [10, 20, 30, 50]\nหลังแก้ไข score[1] = 25: [10, 25, 30, 50]",
  "ch2-product-val": "setPrice(-100) -> ถูกปฏิเสธ (ราคาต้อง > 0)\nsetPrice(250.0) -> บันทึกสำเร็จ\ngetPrice() -> 250.0",
  "ch2-cast-demo": "finalPrice = 159\nstatus = A\nb = 21"
};

/* =========================================================
   CHAPTER 2 LESSONS (ตัวแปร, ชนิดข้อมูล, Array, Access & Type Casting)
   ========================================================= */

function setFruitBox(name, color) {
  const icon = document.querySelector('#fruitSvgIcon circle');
  const lbl = document.getElementById('fruitSvgLabel');
  const codeVal = document.getElementById('fruitCodeVal');
  const status = document.getElementById('fruitBoxStatus');
  if (icon) icon.setAttribute('fill', color);
  if (lbl) lbl.textContent = `'${name}'`;
  if (codeVal) codeVal.textContent = `'${name}'`;
  if (status) status.textContent = `ตัวแปร favFruit เก็บค่า '${name}'`;
}

const fruitList = ["'banana'", "'apple'", "'orange'"];
function selectFruitIndex(idx) {
  document.querySelectorAll('#fruitArrayCells .array-cell').forEach((el, i) => {
    el.classList.toggle('active-cell', i === idx);
  });
  document.querySelectorAll('#fruitArrayIndices .array-idx-label').forEach((el, i) => {
    el.classList.toggle('active-idx', i === idx);
  });
  const preview = document.getElementById('arrayCodePreview');
  const res = document.getElementById('arrayResultText');
  if (preview) preview.textContent = `myFruits[${idx}]`;
  if (res) res.textContent = `Result: ${fruitList[idx]}`;
}

function updateCastSim() {
  const input = document.getElementById('castInputNum');
  const res = document.getElementById('castSimResult');
  const lost = document.getElementById('castSimLost');
  if (!input || !res || !lost) return;
  const val = parseFloat(input.value);
  if (isNaN(val)) {
    res.textContent = '0';
    lost.textContent = '';
    return;
  }
  const intVal = Math.trunc(val);
  const diff = Math.abs(val - intVal).toFixed(2);
  res.textContent = intVal;
  lost.textContent = `(ส่วนทศนิยมที่ถูกตัดทิ้ง: ${diff})`;
}

/* =========================================================
   LESSON 2.4 TYPE CASTING INTERACTIVE LAB & PLAYGROUND
   ========================================================= */
const tcState = { mode: 'implicit', value: 80 };
const TC_PRESETS = {
  implicit: `int score = 80;\ndouble result = score;\nchar grade = 'A';\nint code = grade;\n\nSystem.out.println("result = " + result);\nSystem.out.println("code of 'A' = " + code);`,
  explicit: `double price = 89.9;\nint truncated = (int) price;\ndouble avg = 7.8;\nint whole = (int) avg;\n\nSystem.out.println("truncated = " + truncated);\nSystem.out.println("whole = " + whole);`,
  parsing: `String rawScore = "20";\nint score = Integer.parseInt(rawScore);\nint total = score + 15;\nString label = String.valueOf(90);\n\nSystem.out.println("total = " + total);\nSystem.out.println("label = " + label);`
};

function initTypeCastingLesson() {
  const ed = document.getElementById('code-editor');
  if (ed) {
    ed.value = TC_PRESETS.implicit;
    renderTcDiagram();
    runTcPlayground();
  }
}

function setCastingMode(mode) {
  tcState.mode = mode;
  const btnI = document.getElementById('btn-mode-implicit');
  const btnE = document.getElementById('btn-mode-explicit');
  const slider = document.getElementById('diagram-slider');
  const input = document.getElementById('diagram-input');
  const lbl = document.getElementById('slider-range-label');
  if (!btnI || !btnE || !slider || !input) return;

  if (mode === 'implicit') {
    btnI.className = 'mini-btn primary-mini';
    btnE.className = 'mini-btn';
    slider.step = '1'; input.step = '1';
    if (lbl) lbl.textContent = '0 – 100 (int)';
    tcState.value = Math.round(Number(tcState.value) || 80);
  } else {
    btnE.className = 'mini-btn primary-mini';
    btnI.className = 'mini-btn';
    slider.step = '0.1'; input.step = '0.1';
    if (lbl) lbl.textContent = '0.0 – 100.0 (double)';
    const num = Number(tcState.value);
    tcState.value = Number.isInteger(num) ? Number((num + 0.9).toFixed(1)) : Number(num.toFixed(1));
  }
  slider.value = tcState.value;
  input.value = tcState.value;
  renderTcDiagram();
}

function syncFromSlider(val) {
  tcState.value = tcState.mode === 'implicit' ? parseInt(val, 10) : parseFloat(val);
  const inp = document.getElementById('diagram-input');
  if (inp) inp.value = tcState.value;
  renderTcDiagram();
}

function syncFromInput(val) {
  if (val === '' || Number.isNaN(Number(val))) return;
  tcState.value = tcState.mode === 'implicit' ? parseInt(val, 10) : parseFloat(val);
  const sl = document.getElementById('diagram-slider');
  if (sl) sl.value = tcState.value;
  renderTcDiagram();
}

function renderTcDiagram() {
  const sBadge = document.getElementById('source-type-badge');
  const tBadge = document.getElementById('target-type-badge');
  const sVal = document.getElementById('source-value');
  const tVal = document.getElementById('target-value');
  const sCode = document.getElementById('source-code');
  const tCode = document.getElementById('target-code');
  const track = document.getElementById('arrow-track');
  const caption = document.getElementById('arrow-caption');
  const note = document.getElementById('diagram-note');
  const bSrc = document.getElementById('box-source');
  const bTgt = document.getElementById('box-target');
  if (!sVal || !tVal) return;

  if (tcState.mode === 'implicit') {
    const intVal = Math.trunc(Number(tcState.value) || 80);
    const dblVal = intVal.toFixed(1);
    sBadge.textContent = 'int'; sBadge.style.cssText = 'background:#eff6ff;color:#1d4ed8;';
    tBadge.textContent = 'double'; tBadge.style.cssText = 'background:#ecfdf5;color:#047857;';
    bSrc.className = 'tc-box'; bTgt.className = 'tc-box target-implicit';
    sVal.textContent = String(intVal);
    tVal.textContent = dblVal; tVal.style.color = '#047857';
    sCode.textContent = `int score = ${intVal};`;
    tCode.textContent = 'double result = score;';
    track.className = 'glow-track-implicit';
    caption.textContent = 'อัตโนมัติ (ไม่เสียข้อมูล)'; caption.style.cssText = 'margin-top:8px;background:#ecfdf5;color:#047857;';
    note.style.cssText = 'margin:14px 0 0;border-left-color:#10b981;background:#ecfdf5;color:#065f46;';
    note.innerHTML = `<b>ผลลัพธ์:</b> ชนิด <code>int</code> (${intVal}) ถูกแปลงเป็น <code>double</code> (${dblVal}) โดยอัตโนมัติ`;
  } else {
    const dblVal = Number(tcState.value) || 89.9;
    const trunc = Math.trunc(dblVal);
    const lost = Math.abs(dblVal - trunc).toFixed(2);
    sBadge.textContent = 'double'; sBadge.style.cssText = 'background:#fef3c7;color:#92400e;';
    tBadge.textContent = 'int'; tBadge.style.cssText = 'background:#fee2e2;color:#b91c1c;';
    bSrc.className = 'tc-box source-explicit'; bTgt.className = 'tc-box target-explicit';
    sVal.textContent = dblVal.toFixed(1);
    tVal.textContent = String(trunc); tVal.style.color = '#b91c1c';
    sCode.textContent = `double price = ${dblVal.toFixed(1)};`;
    tCode.textContent = 'int value = (int) price;';
    track.className = 'glow-track-explicit';
    caption.textContent = 'กำหนดเอง (ตัดทศนิยมทิ้ง)'; caption.style.cssText = 'margin-top:8px;background:#fef3c7;color:#92400e;';
    note.style.cssText = 'margin:14px 0 0;border-left-color:#d97706;background:#fffbeb;color:#78350f;';
    note.innerHTML = `<b>ผลลัพธ์:</b> ระบุ <code>(int)</code> แปลง ${dblVal.toFixed(1)} → <b>${trunc}</b> (ตัดทศนิยม ~${lost} ทิ้ง ไม่ใช่การปัดเศษ)`;
  }
}

function selectComparisonCard(type) {
  const cI = document.getElementById('card-implicit');
  const cE = document.getElementById('card-explicit');
  const title = document.getElementById('detail-title');
  const safety = document.getElementById('detail-safety');
  const syntax = document.getElementById('detail-syntax');
  const dir = document.getElementById('detail-direction');
  const loss = document.getElementById('detail-loss');
  if (!cI || !cE) return;

  if (type === 'implicit') {
    cI.className = 'tc-card-btn active-implicit'; cE.className = 'tc-card-btn';
    title.textContent = 'รายละเอียด: Implicit Casting (การแปลงอัตโนมัติ)';
    safety.textContent = 'ปลอดภัยสูง (Lossless)'; safety.style.cssText = 'background:#ecfdf5;color:#047857;';
    syntax.textContent = 'ไม่ต้องใส่วงเล็บ ( )';
    dir.textContent = 'เล็ก → ใหญ่ (เช่น int → double)';
    loss.textContent = 'ไม่ตัดทศนิยม / ไม่เสียค่า';
  } else {
    cE.className = 'tc-card-btn active-explicit'; cI.className = 'tc-card-btn';
    title.textContent = 'รายละเอียด: Explicit Casting (การแปลงแบบกำหนดเอง)';
    safety.textContent = 'ระวังการตัดทศนิยม (Narrowing)'; safety.style.cssText = 'background:#fef3c7;color:#92400e;';
    syntax.textContent = 'ระบุชนิดในวงเล็บ เช่น (int)';
    dir.textContent = 'ใหญ่ → เล็ก (เช่น double → int)';
    loss.textContent = 'ตัดทศนิยมทิ้ง (ไม่ปัดเศษ)';
  }
}

function loadTcPreset(key) {
  const ed = document.getElementById('code-editor');
  if (ed) { ed.value = TC_PRESETS[key] || TC_PRESETS.implicit; runTcPlayground(); }
}

function runTcPlayground() {
  const ed = document.getElementById('code-editor');
  const out = document.getElementById('code-output');
  if (!ed || !out) return;
  const lines = ed.value.split('\n');
  const env = {};
  const logs = [];

  const evalExpr = (expr) => {
    const t = expr.trim();
    if (/^\(\s*int\s*\)\s*["']/.test(t)) throw new Error('Compile Error: String cannot be converted to int (ใช้ Integer.parseInt(...) แทน)');
    const pM = t.match(/^Integer\.parseInt\(\s*"([^"]*)"\s*\)$/);
    if (pM) { const n = Number(pM[1]); if (!pM[1].trim() || !Number.isInteger(n)) throw new Error(`NumberFormatException: "${pM[1]}"`); return { type: 'int', value: n }; }
    const vM = t.match(/^String\.valueOf\(\s*(.+?)\s*\)$/);
    if (vM) return { type: 'String', value: String(evalExpr(vM[1]).value) };
    const iM = t.match(/^\(\s*int\s*\)\s*(.+)$/);
    if (iM) return { type: 'int', value: Math.trunc(Number(evalExpr(iM[1]).value)) };
    const dM = t.match(/^\(\s*double\s*\)\s*(.+)$/);
    if (dM) return { type: 'double', value: Number(evalExpr(dM[1]).value) };
    const dpM = t.match(/^Double\.parseDouble\(\s*"([^"]*)"\s*\)$/);
    if (dpM) { const n = Number(dpM[1]); if (!dpM[1].trim() || Number.isNaN(n)) throw new Error(`NumberFormatException: "${dpM[1]}"`); return { type: 'double', value: n }; }
    if (/^".*"$/.test(t)) return { type: 'String', value: t.slice(1, -1) };
    if (/^'.'$/.test(t)) return { type: 'char', value: t[1] };
    if (/^-?\d+$/.test(t)) return { type: 'int', value: parseInt(t, 10) };
    if (/^-?\d+\.\d+$/.test(t)) return { type: 'double', value: parseFloat(t) };
    if (env[t]) return env[t];
    if (t.includes('+')) {
      const parts = t.split('+').map(p => evalExpr(p));
      if (parts.some(p => p.type === 'String')) return { type: 'String', value: parts.map(p => String(p.value)).join('') };
      const sum = parts.reduce((acc, p) => acc + Number(p.value), 0);
      return { type: parts.some(p => p.type === 'double') ? 'double' : 'int', value: sum };
    }
    throw new Error(`ไม่สามารถประเมินนิพจน์: ${t}`);
  };

  try {
    for (const rawLine of lines) {
      const line = rawLine.trim().replace(/;$/, '');
      if (!line || line.startsWith('//')) continue;
      const printM = line.match(/^System\.out\.println\((.*)\)$/);
      if (printM) {
        logs.push(String(evalExpr(printM[1]).value));
        continue;
      }
      const declM = line.match(/^(int|double|char|String)\s+([a-zA-Z_]\w*)\s*=\s*(.+)$/);
      if (declM) {
        const [, type, name, rhs] = declM;
        let res = evalExpr(rhs);
        if (type === 'double' && res.type === 'int') res = { type: 'double', value: Number(res.value).toFixed(1) };
        if (type === 'int' && res.type === 'char') res = { type: 'int', value: res.value.charCodeAt(0) };
        if (type === 'int' && res.type === 'double') throw new Error(`Type mismatch: cannot convert double to int (ใช้ (int) ${rhs})`);
        env[name] = res;
        continue;
      }
    }
    out.style.color = '#6ee7b7';
    out.textContent = logs.length ? logs.join('\n') : '(รันสำเร็จ ไม่มีข้อความแสดงผล)';
  } catch (err) {
    out.style.color = '#fda4af';
    out.textContent = 'Error: ' + err.message;
  }
}

function selectV21Card(type) {
  const cA = document.getElementById('card-v21-assign');
  const cC = document.getElementById('card-v21-compare');
  const title = document.getElementById('v21-detail-title');
  const code = document.getElementById('v21-detail-code');
  const res = document.getElementById('v21-detail-res');
  if (!cA || !cC) return;
  if (type === 'assign') {
    cA.className = 'tc-card-btn active-implicit'; cC.className = 'tc-card-btn';
    title.textContent = 'รายละเอียด: เครื่องหมาย = (Variable Assignment)';
    code.textContent = 'int age = 20;';
    res.textContent = 'เก็บเลข 20 ลงในตัวแปร age';
  } else {
    cC.className = 'tc-card-btn active-explicit'; cA.className = 'tc-card-btn';
    title.textContent = 'รายละเอียด: เครื่องหมาย == (Comparison)';
    code.textContent = 'age == 20';
    res.textContent = 'ตรวจสอบว่า age เท่ากับ 20 หรือไม่ (true/false)';
  }
}

function selectV23Card(type) {
  const cP = document.getElementById('card-v23-private');
  const cU = document.getElementById('card-v23-public');
  const title = document.getElementById('v23-detail-title');
  const scope = document.getElementById('v23-detail-scope');
  const use = document.getElementById('v23-detail-use');
  if (!cP || !cU) return;
  if (type === 'private') {
    cP.className = 'tc-card-btn active-implicit'; cU.className = 'tc-card-btn';
    title.textContent = 'รายละเอียด: private (ซ่อนข้อมูล)';
    scope.textContent = 'เข้าถึงได้เฉพาะภายใน Class ที่ประกาศ';
    use.textContent = 'Attribute สำคัญ เช่น balance, password';
  } else {
    cU.className = 'tc-card-btn active-explicit'; cP.className = 'tc-card-btn';
    title.textContent = 'รายละเอียด: public (เปิดสาธารณะ)';
    scope.textContent = 'เข้าถึงได้จากทุก Class ในโปรแกรม';
    use.textContent = 'Method เช่น getBalance(), setPrice()';
  }
}

function answerTcQuiz(num, choice, isCorrect, msg) {
  const fb = document.getElementById(`quiz-feedback-${num}`);
  if (!fb) return;
  document.querySelectorAll(`.quiz-btn-${num}`).forEach(b => {
    const picked = b.textContent.trim().startsWith(`${choice})`);
    b.style.borderColor = picked ? (isCorrect ? '#10b981' : '#ef4444') : '#cbd5e1';
    b.style.background = picked ? (isCorrect ? '#ecfdf5' : '#fef2f2') : '#ffffff';
  });
  fb.textContent = msg;
  fb.style.color = isCorrect ? '#15803d' : '#dc2626';
}

let ch2BankBal = 1000;
function ch2SetBalance(val) {
  const el = document.getElementById('ch2BalanceVal');
  const st = document.getElementById('ch2BankStatus');
  if (val >= 0) {
    ch2BankBal = val;
    if (el) el.textContent = val.toLocaleString('en-US', { minimumFractionDigits: 1 }) + ' ฿';
    if (st) { st.style.color = '#15803d'; st.textContent = `setBalance(${val}) สำเร็จ · อัปเดตยอดเงินเป็น ${val.toLocaleString()} บาท`; }
  } else {
    if (st) { st.style.color = '#dc2626'; st.textContent = `ปฏิเสธ setBalance(${val}) · เงื่อนไข Validation ป้องกันยอดเงินติดลบ`; }
  }
}

function ch2GetBalance() {
  const st = document.getElementById('ch2BankStatus');
  if (st) { st.style.color = '#2563eb'; st.textContent = `getBalance() คืนค่า: ${ch2BankBal.toLocaleString()} บาท`; }
}


let carInstances = [];
const carTemplates = [
  { name: "car1", brand: "Toyota Yaris", color: "#2563eb", colorTh: "สีน้ำเงิน" },
  { name: "car2", brand: "Honda Civic", color: "#22ad83", colorTh: "สีเขียว" },
  { name: "car3", brand: "Mazda 2", color: "#e11d48", colorTh: "สีแดง" }
];

function renderCarSvgObjects() {
  const layer = document.getElementById('carObjectsLayer');
  const counter = document.getElementById('carCounterText');
  if (!layer) return;

  layer.innerHTML = carInstances.map((c, idx) => {
    const x = 326 + idx * 142;
    return `
      <g>
        <rect x="${x}" y="30" width="130" height="150" rx="10" fill="#ffffff" stroke="${c.color}" stroke-width="1.8"/>
        <circle cx="${x + 24}" cy="54" r="8" fill="${c.color}"/>
        <text x="${x + 40}" y="58" font-size="13.5" font-weight="700" fill="#0f172a">${c.name}</text>
        <text x="${x + 14}" y="84" font-size="12" fill="#334155">${c.brand}</text>
        <text x="${x + 14}" y="104" font-size="12" fill="#64748b">${c.colorTh}</text>
        <rect x="${x + 14}" y="124" width="102" height="26" rx="6" fill="${c.running ? '#dcfce7' : '#f1f5f9'}"/>
        <text x="${x + 65}" y="141" text-anchor="middle" font-size="11.5" font-weight="600" fill="${c.running ? '#15803d' : '#475569'}">${c.running ? 'กำลังวิ่ง...' : 'พร้อมใช้งาน'}</text>
      </g>
    `;
  }).join('');

  if (counter) counter.textContent = `สร้างแล้ว ${carInstances.length} Object`;
}

function spawnCarInstance() {
  if (carInstances.length >= 3) {
    document.getElementById('carStageStatus').textContent = "สร้างครบ 3 ตัวอย่างแล้ว (กดรีเซ็ตเพื่อเริ่มใหม่)";
    return;
  }
  const tpl = carTemplates[carInstances.length];
  carInstances.push({ ...tpl, running: false });
  renderCarSvgObjects();
  document.getElementById('carStageStatus').textContent = `สร้าง ${tpl.name} (${tpl.brand} ${tpl.colorTh}) จาก Class: Car`;
}

function startAllCars() {
  carInstances.forEach(c => c.running = true);
  renderCarSvgObjects();
  document.getElementById('carStageStatus').textContent = "เรียกใช้ start() บน Object ทุกตัวสำเร็จ";
  setTimeout(() => {
    carInstances.forEach(c => c.running = false);
    renderCarSvgObjects();
  }, 1500);
}

function resetCarStage() {
  carInstances = [
    { ...carTemplates[0], running: false },
    { ...carTemplates[1], running: false }
  ];
  renderCarSvgObjects();
  const st = document.getElementById('carStageStatus');
  if (st) st.textContent = "สถานะ: พร้อมสร้าง Object จากแม่แบบ Car";
}

let safeBalance = 1000;
function testDeposit(amount) {
  const status = document.getElementById('safeStatusText');
  const svgVal = document.getElementById('safeBalanceSvg');
  if (amount > 0) {
    safeBalance += amount;
    if (svgVal) svgVal.textContent = safeBalance.toLocaleString() + " ฿";
    status.style.color = "#15803d";
    status.textContent = `deposit(${amount}) สำเร็จ · เงื่อนไข amount > 0 ถูกต้อง ยอดเงินใหม่: ${safeBalance.toLocaleString()} บาท`;
  } else {
    status.style.color = "#dc2626";
    status.textContent = `ปฏิเสธ deposit(${amount}) · เงื่อนไข amount > 0 ป้องกันไม่ให้ยอดเงินติดลบ`;
  }
}

function testGetBalance() {
  const status = document.getElementById('safeStatusText');
  status.style.color = "#2563eb";
  status.textContent = `getBalance() คืนค่า: ${safeBalance.toLocaleString()} บาท`;
}

function testInherit(action) {
  const dogRect = document.getElementById('dogNodeRect');
  const catRect = document.getElementById('catNodeRect');
  const st = document.getElementById('inheritStatusText');
  dogRect.setAttribute('stroke', '#cbd5e1');
  catRect.setAttribute('stroke', '#cbd5e1');

  if (action === 'dogEat') {
    dogRect.setAttribute('stroke', '#2563eb');
    st.textContent = 'dog.eat() → สืบทอดมาจาก Animal: "Dog is eating"';
  } else if (action === 'dogBark') {
    dogRect.setAttribute('stroke', '#22ad83');
    st.textContent = 'dog.bark() → Method เฉพาะของ Dog: "Dog barks"';
  } else if (action === 'catSleep') {
    catRect.setAttribute('stroke', '#2563eb');
    st.textContent = 'cat.sleep() → สืบทอดมาจาก Animal: "Cat is sleeping"';
  } else if (action === 'catMeow') {
    catRect.setAttribute('stroke', '#22ad83');
    st.textContent = 'cat.meow() → Method เฉพาะของ Cat: "Cat meows"';
  }
}

function triggerPolySound(target) {
  const dogTxt = document.getElementById('dogSoundBubble');
  const catTxt = document.getElementById('catSoundBubble');
  const st = document.getElementById('polyStatusText');
  if (target === 'dog') {
    dogTxt.textContent = '"โฮ่ง โฮ่ง (กำลังเห่า)"';
    st.textContent = 'เรียก a1.makeSound() บน Dog → แสดงเสียงเห่า';
  } else if (target === 'cat') {
    catTxt.textContent = '"เหมียว~ (กำลังร้อง)"';
    st.textContent = 'เรียก a2.makeSound() บน Cat → แสดงเสียงร้องเหมียว';
  } else {
    dogTxt.textContent = '"โฮ่ง โฮ่ง (Dog barks)"';
    catTxt.textContent = '"เหมียว~ (Cat meows)"';
    st.textContent = 'คำสั่ง makeSound() เดียวกัน แสดงพฤติกรรมต่างกันตามชนิด Object';
  }
}

let coffeeVisible = false;
function brewCoffeeDemo() {
  const cup = document.getElementById('coffeeCupText');
  const st = document.getElementById('coffeeStatusText');
  cup.textContent = 'ผลลัพธ์: ได้กาแฟ 1 แก้ว';
  st.textContent = 'ผู้ใช้กดเพียงปุ่มเดียว ระบบจัดการการต้มน้ำและสกัดกาแฟให้อัตโนมัติ';
}

function toggleCoffeeInternals() {
  coffeeVisible = !coffeeVisible;
  const grp = document.getElementById('coffeeInternalGroup');
  const lbl = document.getElementById('coffeeMaskLabel');
  grp.setAttribute('opacity', coffeeVisible ? '1' : '0.28');
  lbl.textContent = coffeeVisible
    ? 'สถานะ: แสดงรายละเอียดกลไกภายใน (ต้มน้ำ / บด / สกัด)'
    : 'สถานะ: ซ่อนรายละเอียดซับซ้อนจากผู้ใช้';
}

/* =========================================================
   QUIZ & COPY UTILITIES
   ========================================================= */
function checkExtra(name, correct, feedbackId, message) {
  const selected = document.querySelector('input[name="' + name + '"]:checked');
  const target = document.getElementById(feedbackId);
  if (!selected) {
    target.textContent = 'กรุณาเลือกคำตอบก่อน';
    target.style.color = '#b45309';
    return;
  }
  if (selected.value === correct) {
    target.textContent = message;
    target.style.color = '#15803d';
  } else {
    target.textContent = 'ยังไม่ถูกต้อง ลองทบทวนเนื้อหาแล้วตอบอีกครั้ง';
    target.style.color = '#dc2626';
  }
}

function copyCode(btn) {
  try {
    const codeBlock = btn.closest('.code');
    const text = codeBlock ? codeBlock.querySelector('pre').innerText : '';
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => {
        btn.textContent = 'คัดลอกแล้ว';
        setTimeout(() => { btn.textContent = 'คัดลอก'; }, 1200);
      }).catch(() => fallbackCopy(text, btn));
    } else {
      fallbackCopy(text, btn);
    }
  } catch (e) {
    btn.textContent = 'เลือกคัดลอกได้';
  }
}

function runCode(btn) {
  const block = btn.closest('.code');
  if (!block) return;
  const runId = block.dataset.runId || '';
  let panel = block.querySelector('.code-output');
  if (!panel) {
    panel = document.createElement('div');
    panel.className = 'code-output';
    panel.innerHTML = `<div class="output-bar"><span>● Console Output (Java Simulator)</span><button class="output-clear" onclick="this.closest('.code-output').classList.remove('open')">ซ่อน</button></div><pre class="output-body"></pre>`;
    block.appendChild(panel);
  }
  const body = panel.querySelector('.output-body');
  panel.classList.add('open');
  btn.classList.add('running');
  btn.textContent = 'กำลังรัน…';
  body.textContent = 'Compiling...';
  setTimeout(() => {
    body.textContent = mockOutputs[runId] || 'Process finished with exit code 0';
    btn.classList.remove('running');
    btn.textContent = '▶ รันโค้ด';
  }, 260);
}

function fallbackCopy(text, btn) {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  try {
    document.execCommand('copy');
    btn.textContent = 'คัดลอกแล้ว';
  } catch (err) {
    btn.textContent = 'เลือกคัดลอกได้';
  }
  document.body.removeChild(ta);
  setTimeout(() => { btn.textContent = 'คัดลอก'; }, 1200);
}


/* =========================================================
   LESSON 2.3 HANDS-ON LABS (Condition, Validation, Setter)
   ========================================================= */
function labRow(expr, sub, val) {
  const r = document.createElement('div');
  r.className = 'lab-row';
  const a = document.createElement('code'); a.textContent = expr;
  const b = document.createElement('code'); b.className = 'sub'; b.textContent = sub;
  const c = document.createElement('span'); c.className = 'tf ' + (val ? 't' : 'f'); c.textContent = val ? 'true' : 'false';
  r.append(a, b, c);
  return r;
}

function labSetVal(id, text) {
  const el = document.getElementById(id);
  if (!el) return;
  const t = String(text);
  if (el.textContent !== t) {
    el.textContent = t;
    el.classList.add('changed');
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.remove('changed'), 600);
  }
}

function condUpdate() {
  const g = id => document.getElementById(id);
  if (!g('condAge')) return;
  const age = Number(g('condAge').value);
  const score = Number(g('condScore').value);
  const em = g('condEmail').checked;
  const ph = g('condPhone').checked;
  labSetVal('condAgeVal', age);
  labSetVal('condScoreVal', score);
  labSetVal('condEmailVal', em);
  labSetVal('condPhoneVal', ph);
  const adult = age >= 18, verified = em || ph, pass = score >= 50;
  const rows = [
    ['age >= 18', `${age} >= 18`, adult],
    ['emailVerified || phoneVerified', `${em} || ${ph}`, verified],
    ['age >= 18 && (emailVerified || phoneVerified)', `${adult} && ${verified}`, adult && verified],
    ['age >= 18 && score >= 50', `${adult} && ${pass}`, adult && pass],
    ['age >= 18 || score >= 50', `${adult} || ${pass}`, adult || pass],
    ['!(age < 18)', `!(${age < 18})`, !(age < 18)]
  ];
  const box = g('condRows');
  box.replaceChildren(...rows.map(r => labRow(r[0], r[1], r[2])));
  const res = g('condResult');
  const ok = adult && verified;
  res.className = 'lab-result ' + (ok ? 'ok' : 'bad');
  res.textContent = ok
    ? 'Register Success: อายุผ่าน และยืนยันอย่างน้อยหนึ่งรายการ'
    : (!adult ? 'Register Failed: ไม่ผ่านเงื่อนไขอายุ (age >= 18 เป็น false)' : 'Register Failed: ยังไม่ได้ยืนยันอีเมลหรือโทรศัพท์');
}

function condPreset(age, score, em, ph) {
  const g = id => document.getElementById(id);
  if (!g('condAge')) return;
  g('condAge').value = age; g('condScore').value = score;
  g('condEmail').checked = em; g('condPhone').checked = ph;
  condUpdate();
}

function valUpdate() {
  const g = id => document.getElementById(id);
  if (!g('valAge')) return;
  const ageStr = g('valAge').value.trim();
  const email = g('valEmail').value;
  const sid = g('valId').value.trim();
  const isNum = /^\d+$/.test(ageStr);
  const age = isNum ? Number(ageStr) : NaN;
  g('valLen').textContent = `(ความยาว ${sid.length})`;
  const rules = [
    ['Type', 'อายุต้องเป็นตัวเลข', 'isNumber(age)', isNum],
    ['Range', 'อายุ 18–60 ปี รวมค่าขอบ', 'age >= 18 && age <= 60', isNum && age >= 18 && age <= 60],
    ['Empty', 'อีเมลต้องไม่ว่าง', 'email != null && !email.isEmpty()', email.trim() !== ''],
    ['Format', 'อีเมลต้องมี @', 'email.contains("@")', email.includes('@')],
    ['Length', 'รหัสนักศึกษายาว 10 ตัว', 'id.length() == 10', sid.length === 10]
  ];
  g('valRows').replaceChildren(...rules.map(r => labRow(r[2], r[1], r[3])));
  const failed = rules.filter(r => !r[3]).map(r => r[0]);
  const res = g('valResult');
  res.className = 'lab-result ' + (failed.length ? 'bad' : 'ok');
  res.textContent = failed.length
    ? 'ไม่ผ่าน ' + failed.map(f => f + ' Validation').join(', ')
    : 'ผ่าน Validation ทุกเงื่อนไข';
}

function valPreset(age, email, sid) {
  const g = id => document.getElementById(id);
  if (!g('valAge')) return;
  g('valAge').value = age; g('valEmail').value = email; g('valId').value = sid;
  valUpdate();
}

let setterScore = 0;
let setterHistory = [];
function setterRender() {
  const val = document.getElementById('setterVal');
  const log = document.getElementById('setterLog');
  if (!val || !log) return;
  labSetVal('setterVal', setterScore);
  log.replaceChildren(...setterHistory.map(h => {
    const li = document.createElement('li');
    const s = document.createElement('span');
    s.className = h.ok ? 'ok' : 'bad';
    s.textContent = h.ok ? `บันทึก score = ${h.v}` : `ไม่ผ่านเงื่อนไข score ยังเป็น ${h.keep}`;
    li.append(`setScore(${h.v}) → `, s);
    return li;
  }));
}
function setterTry(v) {
  const n = Math.trunc(Number(v));
  if (!Number.isFinite(n)) return;
  const ok = n >= 0 && n <= 100;
  if (ok) setterScore = n;
  setterHistory.push({ v: n, ok, keep: setterScore });
  if (setterHistory.length > 6) setterHistory.shift();
  const inp = document.getElementById('setterIn');
  if (inp) inp.value = n;
  setterRender();
}
function setterCall() {
  const inp = document.getElementById('setterIn');
  if (inp && inp.value !== '') setterTry(inp.value);
}
function setterReset() { setterScore = 0; setterHistory = []; setterRender(); }

function initLogicLabs() { condUpdate(); valUpdate(); setterRender(); }

/* Called by lesson-detail after the lesson HTML is on the page. */
window.cbLessonInit = function () {
  [typeof resetCarStage === 'function' && document.getElementById('carObjectsLayer') ? resetCarStage : null,
   typeof initTypeCastingLesson === 'function' ? initTypeCastingLesson : null,
   typeof initLogicLabs === 'function' ? initLogicLabs : null]
    .forEach(function (fn) { if (fn) { try { fn(); } catch (e) { console.warn('cbLessonInit', e); } } });
};
