# Currency Exchange Webapp (อัตราแลกเปลี่ยนเงินตราต่างประเทศ)

เว็บแอปสำหรับดึงข้อมูลอัตราแลกเปลี่ยนเงินตราจาก **BOT API (Bank of Thailand)**
มาแสดงผล พร้อมระบบแปลงสกุลเงิน (Currency Converter) และกราฟย้อนหลัง

## โครงสร้างโฟลเดอร์

```
currency-exchange-webapp/
├── public/                  <- Frontend (HTML/CSS/JS ธรรมดา ไม่มี framework)
│   ├── index.html           หน้าหลักของเว็บ
│   ├── css/
│   │   └── style.css        สไตล์ทั้งหมด
│   └── js/
│       ├── api.js           ฟังก์ชันเรียก Backend API
│       ├── converter.js     ตรรกะระบบแปลงสกุลเงิน
│       ├── chart.js         วาดกราฟย้อนหลัง (Chart.js)
│       └── app.js           ไฟล์หลัก เชื่อมทุกส่วนเข้าด้วยกัน
│
├── server/                  <- Backend (Node.js + Express) ทำหน้าที่ proxy ไปยัง BOT API
│   ├── server.js            เซิร์ฟเวอร์หลัก + endpoint /api/exchange-rate
│   ├── package.json
│   └── .env.example         ตัวอย่างไฟล์ config (คัดลอกเป็น .env)
│
└── .gitignore
```

## ทำไมต้องมี Backend ทั้งที่ Frontend เป็น HTML/JS ธรรมดา?

BOT API กำหนดให้ต้องส่ง Header `Authorization: <API Key>` มาด้วยทุก request
ถ้าเรียก API ตรงจาก JavaScript ในเบราว์เซอร์ (client-side fetch) API Key จะถูกฝัง
อยู่ในซอร์สโค้ดที่ผู้ใช้ทุกคนมองเห็นได้ผ่าน DevTools ทันที ซึ่งไม่ปลอดภัย

จึงต้องมี **Backend เล็กๆ (Node.js/Express)** ทำหน้าที่เป็นตัวกลาง (proxy):
1. เก็บ API Key ไว้ในไฟล์ `.env` (ไม่ commit ขึ้น git)
2. Frontend เรียกมาที่ Backend ของเราเอง (ไม่ต้องรู้ API Key)
3. Backend แนบ API Key แล้วยิงไปที่ BOT API แทน แล้วส่งผลลัพธ์กลับ

## ขั้นตอนที่ 1: ขอ API Key จากธนาคารแห่งประเทศไทย

1. เข้าไปที่ https://portal.api.bot.or.th
2. สมัครสมาชิก (Sign Up) แล้วยืนยันอีเมล
3. เข้าเมนู Catalogues -> ค้นหา "Exchange Rates" -> กด Subscribe
4. ไปที่หน้า Application/API Key ของคุณ แล้วคัดลอก API Key ที่ได้

> หมายเหตุ: API Key จะถูกส่งใน Header ชื่อ `Authorization` (ไม่ต้องมีคำว่า Bearer นำหน้า)

## ขั้นตอนที่ 2: ติดตั้งและตั้งค่า Backend

