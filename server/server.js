/**
 * server.js
 * -----------------------------------------------------------------------
 * Proxy Server ตัวกลางระหว่าง Frontend (HTML/CSS/JS) กับ BOT API
 *
 * ทำไมต้องมี Proxy?
 * - BOT API ต้องส่ง Header "Authorization: <API_KEY>" ไปด้วยทุกครั้ง
 * - ถ้าเราเรียก BOT API ตรงจาก JavaScript ในเบราว์เซอร์ (fetch ฝั่ง Client)
 *   API Key จะถูกฝังอยู่ในโค้ด และใครก็เปิด DevTools ดูได้ทันที -> ไม่ปลอดภัย
 * - จึงต้องมี Backend เล็กๆ (Node.js/Express) ทำหน้าที่:
 *     1. เก็บ API Key ไว้ในไฟล์ .env (ไม่ commit ขึ้น git)
 *     2. รับ request จาก Frontend (ไม่ต้องมี key)
 *     3. แนบ Authorization header แล้วยิงไปที่ BOT API แทน
 *     4. ส่งผลลัพธ์ (JSON) กลับไปให้ Frontend
 * -----------------------------------------------------------------------
 */

require('dotenv').config();
const express = require('express');
const cors = require('cors');
const fetch = require('node-fetch');

const app = express();
const PORT = process.env.PORT || 3000;
const BOT_API_KEY = process.env.BOT_API_KEY;
const BOT_API_BASE = 'https://gateway.api.bot.or.th/Stat-ExchangeRate/v2';

// ===========================================================================
// BOT API มี Rate Limit: 200 calls / ชั่วโมง (Quota เป็น unlimited แต่ rate limit จำกัด)
// ข้อมูลอัตราแลกเปลี่ยนอัปเดตแค่วันละครั้ง (18:00 น.) จึงไม่มีประโยชน์ที่จะยิง API
// ซ้ำทุกครั้งที่มีคนเปิดหน้าเว็บ/กดรีเฟรช/auto-refresh ของหลายๆ browser tab พร้อมกัน
//
// วิธีป้องกันไม่ให้ชน rate limit:
//  1. Cache ผลลัพธ์ไว้ในหน่วยความจำ (in-memory) ตาม CACHE_TTL_MS -> ทุก request จาก
//     frontend ที่มาในช่วงเวลานี้จะได้ข้อมูลจาก cache ไม่ยิงออกไปที่ BOT API จริง
//  2. Call Budget Guard: นับจำนวนครั้งที่ "ยิงออกไปจริง" ใน sliding window 1 ชั่วโมง
//     ถ้าใกล้ชน limit (BOT_RATE_LIMIT) จะไม่ยิงเพิ่ม แต่เสิร์ฟข้อมูลเก่าจาก cache แทน
//     (ถ้ายังไม่มี cache เลยจะตอบ 429 กลับไปให้ frontend แสดงข้อความรออีกครั้ง)
// ===========================================================================
const CACHE_TTL_MS = 10 * 60 * 1000; // cache ผลลัพธ์ไว้ 10 นาที
const BOT_RATE_LIMIT = 200; // ครั้ง / ชั่วโมง (ตามที่ BOT กำหนด)
const BOT_RATE_WINDOW_MS = 60 * 60 * 1000; // 1 ชั่วโมง

const cache = new Map(); // key -> { data, expiresAt }
const callTimestamps = []; // เวลา (ms) ของการยิง BOT API จริงแต่ละครั้ง ใน 1 ชั่วโมงล่าสุด

function getCached(key) {
  const entry = cache.get(key);
  if (entry && entry.expiresAt > Date.now()) return entry.data;
  return null;
}

function setCached(key, data) {
  cache.set(key, { data, expiresAt: Date.now() + CACHE_TTL_MS });
}

/** นับจำนวนครั้งที่ยิง BOT API จริงในหน้าต่าง 1 ชั่วโมงที่ผ่านมา (sliding window) */
function callsInLastHour() {
  const cutoff = Date.now() - BOT_RATE_WINDOW_MS;
  while (callTimestamps.length && callTimestamps[0] < cutoff) callTimestamps.shift();
  return callTimestamps.length;
}

