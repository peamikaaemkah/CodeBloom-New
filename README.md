# CodeBloom — Adaptive Learning System for Object-Oriented Programming (OOP)

ระบบ Web Application สนับสนุนการเรียนรู้แบบปรับตัว (Adaptive Learning System) สำหรับรายวิชาการเขียนโปรแกรมเชิงวัตถุ (OOP) พัฒนาต่อยอดจากโครงสร้างเดิม `Projectjob_CodeBloom`

## Tech Stack
- **Frontend:** Angular 21, TypeScript, Bootstrap 5 + Tailwind CSS (หน้า Home เดิม)
- **Backend:** Node.js, Express, Prisma ORM (PostgreSQL), JWT
- **AI:** Gemini API ใน `backend/src/services/ai.service.js` (ถ้าไม่ตั้ง `GEMINI_API_KEY` จะใช้คำใบ้แบบ rule-based แทน)

## 1. การติดตั้งและรันระบบ

1. **ฐานข้อมูล PostgreSQL**
   - ใช้ PostgreSQL ในเครื่อง สร้างฐานข้อมูล เช่น `codebloom_db_v2`
   - หรือ Docker: `docker-compose up -d` ในโฟลเดอร์ `CodeBloom` (สร้างฐานข้อมูลชื่อ `codebloom_db` — ใส่ชื่อนี้ใน `DATABASE_URL`)

2. **Backend**
   ```bash
   cd CodeBloom/backend
   cp .env.example .env      # แก้ DATABASE_URL และ JWT_SECRET (จำเป็น: server ไม่ยอมเริ่มถ้าไม่มี JWT_SECRET)
   npm install
   npm run db:migrate        # prisma migrate deploy: สร้าง/อัปเดตตารางตาม migration
   npm run db:seed           # ข้อมูลตั้งต้น (รันซ้ำได้ ไม่สร้างข้อมูลซ้ำและไม่ลบข้อมูลเดิม)
   npm run dev               # http://localhost:3000
   ```
   - หมายเหตุ (13 ธ.ค. 2026): migration แรก `20261212150439_sync_chapter3_schema` หายไปจาก `prisma/migrations` ฐานข้อมูลที่มีอยู่แล้วใช้งานได้ปกติ แต่ฐานข้อมูลว่างใหม่ยังสร้างด้วย `db:migrate` ไม่ได้จนกว่าจะแก้ไขส่วนนี้
   - ห้ามใช้ `prisma db push` / `prisma migrate reset` / `prisma migrate dev` กับฐานข้อมูลที่มีข้อมูลจริง (อาจลบข้อมูล)
   - `npm test` รัน unit test ของกฎ adaptive และตัวแปลงเฉลย
   - `npm run db:seed:content` เติมเฉพาะเนื้อหา (บทเรียน หัวข้อ แบบทดสอบ และข้อสอบ 40 ข้อ จาก `prisma/seed-data/content.json`)

3. **Frontend**
   ```bash
   cd CodeBloom/frontend
   npm install
   npm start                 # http://localhost:4200
   ```
   URL ของ API อยู่ที่ `frontend/src/app/core/api-config.ts`

4. **บัญชีทดสอบ (สร้างโดย `npm run db:seed` เมื่อยังไม่มีบัญชีนั้น)**
   | บทบาท | ชื่อผู้ใช้ / อีเมล | รหัสผ่าน (ค่าเริ่มต้นสำหรับ dev) |
   |---|---|---|
   | ADMIN | `admin` / `admin@codebloom.local` | `admin1234` หรือค่า `SEED_ADMIN_PASSWORD` |
   | STUDENT | `student01` / `student01@codebloom.local` | `123456` หรือค่า `SEED_STUDENT_PASSWORD` |

   เข้าสู่ระบบได้ทั้งชื่อผู้ใช้หรืออีเมล ผู้สมัครใหม่ได้บทบาท `STUDENT` (รหัสผ่านอย่างน้อย 8 ตัวอักษร) ควรเปลี่ยนรหัสผ่านเหล่านี้ก่อนใช้งานจริง

## 2. โครงสร้างฐานข้อมูล (18 ตาราง, `backend/prisma/schema.prisma`)

