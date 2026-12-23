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

## 2. โครงสร้างฐานข้อมูล (18 ตาราง + `password_reset_token`, `backend/prisma/schema.prisma`)

| กลุ่ม | ตาราง | หน้าที่ |
|---|---|---|
| ผู้ใช้ | `role`, `user` | บทบาท STUDENT / ADMIN และบัญชีผู้ใช้ (`is_active` = ระงับ/ใช้งาน, `deleted_at` = ลบแบบเก็บประวัติ) |
| เนื้อหา | `lesson`, `sub_lesson`, `knowledge_tag`, `lesson_tag`, `sub_lesson_tag` | บทเรียน (ลำดับ `order_index`), หัวข้อย่อย, หัวข้อความรู้ (1 หัวข้อผูกได้กับ 1 บท) |
| ข้อสอบ | `difficulty_level`, `quiz_type`, `quiz`, `question` | ระดับ EASY/MEDIUM/HARD, ประเภท PRETEST/EXERCISE/POSTTEST (Quiz ท้ายบท)/BANK/FINAL (Post-test ใหญ่), ข้อสอบ 3 รูปแบบ (`question_type`): ปรนัย `MULTIPLE_CHOICE` (`question_data.choices`, เฉลย `{answer: "A"}`), จับคู่ `MATCHING` (`question_data.pairs`, เฉลย `{pairs: [[ซ้าย, ขวา]]}`), เติมคำ `FILL_IN_BLANK` (เฉลย `{answers: [...], case_sensitive}`) และ `explanation` |
| การทำแบบทดสอบ | `result`, `result_question`, `submission`, `submission_result` | รอบสอบ (IN_PROGRESS → COMPLETED), ข้อสอบในรอบ, คำตอบ และผลตรวจ |
| การเรียนรู้แบบปรับตัว | `learning_progress`, `learning_path`, `user_mastery` | สถานะรายบท (ปลดล็อก/ผ่าน/เหตุผล), เส้นทางจาก Pre-test, ระดับความรู้รายหัวข้อ |

กฎหลัก:
- Pre-test ทำได้ครั้งเดียว สุ่ม 10 ข้อต่อบท (4 บท = 40 ข้อ) บทที่ได้ ≥ 80% ถือว่าผ่าน/ข้าม ผู้เรียนเริ่มที่บทแรกที่ได้ต่ำกว่า 80% และเรียนเฉพาะบทที่ไม่ผ่านตามลำดับ
- แบบฝึกหัดระหว่างเรียน (EXERCISE) รอบละ 10 ข้อ เป็นส่วนเดียวที่ขอคำใบ้ AI ได้ สูงสุด 3 ครั้งต่อรอบ
- แบบทดสอบท้ายบท (Quiz, ประเภท POSTTEST) รอบละ 20 ข้อ กระจายครบทุกหัวข้อของบท เปิดได้ทันทีที่บทปลดล็อก ผ่านเมื่อคะแนน ≥ 80% และทุกหัวข้อในบท ≥ 50% แล้วปลดล็อกบทถัดไปที่ยังไม่ผ่าน
- Post-test ใหญ่ (FINAL) 40 ข้อ เปิดเมื่อผ่านทุกบท โครงสร้างเหมือน Pre-test เลือกข้อที่ไม่ซ้ำกับ Pre-test ก่อน ไม่เปลี่ยนเส้นทางการเรียน และคืนผลเทียบกับ Pre-test
- ความรู้รายหัวข้อ = คะแนนที่ได้ / จำนวนข้อที่ตอบ × 100 เกณฑ์ผ่านหัวข้อ ≥ 50% (`user_mastery.correct_count/wrong_count` เป็นทศนิยมเพื่อรองรับคะแนนบางส่วน)
- การตรวจข้อสอบ: ปรนัยถูก = 1 คะแนน, จับคู่ได้คะแนนตามสัดส่วนคู่ที่ถูก (ถูก 3 จาก 4 คู่ = 0.75) ทั้งในคะแนนสอบและความรู้รายหัวข้อ, เติมคำเทียบกับคำตอบที่ยอมรับทุกคำ โดยตัดช่องว่างหน้า–หลัง รวมช่องว่างซ้ำ และไม่สนตัวพิมพ์เล็ก–ใหญ่ (ยกเว้นข้อที่ตั้งให้ตรวจ) การสุ่มข้อสอบทุกประเภทใช้ข้อสอบทั้ง 3 รูปแบบ

