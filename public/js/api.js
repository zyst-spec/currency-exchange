/**
 * api.js
 * -----------------------------------------------------------
 * รวมฟังก์ชันเรียก API ทั้งหมด (คุยกับ Proxy Server ของเราเอง
 * ไม่ได้เรียก BOT API ตรงๆ เพื่อความปลอดภัยของ API Key)
 * -----------------------------------------------------------
 */

const CurrencyAPI = {
  /**
   * ดึงอัตราแลกเปลี่ยนล่าสุดของสกุลเงินที่ระบุ (คั่นด้วย comma)
   * @param {string} currencies เช่น "USD,EUR,JPY,CNY"
   */
  async getLatestRates(currencies) {
    const res = await fetch(`/api/exchange-rate?currency=${encodeURIComponent(currencies)}`);
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json(); // { timestamp, rates: [...] }
  },

  /**
   * ดึงประวัติอัตราแลกเปลี่ยนย้อนหลังของสกุลเงินเดียว
   * @param {string} currency เช่น "USD"
   * @param {number} days จำนวนวันย้อนหลัง
   */
  async getHistory(currency, days) {
    const res = await fetch(`/api/exchange-rate/history?currency=${currency}&days=${days}`);
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    return res.json(); // { currency, history: [...] }
  }
};
