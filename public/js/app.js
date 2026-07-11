/**
 * app.js
 * -----------------------------------------------------------
 * ไฟล์หลัก: ควบคุมการทำงานโดยรวมของหน้าเว็บ
 *  1. โหลดอัตราแลกเปลี่ยนล่าสุดตอนเปิดหน้า
 *  2. แสดงผลเป็นการ์ดสวยๆ
 *  3. ส่งข้อมูลอัตราไปให้ Converter และ HistoryChart ใช้งานต่อ
 *  4. จัดการปุ่มรีเฟรช และ auto-refresh ทุก 5 นาที
 * -----------------------------------------------------------
 */

// รายชื่อสกุลเงินหลักที่ต้องการแสดง พร้อม emoji ธงชาติ (แสดงผลอย่างเดียว)
const MAIN_CURRENCIES = [
  { code: 'USD', flag: '🇺🇸', name: 'ดอลลาร์สหรัฐ' },
  { code: 'EUR', flag: '🇪🇺', name: 'ยูโร' },
  { code: 'JPY', flag: '🇯🇵', name: 'เยนญี่ปุ่น' },
  { code: 'CNY', flag: '🇨🇳', name: 'หยวนจีน' },
  { code: 'GBP', flag: '🇬🇧', name: 'ปอนด์สเตอร์ลิง' },
  { code: 'SGD', flag: '🇸🇬', name: 'ดอลลาร์สิงคโปร์' }
];

const state = {
  rates: {} // { USD: {currency_id, mid_rate, buying_sight, selling, period, ...}, ... }
};

const ratesGrid = document.getElementById('ratesGrid');
const lastUpdatedEl = document.getElementById('lastUpdated');
const refreshBtn = document.getElementById('refreshBtn');

/**
 * แปลง object rate หนึ่งตัว ให้เป็น HTML การ์ด
 */
function renderRateCard({ code, flag, rate }) {
  if (!rate) {
    return `
      <div class="rate-card">
        <div class="flag">${flag}</div>
        <div class="code">${code}</div>
        <div class="value">-</div>
        <div class="label">ไม่มีข้อมูล</div>
      </div>`;
  }
  const mid = parseFloat(rate.mid_rate).toFixed(4);
  return `
    <div class="rate-card">
      <div class="flag">${flag}</div>
      <div class="code">${code}</div>
      <div class="value">${mid}</div>
      <div class="label">บาท ต่อ 1 ${code} (${rate.period})</div>
    </div>`;
}

/**
 * โหลดอัตราแลกเปลี่ยนล่าสุดจาก API แล้วอัปเดตหน้าเว็บทุกส่วนที่เกี่ยวข้อง
 */
async function loadRates() {
  ratesGrid.innerHTML = '<p class="loading-text">กำลังโหลดข้อมูล...</p>';
  refreshBtn.disabled = true;

  try {
    const codes = MAIN_CURRENCIES.map((c) => c.code).join(',');
    const { timestamp, rates } = await CurrencyAPI.getLatestRates(codes);

    // แปลง array -> object เข้าถึงง่ายด้วย currency_id เป็น key
    state.rates = {};
    rates.forEach((r) => {
      state.rates[r.currency_id] = r;
    });

    // วาดการ์ดอัตราแลกเปลี่ยน
    ratesGrid.innerHTML = MAIN_CURRENCIES
      .map((c) => renderRateCard({ code: c.code, flag: c.flag, rate: state.rates[c.code] }))
      .join('');

    lastUpdatedEl.textContent = `อัปเดต ${new Date(timestamp).toLocaleString('th-TH', { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short' })}`;

    // ส่งข้อมูลอัตราให้ตัวแปลงสกุลเงินใช้ต่อ
    Converter.rates = state.rates;
    Converter.populateSelects(MAIN_CURRENCIES.map((c) => c.code));

    // ตั้งค่า dropdown ของกราฟ (ครั้งแรกเท่านั้น ป้องกัน select ถูกรีเซ็ตทุกรอบ refresh)
    if (!HistoryChart.currencySelect.options.length) {
      HistoryChart.populateCurrencySelect(MAIN_CURRENCIES.map((c) => c.code));
      HistoryChart.load();
    }
  } catch (err) {
    console.error(err);
    ratesGrid.innerHTML = `<p class="error-text">โหลดข้อมูลไม่สำเร็จ: ${err.message}</p>`;
  } finally {
    refreshBtn.disabled = false;
  }
}

// ----- Event Listeners -----
refreshBtn.addEventListener('click', loadRates);

// ----- เริ่มต้นแอป -----
Converter.init();
HistoryChart.init();
loadRates();

// รีเฟรชข้อมูลอัตโนมัติทุก 5 นาที (300000 ms)
setInterval(loadRates, 5 * 60 * 1000);