| กลุ่ม | ตาราง | หน้าที่ |
|---|---|---|
| ผู้ใช้ | `role`, `user` | บทบาท STUDENT / ADMIN และบัญชีผู้ใช้ |
| เนื้อหา | `lesson`, `sub_lesson`, `knowledge_tag`, `lesson_tag`, `sub_lesson_tag` | บทเรียน (ลำดับ `order_index`), หัวข้อย่อย, หัวข้อความรู้ (1 หัวข้อผูกได้กับ 1 บท) |
| ข้อสอบ | `difficulty_level`, `quiz_type`, `quiz`, `question` | ระดับ EASY/MEDIUM/HARD, ประเภท PRETEST/EXERCISE/POSTTEST (Quiz ท้ายบท)/BANK/FINAL (Post-test ใหญ่), ข้อสอบปรนัย (`question_data.choices`, เฉลย `{answer: "A"}`, `explanation`) |
| การทำแบบทดสอบ | `result`, `result_question`, `submission`, `submission_result` | รอบสอบ (IN_PROGRESS → COMPLETED), ข้อสอบในรอบ, คำตอบ และผลตรวจ |
| การเรียนรู้แบบปรับตัว | `learning_progress`, `learning_path`, `user_mastery` | สถานะรายบท (ปลดล็อก/ผ่าน/เหตุผล), เส้นทางจาก Pre-test, ระดับความรู้รายหัวข้อ |

กฎหลัก:
- Pre-test ทำได้ครั้งเดียว สุ่ม 10 ข้อต่อบท (4 บท = 40 ข้อ) บทที่ได้ ≥ 80% ถือว่าผ่าน/ข้าม ผู้เรียนเริ่มที่บทแรกที่ได้ต่ำกว่า 80% และเรียนเฉพาะบทที่ไม่ผ่านตามลำดับ
- แบบฝึกหัดระหว่างเรียน (EXERCISE) เป็นส่วนเดียวที่ขอคำใบ้ AI ได้
- แบบทดสอบท้ายบท (Quiz, ประเภท POSTTEST) เปิดได้ทันทีที่บทปลดล็อก ผ่านเมื่อคะแนน ≥ 80% และทุกหัวข้อในบท ≥ 50% แล้วปลดล็อกบทถัดไปที่ยังไม่ผ่าน
- Post-test ใหญ่ (FINAL) เปิดเมื่อผ่านทุกบท โครงสร้างเหมือน Pre-test เลือกข้อที่ไม่ซ้ำกับ Pre-test ก่อน ไม่เปลี่ยนเส้นทางการเรียน และคืนผลเทียบกับ Pre-test
- ความรู้รายหัวข้อ = ตอบถูก / ตอบทั้งหมด × 100 เกณฑ์ผ่านหัวข้อ ≥ 50%

## 3. API หลัก (`http://localhost:3000/api`)

| กลุ่ม | Endpoint |
|---|---|
| Auth | `POST /auth/register`, `POST /auth/login`, `POST /auth/logout`, `GET /auth/me` |
| ผู้เรียน (STUDENT) | `GET /learner/dashboard`, `GET /learner/learning-path`, `GET /learner/lessons`, `GET /learner/lessons/:id`, `POST /learner/lessons/:id/complete-reading`, `GET /learner/knowledge` |
| แบบทดสอบ (STUDENT) | `POST /quiz/pretest/start`, `POST /quiz/exercise/start`, `POST /quiz/posttest/start`, `POST /quiz/final-test/start`, `POST /quiz/sessions/:id/answer`, `POST /quiz/sessions/:id/complete`, `GET /quiz/question-bank`, `POST /quiz/question-bank/:id/submit`, `POST /quiz/ai-hint` |
| ผู้ดูแล (ADMIN) | `GET /admin/overview`, `GET/POST /admin/lessons`, `PUT/DELETE /admin/lessons/:id`, `GET/POST /admin/tags`, `PUT/DELETE /admin/tags/:id`, `GET/POST /admin/questions`, `PUT/DELETE /admin/questions/:id` |

ทุก endpoint ยกเว้น register/login ต้องส่ง `Authorization: Bearer <token>`

## 4. สคริปต์เสริม (backend)
- `npm run db:seed` — สร้างข้อมูลเริ่มต้นทั้งหมด (บัญชีทดสอบ + เนื้อหา) จาก `prisma/seed-data/`
- `npm run db:seed:content` — สร้างเฉพาะเนื้อหา (บทเรียน แท็ก แบบทดสอบ คำถาม)
