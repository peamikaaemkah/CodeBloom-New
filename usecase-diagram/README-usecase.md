# Use Case Diagram ระบบ CodeBloom (OOPAdaptive)

อ้างอิงจากโค้ดจริง (17 ธ.ค. 2569): `frontend/src/app/app.routes.ts` และ `backend/src/routes/*.js`

## Actor
| Actor | ความหมาย | อ้างอิงในระบบ |
|---|---|---|
| ผู้เยี่ยมชม | ผู้ที่ยังไม่ได้เข้าสู่ระบบ | หน้า `/home` (สมัคร/เข้าสู่ระบบเป็น modal) |
| ผู้เรียน | role STUDENT | `/app/*` |
| ผู้ดูแลระบบ | role ADMIN | `/admin/*` |
| ระบบปัญญาประดิษฐ์ (Gemini API) | actor รอง (ระบบภายนอก) | `services/ai.service.js`, `POST /api/quiz/ai-hint` |

## Use case และที่มาในโค้ด
| Use case | Actor | หน้า / API |
|---|---|---|
| ดูหน้าแรกของระบบ | ผู้เยี่ยมชม | `/home` |
| สมัครสมาชิก | ผู้เยี่ยมชม | `POST /api/auth/register` |
| เข้าสู่ระบบ | ผู้เรียน, ผู้ดูแลระบบ | `POST /api/auth/login` |
| รีเซ็ตรหัสผ่าน (ลืมรหัสผ่าน) «extend» เข้าสู่ระบบ | | `/reset-password`, `POST /api/auth/forgot-password`, `/reset-password` |
| ออกจากระบบ | ผู้เรียน, ผู้ดูแลระบบ | `POST /api/auth/logout` |
| ดูแดชบอร์ดความคืบหน้า | ผู้เรียน | `/app/dashboard`, `GET /api/learner/dashboard` |
| ดูข้อมูลโปรไฟล์ | ผู้เรียน | `/app/profile` (ดูอย่างเดียว ไม่มีแก้ไข) |
| ดูระดับความรู้รายหัวข้อ | ผู้เรียน | `/app/knowledge`, `GET /api/learner/knowledge` |
| แนะนำหัวข้อที่ควรทบทวน «extend» ดูระดับความรู้ | | รายการหัวข้อ < 50% ในหน้า knowledge |
| ดูเส้นทางการเรียนรู้ | ผู้เรียน | `/app/learning-path`, `GET /api/learner/learning-path` |
| อ่านเนื้อหาบทเรียน | ผู้เรียน | `/app/lessons`, `/app/lessons/:id`, `complete-reading` |
| ทำแบบทดสอบก่อนเรียน (Pre-test) | ผู้เรียน | `/app/pretest`, `POST /api/quiz/pretest/start` |
| กำหนดเส้นทางการเรียนรู้ «include» Pre-test | | ผล Pre-test กำหนดบทเริ่มต้น (บทที่ ≥ 80% ถือว่าผ่าน) |
| ทำแบบฝึกหัด (Exercise) | ผู้เรียน | `/app/exercise/:lessonId` |
| ขอคำใบ้/คำแนะนำจาก AI «extend» Exercise | Gemini | `POST /api/quiz/ai-hint` (เปิดเฉพาะ Exercise) |
| ทำแบบทดสอบท้ายบท (Quiz) | ผู้เรียน | `/app/posttest/:lessonId` |
| ประเมินผลการผ่านบทและปลดล็อกบทถัดไป «include» Quiz | | Quiz ≥ 80% และทุกหัวข้อในบท ≥ 50% |
| ทำแบบทดสอบหลังเรียน (Post-test) | ผู้เรียน | `/app/final-test`, `POST /api/quiz/final-test/start` |
| ฝึกทำโจทย์ในคลังข้อสอบ | ผู้เรียน | `/app/question-bank`, `POST /api/quiz/question-bank/:id/submit` |
| ตอบคำถาม «include» จากแบบทดสอบ/แบบฝึกหัด/คลังข้อสอบทุกแบบ | | `POST /api/quiz/sessions/:id/answer` |
| ตรวจคำตอบและปรับปรุงค่าความรู้รายหัวข้อ «include» ตอบคำถาม | | `services/adaptive.service.js` |
| ดูภาพรวมระบบ | ผู้ดูแลระบบ | `/admin/dashboard`, `GET /api/admin/overview` |
| จัดการข้อมูลผู้เรียน | ผู้ดูแลระบบ | `/admin/students` (เพิ่ม แก้ไข ระงับ ตั้งรหัสผ่านใหม่ ลบ กู้คืน) |
| ดูผลการเรียนรายบุคคล «extend» จัดการข้อมูลผู้เรียน | | `GET /api/admin/students/:id` |
| จัดการบทเรียน (เผยแพร่/ซ่อน) | ผู้ดูแลระบบ | `/admin/lessons`, CRUD `/api/admin/lessons` |
| จัดการ Knowledge Tag | ผู้ดูแลระบบ | `/admin/tags`, CRUD `/api/admin/tags` |
| จัดการคลังข้อสอบ | ผู้ดูแลระบบ | `/admin/questions`, CRUD `/api/admin/questions` |

## จุดที่ไม่ตรงกับบทที่ 3 ฉบับปัจจุบัน (ควรแก้ในเอกสาร)
1. บทที่ 3 ใช้ "ระบบ" เป็นผู้เกี่ยวข้องของ UC-13 ถึง UC-18 ตามหลัก UML ระบบไม่ใช่ actor จึงวาดเป็น use case ย่อยแบบ «include» แทน
2. ตารางที่ 3.20 (UC-18) ชื่อยูสเคสเขียนว่า "สมัครสมาชิก" ควรเป็น "กำหนดเส้นทางการเรียนรู้" และตารางที่ 3.17 ใส่รหัส UC-17 ควรเป็น UC-15
3. ระบบจริงมีฟังก์ชันที่บทที่ 3 ยังไม่มี: แบบทดสอบหลังเรียน (Final Post-test), รีเซ็ตรหัสผ่าน, ผู้ดูแลจัดการผู้เรียน/Knowledge Tag/ดูภาพรวม และผู้เยี่ยมชม
4. ในโค้ด AI ให้คำใบ้เฉพาะในแบบฝึกหัด ส่วนบทที่ 3 ผูก "ขอคำแนะนำ" ไว้กับ "ตอบคำถาม" ทุกแบบ