/** ตรวจว่ายังยิง BOT API เพิ่มได้ไหม (เผื่อ buffer ไว้ 5 ครั้งไม่ให้ชนขอบเป๊ะ) */
function canCallBotApi() {
  return callsInLastHour() < BOT_RATE_LIMIT - 5;
}

function recordBotApiCall() {
  callTimestamps.push(Date.now());
}

// เปิดให้เรียกข้าม origin ได้ (เผื่อรัน frontend คนละพอร์ต)
app.use(cors());
// เสิร์ฟไฟล์ static ของ frontend (HTML/CSS/JS) จากโฟลเดอร์ ../public
app.use(express.static(require('path').join(__dirname, '..', 'public')));

/**
 * ช่วยจัดรูปวันที่เป็น YYYY-MM-DD ตามที่ BOT API ต้องการ
 */
function formatDate(date) {
  return date.toISOString().split('T')[0];
}

/**
 * บางสกุลเงิน (เช่น JPY, IDR, VND) BOT จะรายงานอัตราเป็น "ต่อ 100 หน่วย" ไม่ใช่ต่อ 1 หน่วย
 * เช่น currency_name_eng = "JAPAN : YEN (100 YEN) (JPY)" -> ตัวเลขที่ได้คือบาทต่อ 100 เยน
 * ฟังก์ชันนี้ตรวจจับ "(100 ...)" ในชื่อสกุลเงิน แล้วหารตัวเลขด้วย 100 ให้เป็น "ต่อ 1 หน่วย" เสมอ
 * เพื่อไม่ให้ตัวแปลงสกุลเงินฝั่ง frontend คำนวณผิดพลาด 100 เท่าโดยไม่รู้ตัว
 */
function normalizeUnit(item) {
  const per100 = /\(100\s/i.test(item.currency_name_eng || '') || /\(100\s/.test(item.currency_name_th || '');
  if (!per100) return item;
  const divide = (v) => (v ? (parseFloat(v) / 100).toFixed(4) : v);
  return {
    ...item,
    buying_sight: divide(item.buying_sight),
    buying_transfer: divide(item.buying_transfer),
    selling: divide(item.selling),
    mid_rate: divide(item.mid_rate)
  };
}

/**
 * GET /api/exchange-rate?currency=USD,EUR,JPY,CNY
 * ------------------------------------------------
 * ดึง "อัตราแลกเปลี่ยนรายวันล่าสุด" ของสกุลเงินที่ระบุ
 * โดยจะค้นหาข้อมูลถอยหลังไป 7 วัน (เผื่อวันหยุด/วันเสาร์-อาทิตย์ที่ไม่มีข้อมูล)
 * แล้วเลือกเอาแค่ข้อมูลของ "วันล่าสุดที่มีข้อมูล" ของแต่ละสกุลเงิน
 */
app.get('/api/exchange-rate', async (req, res) => {
  try {
    if (!BOT_API_KEY || BOT_API_KEY === 'YOUR_BOT_API_KEY_HERE') {
      return res.status(500).json({
        error: 'ยังไม่ได้ตั้งค่า BOT_API_KEY กรุณาสร้างไฟล์ .env จาก .env.example แล้วใส่ API Key ของคุณ'
      });
    }

    const wanted = (req.query.currency || 'USD,EUR,JPY,CNY')
      .toUpperCase()
      .split(',')
      .map((c) => c.trim())
      .filter(Boolean);

    // key ไม่รวม wanted เพราะเราดึงข้อมูล "ทุกสกุลเงิน" มาแคชไว้ก้อนเดียวเสมอ
    // (ไม่ว่า frontend จะขอสกุลเงินไหน ก็ตัดมาจาก cache ก้อนเดียวกันได้) -> ประหยัด call สุดๆ
    const cacheKey = 'latest_all_currencies';
    let allRates = getCached(cacheKey);

    if (!allRates) {
      if (!canCallBotApi()) {
        return res.status(429).json({
          error: 'ใกล้ชน Rate Limit ของ BOT API (200 ครั้ง/ชั่วโมง) และยังไม่มีข้อมูลแคชไว้ กรุณาลองใหม่อีกครั้งในไม่ช้า'
        });
      }

      const today = new Date();
      const startDate = new Date(today);
      startDate.setDate(startDate.getDate() - 7); // ย้อนหลัง 7 วัน

      const params = new URLSearchParams({
        start_period: formatDate(startDate),
        end_period: formatDate(today)
      });

      const url = `${BOT_API_BASE}/DAILY_AVG_EXG_RATE/?${params.toString()}`;

      recordBotApiCall();
      const response = await fetch(url, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          Authorization: BOT_API_KEY
        }
      });

      if (!response.ok) {
        const errorText = await response.text();
        return res.status(response.status).json({
          error: `BOT API ตอบกลับผิดพลาด (HTTP ${response.status})`,
          detail: errorText
        });
      }

      const json = await response.json();
      allRates = {
        timestamp: json?.result?.timestamp || new Date().toISOString(),
        details: json?.result?.data?.data_detail || []
      };
      setCached(cacheKey, allRates);
    }

    // เลือกเอาข้อมูล "period" ล่าสุด (มากที่สุด) ของแต่ละ currency_id ที่ต้องการ
    const latestByCurrency = {};
    for (const item of allRates.details) {
      const cur = item.currency_id;
      if (!wanted.includes(cur)) continue; // กรองเฉพาะสกุลเงินที่ผู้ใช้ขอมา
      if (!latestByCurrency[cur] || item.period > latestByCurrency[cur].period) {
        latestByCurrency[cur] = normalizeUnit(item);
      }
    }

    res.json({
      timestamp: allRates.timestamp,
      rates: Object.values(latestByCurrency)
    });
  } catch (err) {
    console.error('เกิดข้อผิดพลาดขณะเรียก BOT API:', err);
    res.status(500).json({ error: 'เกิดข้อผิดพลาดภายในเซิร์ฟเวอร์', detail: err.message });
  }
});