## 3. API หลัก (`http://localhost:3000/api`)

| กลุ่ม | Endpoint |
|---|---|
| Auth | `POST /auth/register`, `POST /auth/login`, `POST /auth/logout`, `GET /auth/me`, `POST /auth/forgot-password`, `GET /auth/reset-password/verify`, `POST /auth/reset-password` |
| ผู้เรียน (STUDENT) | `GET /learner/dashboard`, `GET /learner/learning-path`, `GET /learner/lessons`, `GET /learner/lessons/:id`, `POST /learner/lessons/:id/complete-reading`, `GET /learner/knowledge` |
| แบบทดสอบ (STUDENT) | `POST /quiz/pretest/start`, `POST /quiz/exercise/start`, `POST /quiz/posttest/start`, `POST /quiz/final-test/start`, `POST /quiz/sessions/:id/answer`, `DELETE /quiz/sessions/:id/answer/:questionId` (ล้างคำตอบ), `POST /quiz/sessions/:id/complete`, `GET /quiz/question-bank`, `POST /quiz/question-bank/:id/submit`, `POST /quiz/ai-hint` |
| ผู้ดูแล (ADMIN) | `GET /admin/overview`, `GET/POST /admin/lessons`, `PUT/DELETE /admin/lessons/:id`, `GET/POST /admin/tags`, `PUT/DELETE /admin/tags/:id`, `GET/POST /admin/questions` (`?type=`), `PUT/DELETE /admin/questions/:id`, `GET/POST /admin/students` (`?search=&status=current\|active\|suspended\|deleted\|all`), `GET/PUT/DELETE /admin/students/:id` (DELETE ต้องส่ง `{confirmUsername}`), `POST /admin/students/:id/restore` |

ทุก endpoint ยกเว้น register/login/forgot-password/reset-password ต้องส่ง `Authorization: Bearer <token>`

**ลืมรหัสผ่าน:** หน้าเข้าสู่ระบบมีลิงก์ "ลืมรหัสผ่าน?" ผู้เรียนกรอกอีเมล ระบบส่งลิงก์ `/reset-password?token=…` ทางอีเมล (ตั้งค่า SMTP ใน `backend/.env` ดู `.env.example`) ลิงก์ใช้ได้ครั้งเดียวและหมดอายุใน 30 นาที ฐานข้อมูลเก็บเฉพาะค่า hash ของ token ถ้ายังไม่ตั้ง SMTP ลิงก์จะแสดงใน console ของ backend แทน บัญชีที่สมัครโดยไม่ใส่อีเมล (`@codebloom.local`) ใช้ฟังก์ชันนี้ไม่ได้

**จัดการผู้เรียน (Admin):** แท็บ "นักเรียน" ในแดชบอร์ดผู้ดูแล เพิ่ม/แก้ไขชื่อ นามสกุล อีเมล สถานะ และตั้งรหัสผ่านใหม่ บัญชีที่ระงับเข้าสู่ระบบไม่ได้ การลบต้องพิมพ์ชื่อผู้ใช้ยืนยัน และเป็นการลบแบบเก็บประวัติ (ผลสอบยังอยู่ กู้คืนได้) ดูผลรายคนได้ (Pre-test รายบท, Quiz ท้ายบท, Post-test, ความรู้รายหัวข้อ)

## 4. สคริปต์เสริม (backend)
- `npm run db:seed` — สร้างข้อมูลเริ่มต้นทั้งหมด (บัญชีทดสอบ + เนื้อหา) จาก `prisma/seed-data/`
- `npm run db:seed:content` — สร้างเฉพาะเนื้อหา (บทเรียน แท็ก แบบทดสอบ คำถาม)