ต้องมี [Node.js](https://nodejs.org) เวอร์ชัน 18 ขึ้นไป ติดตั้งไว้ในเครื่องก่อน

```bash
cd server
npm install
```

ไลบรารีที่ถูกติดตั้ง (ระบุไว้ใน package.json):
- **express** – สร้างเว็บเซิร์ฟเวอร์ / เสิร์ฟไฟล์ frontend / ทำ REST endpoint
- **cors** – อนุญาตการเรียกข้าม origin (กรณีรัน frontend แยกพอร์ต)
- **dotenv** – โหลดค่าตั้งค่าจากไฟล์ .env
- **node-fetch** – เรียก HTTP request ไปยัง BOT API จากฝั่ง Node.js

จากนั้นคัดลอกไฟล์ตัวอย่าง env แล้วใส่ API Key ของคุณ:

```bash
cp .env.example .env
```

แก้ไขไฟล์ `.env` :
```
BOT_API_KEY=ใส่_API_KEY_ที่ได้จาก_portal.api.bot.or.th
PORT=3000
```

## ขั้นตอนที่ 3: รันโปรเจกต์

```bash
cd server
npm start
```

จะเห็นข้อความ:
```
✅ Server กำลังทำงานที่ http://localhost:3000
```

เปิดเบราว์เซอร์ไปที่ **http://localhost:3000** ก็จะเห็นหน้าเว็บทันที
(server.js ตั้งค่าให้เสิร์ฟไฟล์ในโฟลเดอร์ public/ เป็นหน้าเว็บอยู่แล้ว
ไม่จำเป็นต้องเปิดเซิร์ฟเวอร์แยกสำหรับ frontend)

โหมดพัฒนา (auto-restart เมื่อแก้ไฟล์):
```bash
npm run dev
```

## ฟีเจอร์ในหน้าเว็บ

1. **อัตราแลกเปลี่ยนล่าสุด** – แสดงอัตราแลกเปลี่ยนของ USD, EUR, JPY, CNY, GBP, SGD
   เทียบกับเงินบาท พร้อมปุ่ม "รีเฟรช" กดดึงข้อมูลใหม่ได้ทันที
   (และรีเฟรชอัตโนมัติทุก 5 นาที)
2. **ระบบแปลงสกุลเงิน** – กรอกจำนวนเงิน เลือกสกุลเงินต้นทาง/ปลายทาง คำนวณให้ทันที
   แบบ real-time (ใช้ THB เป็นสกุลเงินกลางในการคำนวณข้ามสกุล)
3. **กราฟย้อนหลัง** – เลือกสกุลเงินและช่วงเวลา (7/30/90/180 วัน) เพื่อดูกราฟเส้น
   แสดงแนวโน้มอัตราแลกเปลี่ยนย้อนหลัง (ใช้ Chart.js ผ่าน CDN)

## Endpoint ของ Backend (Proxy)

| Method | Path | Query Params | คำอธิบาย |
|--------|------|---------------|----------|
| GET | /api/exchange-rate | currency=USD,EUR,... | อัตราแลกเปลี่ยนล่าสุดของแต่ละสกุลเงิน |
| GET | /api/exchange-rate/history | currency=USD&days=30 | ประวัติอัตราแลกเปลี่ยนย้อนหลัง (ไว้วาดกราฟ) |

## หมายเหตุเรื่อง Rate Limit / ข้อมูล

- BOT API: **Quota unlimited แต่มี Rate Limit 200 calls/ชั่วโมง** ต่อ API Key
- server.js จึงมี **In-memory Cache (TTL 10 นาที)** + **Call Budget Guard** ในตัว:
  - ทุก request จาก frontend ที่มาซ้ำภายใน 10 นาที จะได้ข้อมูลจาก cache ไม่ยิงออกไปที่
    BOT API จริงอีก (ไม่ว่าจะมีผู้ใช้เปิดเว็บพร้อมกันกี่คน หรือมีกี่แท็บ auto-refresh ก็ตาม)
  - ระบบนับจำนวนครั้งที่ "ยิงจริง" แบบ sliding window 1 ชั่วโมง ถ้าใกล้ชน 200 ครั้ง (เหลือ
    น้อยกว่า 5 ครั้ง) จะไม่ยิงเพิ่มโดยอัตโนมัติ และตอบ `429` กลับไปพร้อมข้อความภาษาไทยแทน
  - เนื่องจากข้อมูลอัตราแลกเปลี่ยนอัปเดตแค่วันละครั้ง (18:00 น.) การ cache 10 นาทีจึงไม่ทำให้
    ข้อมูลเก่าอย่างมีนัยสำคัญ แต่ลดจำนวน call ลงได้มหาศาล (ปรับ `CACHE_TTL_MS` ใน server.js
    ได้ตามต้องการ)
- ข้อมูลของวันเสาร์-อาทิตย์/วันหยุดจะไม่มี จึงต้อง query ย้อนหลัง 7 วันแล้วเลือกวันที่ล่าสุด
  ที่มีข้อมูลจริง (ทำอัตโนมัติแล้วใน server.js)
- Endpoint `/DAILY_AVG_EXG_RATE/` **ไม่รองรับ `currency` แบบ comma-separated** (ยิงหลาย
  สกุลเงินพร้อมกันจะได้ `400 Invalid Currency`) — server.js จึงไม่ส่ง `currency` เลยตอนดึง
  "อัตราล่าสุด" (ให้ BOT ตอบมาทุกสกุลเงินในครั้งเดียว แล้วกรองฝั่ง server เอง 1 call ต่อรอบ cache)
- **สำคัญ**: บางสกุลเงิน (เช่น JPY) BOT รายงานอัตราเป็น "ต่อ 100 หน่วย" ไม่ใช่ต่อ 1 หน่วย
  (`currency_name_eng` จะมีคำว่า `(100 YEN)`) — server.js มีฟังก์ชัน `normalizeUnit()`
  แปลงให้เป็นอัตราต่อ 1 หน่วยเสมอ ก่อนส่งให้ frontend เพื่อไม่ให้ตัวแปลงสกุลเงินคำนวณผิด 100 เท่า