/**
 * GET /api/exchange-rate/history?currency=USD&days=30
 * ------------------------------------------------
 * ดึงข้อมูล "ประวัติอัตราแลกเปลี่ยน" ย้อนหลังของสกุลเงินเดียว สำหรับนำไปวาดกราฟ
 */
app.get('/api/exchange-rate/history', async (req, res) => {
  try {
    if (!BOT_API_KEY || BOT_API_KEY === 'YOUR_BOT_API_KEY_HERE') {
      return res.status(500).json({ error: 'ยังไม่ได้ตั้งค่า BOT_API_KEY' });
    }

    const currency = (req.query.currency || 'USD').toUpperCase();
    const days = Math.min(parseInt(req.query.days, 10) || 30, 180); // จำกัดไม่เกิน 180 วัน

    // แคชแยกตาม currency + days เพราะช่วงเวลาที่ขอไม่เหมือนกัน
    const cacheKey = `history_${currency}_${days}`;
    let history = getCached(cacheKey);

    if (!history) {
      if (!canCallBotApi()) {
        return res.status(429).json({
          error: 'ใกล้ชน Rate Limit ของ BOT API (200 ครั้ง/ชั่วโมง) และยังไม่มีข้อมูลแคชไว้ กรุณาลองใหม่อีกครั้งในไม่ช้า'
        });
      }

      const today = new Date();
      const startDate = new Date(today);
      startDate.setDate(startDate.getDate() - days);

      const params = new URLSearchParams({
        start_period: formatDate(startDate),
        end_period: formatDate(today),
        currency
      });

      const url = `${BOT_API_BASE}/DAILY_AVG_EXG_RATE/?${params.toString()}`;

      recordBotApiCall();
      const response = await fetch(url, {
        headers: { Accept: 'application/json', Authorization: BOT_API_KEY }
      });

      if (!response.ok) {
        const errorText = await response.text();
        return res.status(response.status).json({ error: 'BOT API ผิดพลาด', detail: errorText });
      }

      const json = await response.json();
      history = (json?.result?.data?.data_detail || [])
        .map(normalizeUnit) // แปลงให้เป็น "อัตราต่อ 1 หน่วย" เสมอ (กัน JPY ต่อ 100 เยนหลุดไปกราฟ)
        .sort((a, b) => new Date(a.period) - new Date(b.period)); // เรียงจากเก่า -> ใหม่
      setCached(cacheKey, history);
    }

    res.json({ currency, history });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'เกิดข้อผิดพลาดภายในเซิร์ฟเวอร์', detail: err.message });
  }
});

app.listen(PORT, () => {
  console.log(`✅ Server กำลังทำงานที่ http://localhost:${PORT}`);
});
