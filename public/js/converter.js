/**
 * converter.js
 * -----------------------------------------------------------
 * ระบบแปลงสกุลเงิน (Currency Converter)
 * ใช้ "mid_rate" (อัตรากลาง เทียบ 1 หน่วยสกุลเงินต่างประเทศ = กี่บาท)
 * ที่ดึงมาจาก state.rates (อัปเดตโดย app.js ทุกครั้งที่โหลด/รีเฟรชข้อมูล)
 * -----------------------------------------------------------
 */

const Converter = {
  // state.rates: object เช่น { USD: {mid_rate, ...}, EUR: {...} }
  rates: {},

  init() {
    this.amountInput = document.getElementById('amountInput');
    this.fromSelect = document.getElementById('fromCurrency');
    this.toSelect = document.getElementById('toCurrency');
    this.resultOutput = document.getElementById('resultOutput');
    this.rateInfo = document.getElementById('rateInfo');
    this.swapBtn = document.getElementById('swapBtn');

    this.amountInput.addEventListener('input', () => this.calculate());
    this.fromSelect.addEventListener('change', () => this.calculate());
    this.toSelect.addEventListener('change', () => this.calculate());
    this.swapBtn.addEventListener('click', () => this.swap());
  },

  /**
   * เติม option ลง dropdown ทั้งสองฝั่ง (from / to) โดยมี THB เป็นตัวเลือกเสมอ
   */
  populateSelects(currencyCodes) {
    const options = ['THB', ...currencyCodes];
    [this.fromSelect, this.toSelect].forEach((select) => {
      select.innerHTML = options
        .map((code) => `<option value="${code}">${code}</option>`)
        .join('');
    });
    this.fromSelect.value = 'USD' in this.rates ? 'USD' : options[1] || 'THB';
    this.toSelect.value = 'THB';
    this.calculate();
  },

  /**
   * คำนวณอัตราแลกเปลี่ยนระหว่าง 2 สกุลเงิน โดยอิงเทียบผ่าน THB เป็นตัวกลาง
   * เช่น หาอัตรา USD -> EUR = (USD->THB) / (EUR->THB)
   * คืนค่าเป็นตัวเลข "1 หน่วย from = ? หน่วย to"
   */
  getRate(from, to) {
    if (from === to) return 1;
    const fromRateToThb = from === 'THB' ? 1 : parseFloat(this.rates[from]?.mid_rate);
    const toRateToThb = to === 'THB' ? 1 : parseFloat(this.rates[to]?.mid_rate);
    if (!fromRateToThb || !toRateToThb) return null;
    return fromRateToThb / toRateToThb;
  },

  calculate() {
    const amount = parseFloat(this.amountInput.value) || 0;
    const from = this.fromSelect.value;
    const to = this.toSelect.value;
    const rate = this.getRate(from, to);

    if (rate === null) {
      this.resultOutput.value = '';
      this.rateInfo.textContent = 'ไม่มีข้อมูลอัตราแลกเปลี่ยนสำหรับสกุลเงินนี้';
      return;
    }

    const result = amount * rate;
    this.resultOutput.value = result.toLocaleString('th-TH', { maximumFractionDigits: 4 });
    this.rateInfo.textContent = `1 ${from} = ${rate.toLocaleString('th-TH', { maximumFractionDigits: 4 })} ${to}`;
  },

  swap() {
    const from = this.fromSelect.value;
    const to = this.toSelect.value;
    this.fromSelect.value = to;
    this.toSelect.value = from;
    this.calculate();
  }
};
