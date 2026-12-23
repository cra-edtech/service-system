/**
 * ============================================================================
 * CRA EdTech — ระบบเชื่อมต่อ GAS API, Demo Mode (Mock DB)
 * พร้อมลอจิกหน้าเข้าสู่ระบบด้วย Email OTP (index.html) และแบบประเมิน (survey.html)
 * ============================================================================
 */

(function (window) {
  'use strict';

  const SESSION_TOKEN_KEY = 'cra_edtech_token';
  const SESSION_USER_KEY = 'cra_edtech_user';
  const DEMO_DB_KEY = 'cra_edtech_demo_db_v1';

  // ==========================================================================
  // 1. ข้อมูลจำลองสำหรับ Demo Mode (ทำงานอัตโนมัติเมื่อ API_URL ว่าง)
  // ==========================================================================
  function getRelativeDateStr(offsetDays) {
    const d = new Date();
    d.setDate(d.getDate() + offsetDays);
    return d.toISOString().slice(0, 10);
  }

  function createSeedDemoDb() {
    const now = new Date().toISOString();
    const daysAgo = function (n) {
      const d = new Date();
      d.setDate(d.getDate() - n);
      return d.toISOString();
    };

    return {
      users: [
        {
          User_ID: 'USR-0001', FirstName: 'ดร.ศิริพร', LastName: 'วัฒนากูล',
          Email: 'supervisor@cra.ac.th', User_Type: 'อาจารย์/บุคลากร', System_Role: 'supervisor',
          Account_Status: 'Approved', Program_Department: 'สำนักงานราชวิทยาลัยจุฬาภรณ์',
          Phone: '02-576-6000', Password_Plain: 'Admin@2570',
          PDPA_Consent_At: daysAgo(60), Created_At: daysAgo(60)
        },
        {
          User_ID: 'USR-0002', FirstName: 'กิตติพงศ์', LastName: 'แสงสุวรรณ',
          Email: 'staff1@cra.ac.th', User_Type: 'อาจารย์/บุคลากร', System_Role: 'staff',
          Account_Status: 'Approved', Program_Department: 'สำนักงานราชวิทยาลัยจุฬาภรณ์',
          Phone: '02-576-6001', Password_Plain: 'Staff@2570',
          PDPA_Consent_At: daysAgo(60), Created_At: daysAgo(60)
        },
        {
          User_ID: 'USR-0003', FirstName: 'ปิยะนุช', LastName: 'เจริญสุข',
          Email: 'staff2@cra.ac.th', User_Type: 'อาจารย์/บุคลากร', System_Role: 'staff',
          Account_Status: 'Approved', Program_Department: 'สำนักงานราชวิทยาลัยจุฬาภรณ์',
          Phone: '02-576-6002', Password_Plain: 'Staff@2570',
          PDPA_Consent_At: daysAgo(60), Created_At: daysAgo(60)
        },
        {
          User_ID: 'USR-0004', FirstName: 'ธนากร', LastName: 'พิทักษ์สกุล',
          Email: 'staff3@cra.ac.th', User_Type: 'อาจารย์/บุคลากร', System_Role: 'staff',
          Account_Status: 'Approved', Program_Department: 'สำนักงานราชวิทยาลัยจุฬาภรณ์',
          Phone: '02-576-6003', Password_Plain: 'Staff@2570',
          PDPA_Consent_At: daysAgo(60), Created_At: daysAgo(60)
        },
        {
          User_ID: 'USR-0005', FirstName: 'ผศ.นพ.สมชาย', LastName: 'เกียรติขจร',
          Email: 'somchai.k@cra.ac.th', User_Type: 'อาจารย์/บุคลากร', System_Role: 'user',
          Account_Status: 'Approved', Program_Department: 'คณะแพทยศาสตร์ศรีสวางควัฒน',
          Phone: '081-234-5678', Password_Plain: 'User@2570',
          PDPA_Consent_At: daysAgo(30), Created_At: daysAgo(30)
        },
        {
          User_ID: 'USR-0006', FirstName: 'กนกวรรณ', LastName: 'พรหมมา',
          Email: 'kanokwan.p@edu.cra.ac.th', User_Type: 'นักศึกษา', System_Role: 'user',
          Account_Status: 'Pending', Program_Department: 'คณะพยาบาลศาสตร์อัครราชกุมารี',
          Phone: '089-445-1122', Password_Plain: 'User@2570',
          PDPA_Consent_At: daysAgo(1), Created_At: daysAgo(1)
        },
        {
          User_ID: 'USR-0007', FirstName: 'วิทยา', LastName: 'ทองประเสริฐ',
          Email: 'wittaya.t@pccms.ac.th', User_Type: 'นักศึกษา', System_Role: 'user',
          Account_Status: 'Pending', Program_Department: 'คณะเทคโนโลยีวิทยาศาสตร์สุขภาพ',
          Phone: '086-778-9011', Password_Plain: 'User@2570',
          PDPA_Consent_At: now, Created_At: now
        }
      ],
      requests: [
        {
          Req_ID: 'ED70-0001',
          Project_Name: 'พิธีมอบเสื้อกาวน์และปฐมนิเทศนักศึกษาแพทย์ชั้นปีที่ 4',
          Objective: 'บันทึกภาพนิ่งและตัดต่อคลิปไฮไลท์สั้นสำหรับเผยแพร่ทาง Facebook และเก็บเป็นหอจดหมายเหตุ',
          Event_Date: getRelativeDateStr(2),
          Start_Time: '08:30',
          End_Time: '12:00',
          Location: 'หอประชุมใหญ่ อาคารสำนักงานราชวิทยาลัยจุฬาภรณ์',
          Deadline: getRelativeDateStr(2),
          Priority: 'ด่วนมาก',
          Services_List: 'บริการถ่ายภาพนิ่ง, บริการถ่ายวิดีโอและตัดต่อ',
          Service_Details: {
            photo: { style: 'พิธีการ/ทางการ', focus: 'ภาพประธานมอบเสื้อกาวน์ ภาพบรรยากาศผู้ปกครอง และภาพหมู่หน้าเวที' },
            video: { format: 'คลิปสั้น (Reels/TikTok/Highlight)', editOption: 'ต้องการให้ตัดต่อสำเร็จรูป' }
          },
          Subtasks: [
            {
              id: 'SUB-1', service: 'บริการถ่ายภาพนิ่ง', title: 'ถ่ายภาพนิ่งพิธีมอบเสื้อกาวน์',
              assignees: [{ userId: 'USR-0002', name: 'กิตติพงศ์ แสงสุวรรณ', email: 'staff1@cra.ac.th' }],
              status: 'Completed', note: 'เตรียมอุปกรณ์ไฟและเลนส์เรียบร้อย', updatedAt: daysAgo(1)
            },
            {
              id: 'SUB-2', service: 'บริการถ่ายวิดีโอและตัดต่อ', title: 'ถ่ายทำและตัดต่อคลิปไฮไลท์ 90 วินาที',
              assignees: [
                { userId: 'USR-0003', name: 'ปิยะนุช เจริญสุข', email: 'staff2@cra.ac.th' },
                { userId: 'USR-0004', name: 'ธนากร พิทักษ์สกุล', email: 'staff3@cra.ac.th' }
              ],
              status: 'In_Progress', note: 'กำลังจัดเตรียม Storyboard และคิวกล้อง', updatedAt: now
            }
          ],
          Reference_Link: 'https://cra.ac.th/schedule-example',
          Requester_ID: 'USR-0005',
          Requester_Name: 'ผศ.นพ.สมชาย เกียรติขจร',
          Requester_Email: 'somchai.k@cra.ac.th',
          Requester_Dept: 'คณะแพทยศาสตร์ศรีสวางควัฒน',
          Requester_Phone: '081-234-5678',
          Status: 'In_Progress',
          Supervisor_Note: 'เน้นภาพคมชัดแสงสวย ส่งภาพด่วน 10 ภาพแรกภายในเย็นวันจัดงานเพื่อลงข่าว',
          Deliverable_Link: '',
          Deliverable_Note: '',
          Survey_Token: 'demo-survey-token-0001',
          Survey_Done: false,
          Timeline: [
            { at: daysAgo(4), by: 'ผศ.นพ.สมชาย เกียรติขจร', role: 'user', action: 'สร้างคำขอรับบริการใหม่', note: 'เลือกบริการ: บริการถ่ายภาพนิ่ง, บริการถ่ายวิดีโอและตัดต่อ' },
            { at: daysAgo(3), by: 'ดร.ศิริพร วัฒนากูล', role: 'supervisor', action: 'อนุมัติและมอบหมายงานให้ทีมงาน', note: 'ผู้รับผิดชอบ: กิตติพงศ์ แสงสุวรรณ, ปิยะนุช เจริญสุข, ธนากร พิทักษ์สกุล' }
          ],
          Created_At: daysAgo(4),
          Updated_At: now
        },
        {
          Req_ID: 'ED70-0002',
          Project_Name: 'ผลิตอินโฟกราฟิกและประชาสัมพันธ์โครงการอบรม AI เพื่อการวิจัยทางการแพทย์',
          Objective: 'ออกแบบโปสเตอร์ประชาสัมพันธ์เปิดรับสมัครอาจารย์และนักศึกษา พร้อมลงข่าวผ่านช่องทางออนไลน์',
          Event_Date: getRelativeDateStr(7),
          Start_Time: '09:00',
          End_Time: '16:00',
          Location: 'ห้องประชุมชั้น 3 อาคารศูนย์การแพทย์มะเร็งวิทยาจุฬาภรณ์',
          Deadline: getRelativeDateStr(5),
          Priority: 'ด่วน',
          Services_List: 'บริการผลิตสื่อกราฟิก, บริการเผยแพร่ข่าวประชาสัมพันธ์',
          Service_Details: {
            graphic: { channels: ['Facebook', 'LINE OA', 'Intranet'], size: '1:1 (1080x1080px) และ A3 แนวตั้ง', quantity: 3 },
            pr: { channels: ['Facebook', 'Intranet'], copy: 'ขอเชิญชวนคณาจารย์และนักศึกษาร่วมอบรมเชิงปฏิบัติการ AI เพื่อการวิจัยทางการแพทย์ ฟรีไม่มีค่าใช้จ่าย' }
          },
          Subtasks: [
            { id: 'SUB-1', service: 'บริการผลิตสื่อกราฟิก', title: 'บริการผลิตสื่อกราฟิก', assignees: [], status: 'Pending', note: '', updatedAt: daysAgo(1) },
            { id: 'SUB-2', service: 'บริการเผยแพร่ข่าวประชาสัมพันธ์', title: 'บริการเผยแพร่ข่าวประชาสัมพันธ์', assignees: [], status: 'Pending', note: '', updatedAt: daysAgo(1) }
          ],
          Reference_Link: 'https://drive.google.com/drive/folders/sample-assets',
          Requester_ID: 'USR-0005',
          Requester_Name: 'ผศ.นพ.สมชาย เกียรติขจร',
          Requester_Email: 'somchai.k@cra.ac.th',
          Requester_Dept: 'คณะแพทยศาสตร์ศรีสวางควัฒน',
          Requester_Phone: '081-234-5678',
          Status: 'Pending_Review',
          Supervisor_Note: '',
          Deliverable_Link: '',
          Deliverable_Note: '',
          Survey_Token: 'demo-survey-token-0002',
          Survey_Done: false,
          Timeline: [
            { at: daysAgo(1), by: 'ผศ.นพ.สมชาย เกียรติขจร', role: 'user', action: 'สร้างคำขอรับบริการใหม่', note: 'เลือกบริการ: บริการผลิตสื่อกราฟิก, บริการเผยแพร่ข่าวประชาสัมพันธ์' }
          ],
          Created_At: daysAgo(1),
          Updated_At: daysAgo(1)
        },
        {
          Req_ID: 'ED70-0003',
          Project_Name: 'บันทึกวิดีโอสื่อการสอนรายวิชา กายวิภาคศาสตร์คลินิก (Module 4)',
          Objective: 'ถ่ายทำวิดีโอการบรรยายพร้อมตัดต่อสไลด์ประกอบเพื่ออัปโหลดขึ้นระบบ LMS',
          Event_Date: getRelativeDateStr(10),
          Start_Time: '13:00',
          End_Time: '16:30',
          Location: 'สตูดิโอบันทึกสื่อการสอน อาคารเรียนรวม',
          Deadline: getRelativeDateStr(14),
          Priority: 'ปกติ',
          Services_List: 'บริการถ่ายวิดีโอและตัดต่อ',
          Service_Details: {
            video: { format: 'สื่อการสอน (e-Learning / Lecture)', editOption: 'ต้องการให้ตัดต่อสำเร็จรูป' }
          },
          Subtasks: [
            { id: 'SUB-1', service: 'บริการถ่ายวิดีโอและตัดต่อ', title: 'บริการถ่ายวิดีโอและตัดต่อ', assignees: [], status: 'Pending', note: '', updatedAt: daysAgo(2) }
          ],
          Reference_Link: '',
          Requester_ID: 'USR-0005',
          Requester_Name: 'ผศ.นพ.สมชาย เกียรติขจร',
          Requester_Email: 'somchai.k@cra.ac.th',
          Requester_Dept: 'คณะแพทยศาสตร์ศรีสวางควัฒน',
          Requester_Phone: '081-234-5678',
          Status: 'Need_More_Info',
          Supervisor_Note: 'รบกวนแนบลิงก์ไฟล์สไลด์ PowerPoint และระบุจำนวนตอนที่ต้องการบันทึก เพื่อให้ทีมจัดเตรียมเวลาสตูดิโอได้ถูกต้องครับ',
          Deliverable_Link: '',
          Deliverable_Note: '',
          Survey_Token: 'demo-survey-token-0003',
          Survey_Done: false,
          Timeline: [
            { at: daysAgo(3), by: 'ผศ.นพ.สมชาย เกียรติขจร', role: 'user', action: 'สร้างคำขอรับบริการใหม่', note: 'เลือกบริการ: บริการถ่ายวิดีโอและตัดต่อ' },
            { at: daysAgo(2), by: 'ดร.ศิริพร วัฒนากูล', role: 'supervisor', action: 'ขอข้อมูลเพิ่มเติมจากผู้รับบริการ', note: 'รบกวนแนบลิงก์ไฟล์สไลด์ PowerPoint และระบุจำนวนตอนที่ต้องการบันทึก' }
          ],
          Created_At: daysAgo(3),
          Updated_At: daysAgo(2)
        },
        {
          Req_ID: 'ED70-0004',
          Project_Name: 'งานประชุมวิชาการประจำปี ราชวิทยาลัยจุฬาภรณ์ ครั้งที่ 10 (Live & Photo)',
          Objective: 'ถ่ายทอดสดผ่าน Facebook Live พร้อมบันทึกภาพนิ่งบรรยากาศงานและพิธีเปิด',
          Event_Date: getRelativeDateStr(-8),
          Start_Time: '08:00',
          End_Time: '16:30',
          Location: 'ศูนย์ประชุมสถาบันวิจัยจุฬาภรณ์',
          Deadline: getRelativeDateStr(-5),
          Priority: 'ด่วนมาก',
          Services_List: 'บริการถ่ายภาพนิ่ง, บริการถ่ายวิดีโอและตัดต่อ, บริการเผยแพร่ข่าวประชาสัมพันธ์',
          Service_Details: {
            photo: { style: 'ประชุมวิชาการ/พิธีการ', focus: 'วิทยากรรับเชิญ ภาพผู้เข้าร่วมและบูธนิทรรศการ' },
            video: { format: 'ถ่ายทอดสด (Live Streaming)', editOption: 'รับไฟล์ต้นฉบับพร้อมตัดต่อย้อนหลัง' },
            pr: { channels: ['Facebook', 'Instagram', 'Intranet'], copy: 'ประมวลภาพความประทับใจงานประชุมวิชาการประจำปี ครั้งที่ 10' }
          },
          Subtasks: [
            {
              id: 'SUB-1', service: 'บริการถ่ายภาพนิ่ง', title: 'ถ่ายภาพนิ่งตลอดงาน',
              assignees: [{ userId: 'USR-0002', name: 'กิตติพงศ์ แสงสุวรรณ', email: 'staff1@cra.ac.th' }],
              status: 'Completed', note: 'คัดภาพและปรับสีครบถ้วน 240 ภาพ', updatedAt: daysAgo(6)
            },
            {
              id: 'SUB-2', service: 'บริการถ่ายวิดีโอและตัดต่อ', title: 'ควบคุมระบบ Live Streaming',
              assignees: [{ userId: 'USR-0003', name: 'ปิยะนุช เจริญสุข', email: 'staff2@cra.ac.th' }],
              status: 'Completed', note: 'ส่งมอบลิงก์ย้อนหลัง Full HD แล้ว', updatedAt: daysAgo(6)
            }
          ],
          Reference_Link: 'https://cra.ac.th/conference10',
          Requester_ID: 'USR-0005',
          Requester_Name: 'ผศ.นพ.สมชาย เกียรติขจร',
          Requester_Email: 'somchai.k@cra.ac.th',
          Requester_Dept: 'คณะแพทยศาสตร์ศรีสวางควัฒน',
          Requester_Phone: '081-234-5678',
          Status: 'Completed',
          Supervisor_Note: 'งานสำคัญระดับองค์กร จัดเต็มทีม 2 ท่าน',
          Deliverable_Link: 'https://onedrive.live.com/sample-cra-edtech-deliverable',
          Deliverable_Note: 'ส่งมอบอัลบั้มภาพความละเอียดสูงและไฟล์วิดีโอบันทึกการบรรยายครบทุกห้องประชุมเรียบร้อยแล้วครับ',
          Survey_Token: 'demo-survey-token-01',
          Survey_Done: false,
          Timeline: [
            { at: daysAgo(15), by: 'ผศ.นพ.สมชาย เกียรติขจร', role: 'user', action: 'สร้างคำขอรับบริการใหม่', note: 'เลือกบริการ 3 รายการ' },
            { at: daysAgo(14), by: 'ดร.ศิริพร วัฒนากูล', role: 'supervisor', action: 'อนุมัติและมอบหมายงานให้ทีมงาน', note: 'มอบหมาย กิตติพงศ์ และ ปิยะนุช' },
            { at: daysAgo(6), by: 'กิตติพงศ์ แสงสุวรรณ', role: 'staff', action: 'ส่งมอบผลงานเสร็จสมบูรณ์', note: 'ส่งมอบลิงก์ OneDrive เรียบร้อยแล้ว' }
          ],
          Created_At: daysAgo(15),
          Updated_At: daysAgo(6)
        },
        {
          Req_ID: 'ED70-0005',
          Project_Name: 'ออกแบบสื่อกราฟิกชุดรณรงค์ความปลอดภัยทางไซเบอร์ (Cybersecurity Awareness)',
          Objective: 'จัดทำชุดภาพกราฟิก 5 ชิ้น สำหรับสื่อสารภายในองค์กรผ่าน Intranet และ LINE OA',
          Event_Date: getRelativeDateStr(-20),
          Start_Time: '09:00',
          End_Time: '12:00',
          Location: 'ออนไลน์ / ส่งมอบไฟล์ดิจิทัล',
          Deadline: getRelativeDateStr(-15),
          Priority: 'ปกติ',
          Services_List: 'บริการผลิตสื่อกราฟิก',
          Service_Details: {
            graphic: { channels: ['Intranet', 'LINE OA'], size: '1080x1350px', quantity: 5 }
          },
          Subtasks: [
            {
              id: 'SUB-1', service: 'บริการผลิตสื่อกราฟิก', title: 'ออกแบบชุดกราฟิก 5 ชิ้น',
              assignees: [{ userId: 'USR-0004', name: 'ธนากร พิทักษ์สกุล', email: 'staff3@cra.ac.th' }],
              status: 'Completed', note: 'ส่งไฟล์ PNG + ต้นฉบับ AI', updatedAt: daysAgo(16)
            }
          ],
          Reference_Link: '',
          Requester_ID: 'USR-0001',
          Requester_Name: 'ดร.ศิริพร วัฒนากูล',
          Requester_Email: 'supervisor@cra.ac.th',
          Requester_Dept: 'สำนักงานราชวิทยาลัยจุฬาภรณ์',
          Requester_Phone: '02-576-6000',
          Status: 'Completed',
          Supervisor_Note: 'คุมโทนสี Deep Navy และ CRA Royal Blue',
          Deliverable_Link: 'https://onedrive.live.com/sample-cybersecurity-kit',
          Deliverable_Note: 'อัปโหลดไฟล์ครบทั้ง 5 ชิ้นพร้อมขนาดสำหรับ LINE OA แล้วครับ',
          Survey_Token: 'demo-survey-token-02',
          Survey_Done: true,
          Timeline: [
            { at: daysAgo(22), by: 'ดร.ศิริพร วัฒนากูล', role: 'supervisor', action: 'สร้างคำขอรับบริการใหม่', note: 'งานภายในหน่วยงาน' },
            { at: daysAgo(16), by: 'ธนากร พิทักษ์สกุล', role: 'staff', action: 'ส่งมอบผลงานเสร็จสมบูรณ์', note: 'ส่งมอบไฟล์กราฟิกครบชุด' }
          ],
          Created_At: daysAgo(22),
          Updated_At: daysAgo(16)
        }
      ],
      surveys: [
        {
          Survey_ID: 'SRV-0001', Req_ID: 'ED70-0005', Services_List: 'บริการผลิตสื่อกราฟิก',
          Assigned_Staff_List: 'ธนากร พิทักษ์สกุล',
          Score_Speed: 5, Score_Quality: 5, Score_Service: 5, Score_Overall: 5,
          Comment: 'งานกราฟิกสวย ทันสมัย สื่อสารเข้าใจง่าย และส่งมอบงานเร็วกว่ากำหนดมากครับ',
          Submitted_At: daysAgo(15)
        },
        {
          Survey_ID: 'SRV-0002', Req_ID: 'ED70-0000', Services_List: 'บริการถ่ายภาพนิ่ง, บริการเผยแพร่ข่าวประชาสัมพันธ์',
          Assigned_Staff_List: 'กิตติพงศ์ แสงสุวรรณ',
          Score_Speed: 5, Score_Quality: 4, Score_Service: 5, Score_Overall: 5,
          Comment: 'ทีมช่างภาพสุภาพ ตรงต่อเวลา และส่งภาพให้ใช้ประชาสัมพันธ์ได้รวดเร็วมาก',
          Submitted_At: daysAgo(25)
        }
      ],
      emailTemplates: [
        {
          Template_Key: 'NEW_USER_ADMIN',
          Template_Name: 'แจ้งแอดมินเมื่อมีผู้สมัครสมาชิกใหม่',
          Subject: '[CRA EdTech] แจ้งเตือนผู้สมัครสมาชิกใหม่รออนุมัติ: {{userName}}',
          Body: 'เรียน หัวหน้างานเทคโนโลยีการศึกษา\n\nมีผู้ใช้งานสมัครสมาชิกใหม่เข้ามาในระบบ CRA EdTech โดยมีรายละเอียดดังนี้:\n- ชื่อ-นามสกุล: {{userName}}\n- อีเมล: {{userEmail}}\n- ประเภทผู้ใช้: {{userType}}\n- หน่วยงาน/หลักสูตร: {{department}}\n- เบอร์โทรศัพท์: {{phone}}\n\nกรุณาเข้าสู่ระบบเพื่อตรวจสอบความถูกต้องของอีเมลและกดอนุมัติบัญชีผู้ใช้งาน:\n{{appLink}}',
          Updated_At: daysAgo(30)
        },
        {
          Template_Key: 'USER_APPROVED',
          Template_Name: 'แจ้งผู้ใช้เมื่อบัญชีได้รับอนุมัติ',
          Subject: '[CRA EdTech] บัญชีผู้ใช้งานของคุณได้รับการอนุมัติแล้ว',
          Body: 'เรียน คุณ{{userName}}\n\nบัญชีผู้ใช้งานระบบ CRA EdTech ของท่านได้รับการอนุมัติเรียบร้อยแล้ว ท่านสามารถเข้าสู่ระบบเพื่อยื่นคำขอรับบริการได้ที่:\n{{loginLink}}',
          Updated_At: daysAgo(30)
        },
        {
          Template_Key: 'NEW_REQUEST_SUPERVISOR',
          Template_Name: 'แจ้งหัวหน้างานเมื่อมีคำขอรับบริการใหม่',
          Subject: '[CRA EdTech] คำขอรับบริการใหม่ {{reqId}}: {{projectName}} ({{priority}})',
          Body: 'เรียน หัวหน้างานเทคโนโลยีการศึกษา\n\nมีคำขอรับบริการใหม่รหัส {{reqId}} ({{projectName}})\nบริการที่ขอ: {{services}}\nความเร่งด่วน: {{priority}}\nผู้ขอ: {{userName}} ({{department}})\nเข้าสู่ระบบเพื่อคัดกรองและมอบหมายงาน: {{appLink}}',
          Updated_At: daysAgo(30)
        },
        {
          Template_Key: 'REQUEST_MORE_INFO',
          Template_Name: 'แจ้งผู้ขอเมื่อหัวหน้างานขอข้อมูลเพิ่มเติม',
          Subject: '[CRA EdTech] ขอข้อมูลเพิ่มเติมสำหรับคำขอ {{reqId}}: {{projectName}}',
          Body: 'เรียน คุณ{{userName}}\n\nหัวหน้างานเทคโนโลยีการศึกษาขอข้อมูลเพิ่มเติมสำหรับคำขอ {{reqId}}\nหมายเหตุ: "{{note}}"\nกรุณาเข้าสู่ระบบเพื่อแก้ไขและส่งข้อมูลเพิ่มได้ที่: {{appLink}}',
          Updated_At: daysAgo(30)
        },
        {
          Template_Key: 'TASK_ASSIGNED_STAFF',
          Template_Name: 'แจ้งทีมงานเมื่อได้รับมอบหมายงาน (แนบไฟล์ .ics)',
          Subject: '[CRA EdTech] มอบหมายงานใหม่ {{reqId}}: {{projectName}}',
          Body: 'เรียน {{staffNames}}\n\nท่านได้รับมอบหมายงาน {{reqId}} ({{projectName}})\nรายละเอียดงานย่อย: {{subtaskSummary}}\nวันเวลา: {{eventDate}} ({{eventTime}})\nสถานที่: {{location}}\nหมายเหตุหัวหน้างาน: {{note}}\n* แนบไฟล์ปฏิทิน Outlook (.ics) มาพร้อมอีเมลนี้แล้ว',
          Updated_At: daysAgo(30)
        },
        {
          Template_Key: 'WORK_DELIVERED_USER',
          Template_Name: 'แจ้งผู้ขอเมื่อส่งมอบผลงานและลิงก์แบบประเมิน',
          Subject: '[CRA EdTech] ส่งมอบผลงานเรียบร้อยแล้ว {{reqId}}: {{projectName}}',
          Body: 'เรียน คุณ{{userName}}\n\nส่งมอบผลงานรหัส {{reqId}} ({{projectName}}) เรียบร้อยแล้ว\nข้อความส่งมอบ: {{note}}\nลิงก์รับผลงาน: {{deliverableLink}}\n\nร่วมประเมินความพึงพอใจ (ไม่ต้องล็อกอินและเก็บเป็นความลับตาม PDPA):\n{{surveyLink}}',
          Updated_At: daysAgo(30)
        }
      ]
    };
  }

  function loadDemoDb() {
    try {
      const raw = localStorage.getItem(DEMO_DB_KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) {
      // ignore corrupted storage
    }
    const seed = createSeedDemoDb();
    saveDemoDb(seed);
    return seed;
  }

  function saveDemoDb(db) {
    localStorage.setItem(DEMO_DB_KEY, JSON.stringify(db));
  }

  function sanitizeDemoUser(u) {
    return {
      User_ID: u.User_ID,
      FirstName: u.FirstName,
      LastName: u.LastName,
      Email: u.Email,
      User_Type: u.User_Type,
      System_Role: u.System_Role,
      Account_Status: u.Account_Status,
      Program_Department: u.Program_Department,
      Phone: u.Phone,
      PDPA_Consent_At: u.PDPA_Consent_At,
      Created_At: u.Created_At
    };
  }

  // ==========================================================================
  // 2. Demo Mode Mock API Router (จำลองการทำงานเหมือน Code.gs 100%)
  // ==========================================================================
  async function handleDemoRequest(action, payload, token) {
    await new Promise(function (r) { setTimeout(r, 180); });

    const db = loadDemoDb();
    const nowIso = new Date().toISOString();
    const currentUser = token ? db.users.find(function (u) { return 'demo-token-' + u.User_ID === token; }) : null;

    switch (action) {
      case 'login': {
        const email = String(payload.email || '').trim().toLowerCase();
        const password = String(payload.password || '');
        const user = db.users.find(function (u) { return u.Email.toLowerCase() === email; });
        if (!user) return { success: false, error: 'ไม่พบบัญชีผู้ใช้งานนี้ในระบบ (Demo Mode)' };
        if (user.Password_Plain && user.Password_Plain !== password) {
          return { success: false, error: 'รหัสผ่านไม่ถูกต้อง' };
        }
        if (user.Account_Status === 'Pending') {
          return { success: false, error: 'บัญชีของท่านอยู่ระหว่างรอหัวหน้างานตรวจสอบและอนุมัติ' };
        }
        if (user.Account_Status === 'Rejected') {
          return { success: false, error: 'บัญชีของท่านไม่ได้รับการอนุมัติ กรุณาติดต่อเจ้าหน้าที่' };
        }
        return { success: true, token: 'demo-token-' + user.User_ID, user: sanitizeDemoUser(user) };
      }

      case 'register': {
        const email = String(payload.email || '').trim().toLowerCase();
        if (!window.CRA_UI.isAllowedEmail(email)) {
          return { success: false, error: 'อนุญาตเฉพาะอีเมลองค์กร (@cra.ac.th, @edu.cra.ac.th, @pccms.ac.th) เท่านั้น' };
        }
        if (!payload.pdpaAccepted) {
          return { success: false, error: 'กรุณายอมรับนโยบายคุ้มครองข้อมูลส่วนบุคคล (PDPA) ก่อนสมัครสมาชิก' };
        }
        if (db.users.some(function (u) { return u.Email.toLowerCase() === email; })) {
          return { success: false, error: 'อีเมลนี้ได้ลงทะเบียนในระบบแล้ว' };
        }
        const newId = 'USR-' + String(db.users.length + 1).padStart(4, '0');
        db.users.push({
          User_ID: newId,
          FirstName: String(payload.firstName || '').trim(),
          LastName: String(payload.lastName || '').trim(),
          Email: email,
          User_Type: String(payload.userType || 'อาจารย์/บุคลากร'),
          System_Role: 'user',
          Account_Status: 'Pending',
          Program_Department: String(payload.department || '').trim(),
          Phone: String(payload.phone || '').trim(),
          Password_Plain: String(payload.password || ''),
          PDPA_Consent_At: nowIso,
          Created_At: nowIso
        });
        saveDemoDb(db);
        return {
          success: true,
          message: 'สมัครสมาชิกสำเร็จ! บัญชีของคุณอยู่ระหว่างรอหัวหน้างานตรวจสอบและอนุมัติ'
        };
      }

      case 'requestEmailOtp': {
        const email = String(payload.email || '').trim().toLowerCase();
        if (!window.CRA_UI.isAllowedEmail(email)) {
          return {
            success: false,
            error: 'อนุญาตเฉพาะอีเมลองค์กร (@cra.ac.th, @edu.cra.ac.th, @pccms.ac.th) เท่านั้น'
          };
        }
        const existing = db.users.find(function (u) { return u.Email.toLowerCase() === email; });
        if (existing && existing.Account_Status === 'Rejected') {
          return { success: false, error: 'บัญชีของท่านไม่ได้รับการอนุมัติ กรุณาติดต่อเจ้าหน้าที่' };
        }
        const demoCode = '123456';
        sessionStorage.setItem('cra_demo_otp_' + email, demoCode);
        return {
          success: true,
          isExistingUser: Boolean(existing),
          demoOtpCode: demoCode,
          cooldownSeconds: 30,
          message: '[Demo Mode] ส่งรหัส OTP ไปที่ ' + email + ' แล้ว (รหัสทดลองคือ ' + demoCode + ')'
        };
      }

      case 'verifyEmailOtp': {
        const email = String(payload.email || '').trim().toLowerCase();
        const code = String(payload.code || '').replace(/\D/g, '').slice(0, 6);
        const expected = sessionStorage.getItem('cra_demo_otp_' + email) || '123456';
        if (code !== expected) {
          return { success: false, error: 'รหัส OTP ไม่ถูกต้อง (ในโหมดทดลองให้กรอก ' + expected + ')' };
        }
        sessionStorage.removeItem('cra_demo_otp_' + email);

        const existing = db.users.find(function (u) { return u.Email.toLowerCase() === email; });
        if (existing) {
          if (existing.Account_Status === 'Pending') {
            return { success: false, error: 'บัญชีของท่านอยู่ระหว่างรอหัวหน้างานอนุมัติ' };
          }
          if (existing.Account_Status === 'Rejected') {
            return { success: false, error: 'บัญชีของท่านไม่ได้รับการอนุมัติ' };
          }
          return {
            success: true,
            needsOnboarding: false,
            token: 'demo-token-' + existing.User_ID,
            user: sanitizeDemoUser(existing)
          };
        }

        return {
          success: true,
          needsOnboarding: true,
          onboardingToken: 'demo-onb-' + email,
          profile: {
            email: email,
            userType: email.endsWith('@cra.ac.th') ? 'อาจารย์/บุคลากร' : 'นักศึกษา'
          }
        };
      }

      case 'completeOtpOnboarding': {
        const rawTok = String(payload.onboardingToken || '');
        const email = rawTok.indexOf('demo-onb-') === 0 ? rawTok.replace('demo-onb-', '') : '';
        if (!email || !window.CRA_UI.isAllowedEmail(email)) {
          return { success: false, error: 'เซสชันการยืนยันตัวตนหมดอายุ กรุณาขอรหัส OTP ใหม่' };
        }
        if (!payload.pdpaAccepted) {
          return { success: false, error: 'กรุณายอมรับนโยบายคุ้มครองข้อมูลส่วนบุคคล (PDPA)' };
        }
        const fullName = String(payload.fullName || '').trim().replace(/\s+/g, ' ');
        const parts = fullName.split(' ');
        const resolvedType = payload.userType
          ? String(payload.userType).trim()
          : (email.endsWith('@cra.ac.th') ? 'อาจารย์/บุคลากร' : 'นักศึกษา');
        const newId = 'USR-' + String(db.users.length + 1).padStart(4, '0');
        const newUser = {
          User_ID: newId,
          FirstName: parts[0] || fullName,
          LastName: parts.length > 1 ? parts.slice(1).join(' ') : '-',
          Email: email,
          User_Type: resolvedType,
          System_Role: 'user',
          Account_Status: 'Approved',
          Program_Department: String(payload.department || '').trim(),
          Phone: String(payload.phone || '').trim(),
          Password_Plain: '',
          PDPA_Consent_At: nowIso,
          Created_At: nowIso
        };
        db.users.push(newUser);
        saveDemoDb(db);
        return {
          success: true,
          token: 'demo-token-' + newId,
          user: sanitizeDemoUser(newUser),
          message: 'ยืนยันข้อมูลเรียบร้อยแล้ว ยินดีต้อนรับสู่ CRA EdTech'
        };
      }

      case 'verifySession': {
        if (!currentUser) return { success: false, code: 'UNAUTHORIZED', error: 'เซสชันหมดอายุ' };
        return { success: true, user: sanitizeDemoUser(currentUser) };
      }

      case 'getStaffList': {
        const staff = db.users
          .filter(function (u) { return u.Account_Status === 'Approved' && (u.System_Role === 'staff' || u.System_Role === 'supervisor'); })
          .map(sanitizeDemoUser);
        return { success: true, staff: staff };
      }

      case 'getUsers': {
        if (!currentUser || currentUser.System_Role !== 'supervisor') {
          return { success: false, error: 'ไม่มีสิทธิ์เข้าถึง' };
        }
        return { success: true, users: db.users.map(sanitizeDemoUser) };
      }

      case 'updateUserStatus': {
        if (!currentUser || currentUser.System_Role !== 'supervisor') {
          return { success: false, error: 'เฉพาะหัวหน้างานเท่านั้น' };
        }
        const target = db.users.find(function (u) { return u.User_ID === payload.userId; });
        if (!target) return { success: false, error: 'ไม่พบผู้ใช้' };
        if (payload.email && !window.CRA_UI.isAllowedEmail(payload.email)) {
          return { success: false, error: 'อีเมลต้องเป็นโดเมนองค์กรเท่านั้น' };
        }
        if (payload.accountStatus) target.Account_Status = payload.accountStatus;
        if (payload.email) target.Email = payload.email.trim().toLowerCase();
        if (payload.systemRole) target.System_Role = payload.systemRole;
        if (payload.department) target.Program_Department = payload.department;
        saveDemoDb(db);
        return { success: true, message: 'อัปเดตสถานะผู้ใช้งานเรียบร้อยแล้ว' };
      }

      case 'getRequests': {
        if (!currentUser) return { success: false, code: 'UNAUTHORIZED', error: 'กรุณาเข้าสู่ระบบ' };
        let list = db.requests.slice();
        if (currentUser.System_Role === 'user') {
          list = list.filter(function (r) { return r.Requester_ID === currentUser.User_ID; });
        }
        list.sort(function (a, b) { return new Date(b.Created_At) - new Date(a.Created_At); });
        return { success: true, requests: list };
      }

      case 'createRequest': {
        if (!currentUser) return { success: false, code: 'UNAUTHORIZED', error: 'กรุณาเข้าสู่ระบบ' };
        const services = Array.isArray(payload.services) ? payload.services : [];
        if (!payload.projectName || services.length === 0) {
          return { success: false, error: 'กรุณาระบุชื่องานและเลือกบริการอย่างน้อย 1 รายการ' };
        }
        const reqId = 'ED70-' + String(db.requests.length + 1).padStart(4, '0');
        const newReq = {
          Req_ID: reqId,
          Project_Name: payload.projectName.trim(),
          Objective: String(payload.objective || '').trim(),
          Event_Date: payload.eventDate || '',
          Start_Time: payload.startTime || '09:00',
          End_Time: payload.endTime || '12:00',
          Location: String(payload.location || '').trim(),
          Deadline: payload.deadline || payload.eventDate || '',
          Priority: payload.priority || 'ปกติ',
          Services_List: services.join(', '),
          Service_Details: payload.serviceDetails || {},
          Subtasks: services.map(function (svc, idx) {
            return { id: 'SUB-' + (idx + 1), service: svc, title: svc, assignees: [], status: 'Pending', note: '', updatedAt: nowIso };
          }),
          Reference_Link: String(payload.referenceLink || '').trim(),
          Requester_ID: currentUser.User_ID,
          Requester_Name: payload.overrideRequesterName || (currentUser.FirstName + ' ' + currentUser.LastName),
          Requester_Email: payload.overrideRequesterEmail || currentUser.Email,
          Requester_Dept: payload.overrideRequesterDept || currentUser.Program_Department,
          Requester_Phone: payload.overrideRequesterPhone || currentUser.Phone,
          Status: 'Pending_Review',
          Supervisor_Note: '',
          Deliverable_Link: '',
          Deliverable_Note: '',
          Survey_Token: 'demo-token-' + reqId.toLowerCase(),
          Survey_Done: false,
          Timeline: [{
            at: nowIso,
            by: currentUser.FirstName + ' ' + currentUser.LastName,
            role: currentUser.System_Role,
            action: 'สร้างคำขอรับบริการใหม่',
            note: 'เลือกบริการ: ' + services.join(', ')
          }],
          Created_At: nowIso,
          Updated_At: nowIso
        };
        db.requests.unshift(newReq);
        saveDemoDb(db);
        return { success: true, reqId: reqId, message: 'สร้างคำขอรับบริการรหัส ' + reqId + ' เรียบร้อยแล้ว' };
      }

      case 'updateRequestUser': {
        const req = db.requests.find(function (r) { return r.Req_ID === payload.reqId; });
        if (!req) return { success: false, error: 'ไม่พบคำขอ' };
        if (payload.projectName) req.Project_Name = payload.projectName;
        if (payload.objective !== undefined) req.Objective = payload.objective;
        if (payload.eventDate !== undefined) req.Event_Date = payload.eventDate;
        if (payload.startTime !== undefined) req.Start_Time = payload.startTime;
        if (payload.endTime !== undefined) req.End_Time = payload.endTime;
        if (payload.location !== undefined) req.Location = payload.location;
        if (payload.deadline !== undefined) req.Deadline = payload.deadline;
        if (payload.referenceLink !== undefined) req.Reference_Link = payload.referenceLink;
        if (payload.serviceDetails) req.Service_Details = payload.serviceDetails;
        req.Status = 'Pending_Review';
        req.Updated_At = nowIso;
        req.Timeline.push({
          at: nowIso,
          by: currentUser.FirstName + ' ' + currentUser.LastName,
          role: currentUser.System_Role,
          action: 'ส่งข้อมูลเพิ่มเติมเรียบร้อยแล้ว',
          note: payload.userReplyNote || 'อัปเดตรายละเอียดคำขอตามที่ร้องขอ'
        });
        saveDemoDb(db);
        return { success: true, message: 'ส่งข้อมูลเพิ่มเติมกลับไปยังหัวหน้างานเรียบร้อยแล้ว' };
      }

      case 'requestMoreInfo': {
        if (!currentUser || currentUser.System_Role !== 'supervisor') return { success: false, error: 'เฉพาะหัวหน้างานเท่านั้น' };
        const req = db.requests.find(function (r) { return r.Req_ID === payload.reqId; });
        if (!req) return { success: false, error: 'ไม่พบคำขอ' };
        req.Status = 'Need_More_Info';
        req.Supervisor_Note = payload.note;
        req.Updated_At = nowIso;
        req.Timeline.push({
          at: nowIso,
          by: currentUser.FirstName + ' ' + currentUser.LastName,
          role: 'supervisor',
          action: 'ขอข้อมูลเพิ่มเติมจากผู้รับบริการ',
          note: payload.note
        });
        saveDemoDb(db);
        return { success: true, message: 'ส่งคำขอข้อมูลเพิ่มเติมเรียบร้อยแล้ว' };
      }

      case 'assignSubtasks': {
        if (!currentUser || currentUser.System_Role !== 'supervisor') return { success: false, error: 'เฉพาะหัวหน้างานเท่านั้น' };
        const req = db.requests.find(function (r) { return r.Req_ID === payload.reqId; });
        if (!req) return { success: false, error: 'ไม่พบคำขอ' };
        req.Subtasks = payload.subtasks || [];
        if (payload.supervisorNote) req.Supervisor_Note = payload.supervisorNote;
        req.Status = 'In_Progress';
        req.Updated_At = nowIso;
        const names = [];
        req.Subtasks.forEach(function (st) {
          (st.assignees || []).forEach(function (a) {
            if (names.indexOf(a.name) === -1) names.push(a.name);
          });
        });
        req.Timeline.push({
          at: nowIso,
          by: currentUser.FirstName + ' ' + currentUser.LastName,
          role: 'supervisor',
          action: 'อนุมัติและมอบหมายงานให้ทีมงาน',
          note: 'ผู้รับผิดชอบ: ' + (names.join(', ') || '-')
        });
        saveDemoDb(db);
        return { success: true, message: 'มอบหมายงานและจำลองการส่งไฟล์ .ics ให้ทีมงานเรียบร้อยแล้ว' };
      }

      case 'updateSubtaskStatus': {
        const req = db.requests.find(function (r) { return r.Req_ID === payload.reqId; });
        if (!req) return { success: false, error: 'ไม่พบคำขอ' };
        const sub = (req.Subtasks || []).find(function (s) { return s.id === payload.subtaskId; });
        if (!sub) return { success: false, error: 'ไม่พบงานย่อย' };
        sub.status = payload.status;
        if (payload.note !== undefined) sub.note = payload.note;
        sub.updatedAt = nowIso;
        req.Updated_At = nowIso;
        const doneCount = req.Subtasks.filter(function (s) { return s.status === 'Completed'; }).length;
        req.Timeline.push({
          at: nowIso,
          by: currentUser.FirstName + ' ' + currentUser.LastName,
          role: currentUser.System_Role,
          action: 'อัปเดตงานย่อย "' + sub.title + '" เป็น ' + sub.status + ' (' + doneCount + '/' + req.Subtasks.length + ')',
          note: payload.note || ''
        });
        saveDemoDb(db);
        return { success: true, message: 'อัปเดตสถานะงานย่อยเรียบร้อยแล้ว (' + doneCount + '/' + req.Subtasks.length + ')' };
      }

      case 'deliverRequest': {
        const req = db.requests.find(function (r) { return r.Req_ID === payload.reqId; });
        if (!req) return { success: false, error: 'ไม่พบคำขอ' };
        req.Status = 'Completed';
        req.Deliverable_Link = payload.deliverableLink;
        req.Deliverable_Note = payload.deliverableNote || '';
        req.Subtasks = (req.Subtasks || []).map(function (s) { s.status = 'Completed'; s.updatedAt = nowIso; return s; });
        req.Updated_At = nowIso;
        req.Timeline.push({
          at: nowIso,
          by: currentUser.FirstName + ' ' + currentUser.LastName,
          role: currentUser.System_Role,
          action: 'ส่งมอบผลงานเสร็จสมบูรณ์',
          note: payload.deliverableNote || payload.deliverableLink
        });
        saveDemoDb(db);
        const surveyLink = 'survey.html?token=' + encodeURIComponent(req.Survey_Token);
        return { success: true, surveyLink: surveyLink, message: 'ส่งมอบผลงานและสร้างลิงก์แบบประเมินความพึงพอใจเรียบร้อยแล้ว' };
      }

      case 'cancelRequest': {
        const req = db.requests.find(function (r) { return r.Req_ID === payload.reqId; });
        if (!req) return { success: false, error: 'ไม่พบคำขอ' };
        req.Status = 'Cancelled';
        req.Updated_At = nowIso;
        req.Timeline.push({
          at: nowIso,
          by: currentUser.FirstName + ' ' + currentUser.LastName,
          role: currentUser.System_Role,
          action: 'ยกเลิกคำขอรับบริการ',
          note: payload.reason || 'ยกเลิกโดยผู้ใช้'
        });
        saveDemoDb(db);
        return { success: true, message: 'ยกเลิกคำขอเรียบร้อยแล้ว' };
      }

      case 'getEmailTemplates': {
        return { success: true, templates: db.emailTemplates };
      }

      case 'updateEmailTemplate': {
        const tpl = db.emailTemplates.find(function (t) { return t.Template_Key === payload.templateKey; });
        if (!tpl) return { success: false, error: 'ไม่พบแพทเทิร์นอีเมล' };
        tpl.Subject = payload.subject;
        tpl.Body = payload.body;
        tpl.Updated_At = nowIso;
        saveDemoDb(db);
        return { success: true, message: 'บันทึกการแก้ไขแพทเทิร์นอีเมลเรียบร้อยแล้ว' };
      }

      case 'getAnalytics': {
        const pendingUsers = db.users.filter(function (u) { return u.Account_Status === 'Pending'; }).length;
        const pendingReview = db.requests.filter(function (r) { return r.Status === 'Pending_Review'; }).length;
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const threeDays = new Date(today.getTime() + 3 * 24 * 60 * 60 * 1000);

        let urgentOrOverdue = 0, completedCount = 0, onTimeCount = 0, totalDays = 0;
        const serviceBreakdown = {};
        const monthlyTrends = {};
        const workloadMap = {};

        db.users.filter(function (u) { return u.System_Role === 'staff' && u.Account_Status === 'Approved'; }).forEach(function (st) {
          workloadMap[st.User_ID] = {
            userId: st.User_ID, name: st.FirstName + ' ' + st.LastName, email: st.Email,
            activeSubtasks: 0, completedSubtasks: 0, totalAssigned: 0
          };
        });

        db.requests.forEach(function (r) {
          if (r.Status === 'Cancelled') return;
          if (r.Status !== 'Completed' && r.Deadline && new Date(r.Deadline) <= threeDays) urgentOrOverdue++;
          if (r.Status === 'Completed') {
            completedCount++;
            const diff = Math.max(0.5, (new Date(r.Updated_At) - new Date(r.Created_At)) / 86400000);
            totalDays += diff;
            if (!r.Deadline || new Date(r.Updated_At) <= new Date(r.Deadline + 'T23:59:59')) onTimeCount++;
          }
          String(r.Services_List || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean).forEach(function (s) {
            serviceBreakdown[s] = (serviceBreakdown[s] || 0) + 1;
          });
          const mKey = String(r.Created_At || '').slice(0, 7);
          monthlyTrends[mKey] = (monthlyTrends[mKey] || 0) + 1;
          (r.Subtasks || []).forEach(function (sub) {
            (sub.assignees || []).forEach(function (a) {
              if (workloadMap[a.userId]) {
                workloadMap[a.userId].totalAssigned++;
                if (sub.status === 'Completed' || r.Status === 'Completed') workloadMap[a.userId].completedSubtasks++;
                else workloadMap[a.userId].activeSubtasks++;
              }
            });
          });
        });

        let sSpeed = 0, sQual = 0, sServ = 0, sOver = 0;
        db.surveys.forEach(function (sv) {
          sSpeed += Number(sv.Score_Speed || 0);
          sQual += Number(sv.Score_Quality || 0);
          sServ += Number(sv.Score_Service || 0);
          sOver += Number(sv.Score_Overall || 0);
        });
        const sc = db.surveys.length;

        return {
          success: true,
          analytics: {
            alerts: { pendingUsers: pendingUsers, pendingReview: pendingReview, urgentOrOverdue: urgentOrOverdue },
            kpi: {
              totalRequests: db.requests.filter(function (r) { return r.Status !== 'Cancelled'; }).length,
              completedRequests: completedCount,
              onTimeRate: completedCount > 0 ? Math.round((onTimeCount / completedCount) * 100) : 100,
              avgTurnaroundDays: completedCount > 0 ? Number((totalDays / completedCount).toFixed(1)) : 0,
              surveyCount: sc,
              avgSatisfaction: sc > 0 ? Number((sOver / sc).toFixed(2)) : 0,
              satisfactionBreakdown: {
                speed: sc > 0 ? Number((sSpeed / sc).toFixed(2)) : 0,
                quality: sc > 0 ? Number((sQual / sc).toFixed(2)) : 0,
                service: sc > 0 ? Number((sServ / sc).toFixed(2)) : 0,
                overall: sc > 0 ? Number((sOver / sc).toFixed(2)) : 0
              }
            },
            teamWorkload: Object.values(workloadMap),
            serviceBreakdown: serviceBreakdown,
            monthlyTrends: monthlyTrends,
            recentAnonymousComments: db.surveys.slice().reverse().map(function (sv) {
              return { services: sv.Services_List, scoreOverall: sv.Score_Overall, comment: sv.Comment, submittedAt: sv.Submitted_At };
            })
          }
        };
      }

      case 'getSurveyInfo': {
        const req = db.requests.find(function (r) { return r.Survey_Token === payload.token; });
        if (!req) return { success: false, error: 'ลิงก์แบบประเมินไม่ถูกต้องหรือหมดอายุแล้ว' };
        return {
          success: true,
          survey: {
            reqId: req.Req_ID,
            projectName: req.Project_Name,
            servicesList: req.Services_List,
            alreadyDone: Boolean(req.Survey_Done)
          }
        };
      }

      case 'submitSurvey': {
        const req = db.requests.find(function (r) { return r.Survey_Token === payload.token; });
        if (!req) return { success: false, error: 'ไม่พบรายการแบบประเมิน' };
        if (req.Survey_Done) return { success: false, error: 'แบบประเมินนี้ได้ถูกส่งเรียบร้อยแล้ว' };
        const staffNames = [];
        (req.Subtasks || []).forEach(function (st) {
          (st.assignees || []).forEach(function (a) {
            if (staffNames.indexOf(a.name) === -1) staffNames.push(a.name);
          });
        });
        db.surveys.push({
          Survey_ID: 'SRV-' + String(db.surveys.length + 1).padStart(4, '0'),
          Req_ID: req.Req_ID,
          Services_List: req.Services_List,
          Assigned_Staff_List: staffNames.join(', '),
          Score_Speed: Number(payload.scoreSpeed),
          Score_Quality: Number(payload.scoreQuality),
          Score_Service: Number(payload.scoreService),
          Score_Overall: Number(payload.scoreOverall),
          Comment: String(payload.comment || '').trim(),
          Submitted_At: nowIso
        });
        req.Survey_Done = true;
        saveDemoDb(db);
        return { success: true, message: 'บันทึกแบบประเมินความพึงพอใจแบบไม่ระบุตัวตนเรียบร้อยแล้ว ขอบพระคุณครับ' };
      }

      default:
        return { success: false, error: 'ไม่พบคำสั่ง Demo Action: ' + action };
    }
  }

  // ==========================================================================
  // 3. CRA_API Core Client
  // ==========================================================================
  const CRA_API = {
    isDemoMode: function () {
      return !window.CRA_CONFIG || !window.CRA_CONFIG.API_URL || window.CRA_CONFIG.API_URL.trim() === '';
    },

    getToken: function () {
      return localStorage.getItem(SESSION_TOKEN_KEY) || '';
    },

    getCurrentUser: function () {
      try {
        const raw = localStorage.getItem(SESSION_USER_KEY);
        return raw ? JSON.parse(raw) : null;
      } catch (e) {
        return null;
      }
    },

    saveSession: function (token, user) {
      localStorage.setItem(SESSION_TOKEN_KEY, token);
      localStorage.setItem(SESSION_USER_KEY, JSON.stringify(user));
    },

    clearSession: function () {
      localStorage.removeItem(SESSION_TOKEN_KEY);
      localStorage.removeItem(SESSION_USER_KEY);
    },

    /**
     * สลับบทบาททันทีใน Demo Mode (user / staff / supervisor)
     */
    demoLoginAs: function (role) {
      const db = loadDemoDb();
      let target = null;
      if (role === 'supervisor') target = db.users.find(function (u) { return u.System_Role === 'supervisor'; });
      else if (role === 'staff') target = db.users.find(function (u) { return u.System_Role === 'staff'; });
      else target = db.users.find(function (u) { return u.System_Role === 'user' && u.Account_Status === 'Approved'; });

      if (!target) return null;
      const sanitized = sanitizeDemoUser(target);
      const token = 'demo-token-' + target.User_ID;
      this.saveSession(token, sanitized);
      return { token: token, user: sanitized };
    },

    resetDemoData: function () {
      localStorage.removeItem(DEMO_DB_KEY);
      loadDemoDb();
    },

    /**
     * ส่งคำขอไปยัง GAS API หรือ Demo Mode Router
     */
    request: async function (action, payload, requireToken) {
      payload = payload || {};
      requireToken = (requireToken !== false);
      const token = requireToken ? this.getToken() : '';

      if (this.isDemoMode()) {
        return handleDemoRequest(action, payload, token);
      }

      try {
        const response = await fetch(window.CRA_CONFIG.API_URL, {
          method: 'POST',
          headers: {
            'Content-Type': 'text/plain;charset=utf-8'
          },
          body: JSON.stringify({
            action: action,
            token: token,
            payload: payload
          })
        });

        if (!response.ok) {
          throw new Error('HTTP Status ' + response.status);
        }

        const data = await response.json();
        if (data && data.code === 'UNAUTHORIZED') {
          this.clearSession();
        }
        return data;
      } catch (err) {
        return {
          success: false,
          error: 'ไม่สามารถเชื่อมต่อกับเซิร์ฟเวอร์ได้ (' + err.message + ')'
        };
      }
    },

    // เมธอดย่อสำหรับเรียกใช้งานจากหน้าต่างๆ
    login: function (email, password) { return this.request('login', { email: email, password: password }, false); },
    register: function (data) { return this.request('register', data, false); },
    requestEmailOtp: function (email) { return this.request('requestEmailOtp', { email: email }, false); },
    verifyEmailOtp: function (email, code) { return this.request('verifyEmailOtp', { email: email, code: code }, false); },
    completeOtpOnboarding: function (data) { return this.request('completeOtpOnboarding', data, false); },
    verifySession: function () { return this.request('verifySession', {}, true); },
    getRequests: function () { return this.request('getRequests', {}, true); },
    createRequest: function (data) { return this.request('createRequest', data, true); },
    updateRequestUser: function (data) { return this.request('updateRequestUser', data, true); },
    requestMoreInfo: function (reqId, note) { return this.request('requestMoreInfo', { reqId: reqId, note: note }, true); },
    assignSubtasks: function (reqId, subtasks, supervisorNote) {
      return this.request('assignSubtasks', { reqId: reqId, subtasks: subtasks, supervisorNote: supervisorNote }, true);
    },
    updateSubtaskStatus: function (reqId, subtaskId, status, note) {
      return this.request('updateSubtaskStatus', { reqId: reqId, subtaskId: subtaskId, status: status, note: note }, true);
    },
    deliverRequest: function (reqId, deliverableLink, deliverableNote) {
      return this.request('deliverRequest', { reqId: reqId, deliverableLink: deliverableLink, deliverableNote: deliverableNote }, true);
    },
    cancelRequest: function (reqId, reason) { return this.request('cancelRequest', { reqId: reqId, reason: reason }, true); },
    getStaffList: function () { return this.request('getStaffList', {}, true); },
    getUsers: function () { return this.request('getUsers', {}, true); },
    updateUserStatus: function (data) { return this.request('updateUserStatus', data, true); },
    getEmailTemplates: function () { return this.request('getEmailTemplates', {}, true); },
    updateEmailTemplate: function (templateKey, subject, body) {
      return this.request('updateEmailTemplate', { templateKey: templateKey, subject: subject, body: body }, true);
    },
    getAnalytics: function () { return this.request('getAnalytics', {}, true); },
    getSurveyInfo: function (token) { return this.request('getSurveyInfo', { token: token }, false); },
    submitSurvey: function (data) { return this.request('submitSurvey', data, false); }
  };

  window.CRA_API = CRA_API;

  // ==========================================================================
  // 4. ลอจิกหน้าเข้าสู่ระบบด้วย Email OTP 6 หลัก (index.html)
  // ==========================================================================
  function initAuthPage() {
    if (CRA_API.getToken() && CRA_API.getCurrentUser()) {
      window.location.href = 'app.html';
      return;
    }

    let currentOtpEmail = '';
    let pendingOnboardingToken = '';
    let resendTimerId = null;

    // ฟังก์ชันสลับรายการคณะ (นักศึกษา 7 คณะ) / สังกัด (อาจารย์/บุคลากร 10 สังกัด)
    const onbDeptSelect = document.getElementById('otp-onb-department');
    const onbDeptLabel = document.getElementById('otp-onb-dept-label');
    const onbTypeBadge = document.getElementById('otp-onb-usertype-badge');
    const onbTypeRadios = document.querySelectorAll('input[name="otp-onb-usertype"]');

    function populateOnboardingDepartments(userType) {
      if (!onbDeptSelect) return;
      const isStudent = userType === 'นักศึกษา';
      const list = window.CRA_CONFIG.getDepartmentsByUserType(userType);

      if (onbDeptLabel) {
        onbDeptLabel.textContent = isStudent ? 'คณะ *' : 'สังกัด *';
      }
      if (onbTypeBadge) {
        onbTypeBadge.textContent = isStudent ? 'นักศึกษา' : 'อาจารย์/บุคลากร';
      }

      onbDeptSelect.innerHTML = '';
      const placeholder = document.createElement('option');
      placeholder.value = '';
      placeholder.textContent = isStudent ? '-- เลือกคณะ --' : '-- เลือกสังกัด --';
      onbDeptSelect.appendChild(placeholder);

      list.forEach(function (dept) {
        const opt = document.createElement('option');
        opt.value = dept;
        opt.textContent = dept;
        onbDeptSelect.appendChild(opt);
      });
    }

    function getSelectedOnboardingUserType() {
      const checked = document.querySelector('input[name="otp-onb-usertype"]:checked');
      return checked ? checked.value : 'อาจารย์/บุคลากร';
    }

    function setOnboardingUserType(userType) {
      const normalized = userType === 'นักศึกษา' ? 'นักศึกษา' : 'อาจารย์/บุคลากร';
      onbTypeRadios.forEach(function (radio) {
        radio.checked = (radio.value === normalized);
      });
      populateOnboardingDepartments(normalized);
    }

    onbTypeRadios.forEach(function (radio) {
      radio.addEventListener('change', function () {
        if (radio.checked) {
          populateOnboardingDepartments(radio.value);
        }
      });
    });

    // ตั้งค่าเริ่มต้นใน Dropdown
    setOnboardingUserType('อาจารย์/บุคลากร');

    // แสดงแผง Demo Mode เมื่อ API_URL ว่าง
    const demoBox = document.getElementById('demo-mode-panel');
    if (demoBox && CRA_API.isDemoMode()) {
      demoBox.classList.remove('hidden');
      demoBox.querySelectorAll('[data-demo-role]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          const role = btn.getAttribute('data-demo-role');
          const res = CRA_API.demoLoginAs(role);
          if (res) {
            window.CRA_UI.showToast('เข้าสู่ระบบโหมดทดลองใช้งานในบทบาท ' + role.toUpperCase(), 'success');
            setTimeout(function () { window.location.href = 'app.html'; }, 350);
          }
        });
      });
    }

    const stepEmailEl = document.getElementById('otp-step-email');
    const stepVerifyEl = document.getElementById('otp-step-verify');
    const emailInput = document.getElementById('otp-email-input');
    const emailHint = document.getElementById('otp-email-hint');
    const sentEmailDisplay = document.getElementById('otp-sent-email-display');
    const demoOtpHint = document.getElementById('otp-demo-code-hint');
    const otpBoxes = Array.from(document.querySelectorAll('.otp-digit-box'));
    const btnSendOtp = document.getElementById('btn-send-otp');
    const btnVerifyOtp = document.getElementById('btn-verify-otp');
    const btnResendOtp = document.getElementById('btn-resend-otp');
    const btnChangeEmail = document.getElementById('btn-change-email');

    const statusBanner = document.getElementById('auth-status-banner');
    const statusBannerText = document.getElementById('auth-status-banner-text');
    function showAuthBanner(msg) {
      if (statusBanner && statusBannerText) {
        statusBannerText.textContent = msg;
        statusBanner.classList.remove('hidden');
      }
    }
    function hideAuthBanner() {
      if (statusBanner) statusBanner.classList.add('hidden');
    }

    // ปุ่มลัดเติมโดเมนอีเมลองค์กร 1 คลิก
    document.querySelectorAll('[data-domain-chip]').forEach(function (chip) {
      chip.addEventListener('click', function () {
        if (!emailInput) return;
        const domain = chip.getAttribute('data-domain-chip');
        const currentVal = emailInput.value.trim();
        const localPart = currentVal.indexOf('@') > -1 ? currentVal.split('@')[0] : currentVal;
        emailInput.value = (localPart || '') + domain;
        emailInput.focus();
        if (!localPart) {
          emailInput.setSelectionRange(0, 0);
        }
        validateEmailVisual();
      });
    });

    function validateEmailVisual() {
      if (!emailInput || !emailHint) return;
      const val = emailInput.value.trim();
      if (!val) {
        emailHint.classList.add('hidden');
        return;
      }
      if (window.CRA_UI.isAllowedEmail(val)) {
        emailHint.textContent = '✓ อีเมลองค์กรถูกต้อง พร้อมรับรหัส OTP';
        emailHint.className = 'text-sm font-medium text-emerald-600 dark:text-emerald-400 mt-2';
      } else {
        emailHint.textContent = 'กรุณาใช้อีเมล @cra.ac.th, @edu.cra.ac.th หรือ @pccms.ac.th เท่านั้น';
        emailHint.className = 'text-sm font-medium text-amber-600 dark:text-amber-400 mt-2';
      }
    }

    if (emailInput) {
      emailInput.addEventListener('input', validateEmailVisual);
    }

    function startResendCountdown(seconds) {
      if (!btnResendOtp) return;
      if (resendTimerId) clearInterval(resendTimerId);
      let remaining = seconds || 45;
      btnResendOtp.disabled = true;
      btnResendOtp.textContent = 'ขอรหัสใหม่ได้ใน ' + remaining + ' วิ';
      resendTimerId = setInterval(function () {
        remaining--;
        if (remaining <= 0) {
          clearInterval(resendTimerId);
          resendTimerId = null;
          btnResendOtp.disabled = false;
          btnResendOtp.textContent = 'ส่งรหัส OTP อีกครั้ง';
        } else {
          btnResendOtp.textContent = 'ขอรหัสใหม่ได้ใน ' + remaining + ' วิ';
        }
      }, 1000);
    }

    function getOtpCode() {
      return otpBoxes.map(function (b) { return b.value.trim(); }).join('');
    }

    function clearOtpBoxes() {
      otpBoxes.forEach(function (b) { b.value = ''; });
    }

    // ควบคุมกล่องกรอก OTP 6 หลัก
    otpBoxes.forEach(function (box, idx) {
      box.addEventListener('input', function () {
        const digits = box.value.replace(/\D/g, '');
        if (digits.length > 1) {
          digits.slice(0, 6).split('').forEach(function (ch, offset) {
            if (otpBoxes[idx + offset]) otpBoxes[idx + offset].value = ch;
          });
          const nextIdx = Math.min(idx + digits.length, otpBoxes.length - 1);
          otpBoxes[nextIdx].focus();
        } else {
          box.value = digits;
          if (digits && idx < otpBoxes.length - 1) {
            otpBoxes[idx + 1].focus();
          }
        }
        if (getOtpCode().length === 6) {
          submitOtpVerification();
        }
      });

      box.addEventListener('keydown', function (e) {
        if (e.key === 'Backspace' && !box.value && idx > 0) {
          otpBoxes[idx - 1].focus();
        }
      });

      box.addEventListener('paste', function (e) {
        e.preventDefault();
        const pasted = (e.clipboardData || window.clipboardData).getData('text').replace(/\D/g, '').slice(0, 6);
        if (!pasted) return;
        pasted.split('').forEach(function (ch, i) {
          if (otpBoxes[i]) otpBoxes[i].value = ch;
        });
        const focusIdx = Math.min(pasted.length, otpBoxes.length - 1);
        otpBoxes[focusIdx].focus();
        if (pasted.length === 6) {
          submitOtpVerification();
        }
      });
    });

    // ขั้นตอนที่ 1: ส่งคำขอรับรหัส OTP
    async function triggerSendOtp() {
      hideAuthBanner();
      const email = emailInput ? emailInput.value.trim().toLowerCase() : '';
      if (!window.CRA_UI.isAllowedEmail(email)) {
        window.CRA_UI.showToast('กรุณากรอกอีเมลองค์กร (@cra.ac.th, @edu.cra.ac.th, @pccms.ac.th)', 'warning');
        if (emailInput) emailInput.focus();
        return;
      }

      if (btnSendOtp) {
        btnSendOtp.disabled = true;
        btnSendOtp.innerHTML = '<span>กำลังส่งรหัส OTP เข้าเมล...</span>';
      }

      const res = await CRA_API.requestEmailOtp(email);

      if (btnSendOtp) {
        btnSendOtp.disabled = false;
        btnSendOtp.innerHTML = '<span>ส่งรหัส OTP 6 หลักทางอีเมล</span><svg class="ms-arrow w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>';
      }

      if (!res.success) {
        showAuthBanner(res.error || 'ส่งรหัส OTP ไม่สำเร็จ');
        window.CRA_UI.showToast(res.error || 'ส่งรหัส OTP ไม่สำเร็จ', 'error');
        return;
      }

      currentOtpEmail = email;
      if (sentEmailDisplay) sentEmailDisplay.textContent = email;
      if (demoOtpHint) {
        if (res.demoOtpCode) {
          demoOtpHint.textContent = 'Demo Mode: รหัส OTP ทดลองคือ ' + res.demoOtpCode;
          demoOtpHint.classList.remove('hidden');
        } else {
          demoOtpHint.classList.add('hidden');
        }
      }

      if (stepEmailEl) stepEmailEl.classList.add('hidden');
      if (stepVerifyEl) stepVerifyEl.classList.remove('hidden');
      clearOtpBoxes();
      if (otpBoxes[0]) otpBoxes[0].focus();
      startResendCountdown(res.cooldownSeconds || 45);
      window.CRA_UI.showToast(res.message || 'ส่งรหัส OTP 6 หลักไปยังอีเมลของคุณแล้ว', 'success');
    }

    const formRequestOtp = document.getElementById('otp-request-form');
    if (formRequestOtp) {
      formRequestOtp.addEventListener('submit', function (e) {
        e.preventDefault();
        triggerSendOtp();
      });
    }

    if (btnResendOtp) {
      btnResendOtp.addEventListener('click', triggerSendOtp);
    }

    if (btnChangeEmail) {
      btnChangeEmail.addEventListener('click', function () {
        if (stepVerifyEl) stepVerifyEl.classList.add('hidden');
        if (stepEmailEl) stepEmailEl.classList.remove('hidden');
        clearOtpBoxes();
        hideAuthBanner();
        if (emailInput) emailInput.focus();
      });
    }

    // ขั้นตอนที่ 2: ตรวจสอบรหัส OTP
    let isVerifyingOtp = false;
    async function submitOtpVerification() {
      if (isVerifyingOtp) return;
      const code = getOtpCode();
      if (code.length !== 6) {
        window.CRA_UI.showToast('กรุณากรอกรหัส OTP ให้ครบ 6 หลัก', 'warning');
        return;
      }

      isVerifyingOtp = true;
      hideAuthBanner();
      if (btnVerifyOtp) {
        btnVerifyOtp.disabled = true;
        btnVerifyOtp.textContent = 'กำลังตรวจสอบรหัส...';
      }

      const res = await CRA_API.verifyEmailOtp(currentOtpEmail, code);

      isVerifyingOtp = false;
      if (btnVerifyOtp) {
        btnVerifyOtp.disabled = false;
        btnVerifyOtp.textContent = 'ยืนยันรหัส OTP และเข้าสู่ระบบ';
      }

      if (!res.success) {
        showAuthBanner(res.error || 'รหัส OTP ไม่ถูกต้อง');
        window.CRA_UI.showToast(res.error || 'รหัส OTP ไม่ถูกต้อง', 'error');
        clearOtpBoxes();
        if (otpBoxes[0]) otpBoxes[0].focus();
        return;
      }

      if (res.needsOnboarding) {
        pendingOnboardingToken = res.onboardingToken || '';
        const emailDisplay = document.getElementById('otp-onb-email-display');
        if (emailDisplay) emailDisplay.textContent = currentOtpEmail;

        const defaultType = currentOtpEmail.endsWith('@cra.ac.th') ? 'อาจารย์/บุคลากร' : 'นักศึกษา';
        setOnboardingUserType(defaultType);

        const onboardingModal = document.getElementById('otp-onboarding-modal');
        if (onboardingModal) onboardingModal.classList.remove('hidden');
        const nameInput = document.getElementById('otp-onb-fullname');
        if (nameInput) setTimeout(function () { nameInput.focus(); }, 100);
        return;
      }

      CRA_API.saveSession(res.token, res.user);
      window.CRA_UI.showToast('ยินดีต้อนรับ คุณ' + res.user.FirstName + ' ' + res.user.LastName, 'success');
      setTimeout(function () { window.location.href = 'app.html'; }, 350);
    }

    const formVerifyOtp = document.getElementById('otp-verify-form');
    if (formVerifyOtp) {
      formVerifyOtp.addEventListener('submit', function (e) {
        e.preventDefault();
        submitOtpVerification();
      });
    }

    // จัดการ Modals
    const onboardingModal = document.getElementById('otp-onboarding-modal');
    const staffModal = document.getElementById('staff-login-modal');
    const pdpaModal = document.getElementById('pdpa-modal');

    document.querySelectorAll('[data-close-onboarding]').forEach(function (b) {
      b.addEventListener('click', function () { if (onboardingModal) onboardingModal.classList.add('hidden'); });
    });
    document.querySelectorAll('[data-close-staff-modal]').forEach(function (b) {
      b.addEventListener('click', function () { if (staffModal) staffModal.classList.add('hidden'); });
    });
    document.querySelectorAll('[data-open-pdpa]').forEach(function (b) {
      b.addEventListener('click', function () { if (pdpaModal) pdpaModal.classList.remove('hidden'); });
    });
    document.querySelectorAll('[data-close-pdpa]').forEach(function (b) {
      b.addEventListener('click', function () { if (pdpaModal) pdpaModal.classList.add('hidden'); });
    });

    const acceptPdpaBtn = document.getElementById('btn-accept-pdpa-modal');
    if (acceptPdpaBtn) {
      acceptPdpaBtn.addEventListener('click', function () {
        const cb = document.getElementById('otp-onb-pdpa');
        if (cb) cb.checked = true;
        if (pdpaModal) pdpaModal.classList.add('hidden');
        window.CRA_UI.showToast('บันทึกความยินยอมตามนโยบาย PDPA เรียบร้อยแล้ว', 'info');
      });
    }

    const openStaffBtn = document.getElementById('btn-open-staff-login');
    if (openStaffBtn && staffModal) {
      openStaffBtn.addEventListener('click', function () { staffModal.classList.remove('hidden'); });
    }

    const clearBtn = document.getElementById('btn-clear-session');
    if (clearBtn) {
      clearBtn.addEventListener('click', function () {
        CRA_API.clearSession();
        sessionStorage.clear();
        window.CRA_UI.showToast('ล้างข้อมูลเซสชันเรียบร้อยแล้ว', 'info');
      });
    }

    // ขั้นตอนที่ 3 (เฉพาะผู้ใช้ใหม่ครั้งแรก): บันทึกชื่อ-สถานะ-คณะ/สังกัด-PDPA
    const onbForm = document.getElementById('otp-onboarding-form');
    if (onbForm) {
      onbForm.addEventListener('submit', async function (e) {
        e.preventDefault();
        const submitBtn = document.getElementById('btn-otp-onboarding-submit');
        const pdpaAccepted = document.getElementById('otp-onb-pdpa').checked;
        if (!pdpaAccepted) {
          window.CRA_UI.showToast('กรุณากดยอมรับนโยบายคุ้มครองข้อมูลส่วนบุคคล (PDPA)', 'warning');
          return;
        }

        submitBtn.disabled = true;
        submitBtn.textContent = 'กำลังบันทึกข้อมูล...';

        const res = await CRA_API.completeOtpOnboarding({
          onboardingToken: pendingOnboardingToken,
          userType: getSelectedOnboardingUserType(),
          fullName: document.getElementById('otp-onb-fullname').value.trim(),
          department: document.getElementById('otp-onb-department').value,
          phone: document.getElementById('otp-onb-phone').value.trim(),
          pdpaAccepted: pdpaAccepted
        });

        submitBtn.disabled = false;
        submitBtn.textContent = 'บันทึกและเริ่มใช้งานทันที';

        if (!res.success) {
          window.CRA_UI.showToast(res.error || 'บันทึกข้อมูลไม่สำเร็จ', 'error');
          return;
        }

        if (onboardingModal) onboardingModal.classList.add('hidden');

        if (res.pendingApproval) {
          showAuthBanner(res.message);
          window.CRA_UI.showToast('ยืนยันอีเมลสำเร็จ อยู่ระหว่างรอหัวหน้างานอนุมัติ', 'success');
          return;
        }

        CRA_API.saveSession(res.token, res.user);
        window.CRA_UI.showToast(res.message || 'เข้าสู่ระบบสำเร็จ', 'success');
        setTimeout(function () { window.location.href = 'app.html'; }, 350);
      });
    }

    // ส่งฟอร์มเข้าสู่ระบบสำรองสำหรับเจ้าหน้าที่ (Modal)
    const formLogin = document.getElementById('login-form');
    if (formLogin) {
      formLogin.addEventListener('submit', async function (e) {
        e.preventDefault();
        const email = document.getElementById('login-email').value.trim();
        const password = document.getElementById('login-password').value;
        const submitBtn = document.getElementById('btn-login-submit');

        submitBtn.disabled = true;
        submitBtn.textContent = 'กำลังตรวจสอบข้อมูล...';

        const res = await CRA_API.login(email, password);
        submitBtn.disabled = false;
        submitBtn.textContent = 'เข้าสู่ระบบ';

        if (!res.success) {
          window.CRA_UI.showToast(res.error || 'เข้าสู่ระบบไม่สำเร็จ', 'error');
          return;
        }

        CRA_API.saveSession(res.token, res.user);
        window.CRA_UI.showToast('ยินดีต้อนรับ คุณ' + res.user.FirstName + ' ' + res.user.LastName, 'success');
        setTimeout(function () { window.location.href = 'app.html'; }, 400);
      });
    }
  }

  // ==========================================================================
  // 5. ลอจิกหน้าแบบประเมินความพึงพอใจแบบไม่ระบุตัวตน (survey.html)
  // ==========================================================================
  async function initSurveyPage() {
    let token = window.CRA_UI.getQueryParam('token');
    const stateLoading = document.getElementById('survey-state-loading');
    const stateError = document.getElementById('survey-state-error');
    const stateErrorMsg = document.getElementById('survey-error-message');
    const stateDone = document.getElementById('survey-state-done');
    const stateForm = document.getElementById('survey-state-form');

    function showOnly(el) {
      [stateLoading, stateError, stateDone, stateForm].forEach(function (node) {
        if (node) node.classList.add('hidden');
      });
      if (el) el.classList.remove('hidden');
    }

    if (!token && CRA_API.isDemoMode()) {
      token = 'demo-survey-token-01';
      const demoNotice = document.getElementById('survey-demo-notice');
      if (demoNotice) demoNotice.classList.remove('hidden');
    }

    if (!token) {
      if (stateErrorMsg) stateErrorMsg.textContent = 'ไม่พบรหัสอ้างอิงแบบประเมิน (Token) กรุณาเปิดจากลิงก์ที่ได้รับในอีเมลส่งมอบผลงาน';
      showOnly(stateError);
      return;
    }

    showOnly(stateLoading);
    const res = await CRA_API.getSurveyInfo(token);

    if (!res.success || !res.survey) {
      if (stateErrorMsg) stateErrorMsg.textContent = res.error || 'ลิงก์แบบประเมินไม่ถูกต้องหรือหมดอายุแล้ว';
      showOnly(stateError);
      return;
    }

    const info = res.survey;
    if (info.alreadyDone) {
      const doneTitle = document.getElementById('survey-done-title');
      const doneDesc = document.getElementById('survey-done-desc');
      if (doneTitle) doneTitle.textContent = 'ท่านได้ทำแบบประเมินรายการนี้เรียบร้อยแล้ว';
      if (doneDesc) doneDesc.textContent = 'ขอบพระคุณที่ร่วมให้ข้อเสนอแนะสำหรับรหัสคำขอ ' + info.reqId + ' ข้อมูลของท่านถูกบันทึกเป็นความลับในเชิงสถิติเรียบร้อยแล้ว';
      showOnly(stateDone);
      return;
    }

    document.getElementById('survey-req-id').textContent = info.reqId;
    document.getElementById('survey-project-name').textContent = info.projectName;
    document.getElementById('survey-services').textContent = info.servicesList || '-';
    showOnly(stateForm);

    const ratingLabels = {
      1: '1 - ควรปรับปรุงอย่างยิ่ง',
      2: '2 - ควรปรับปรุง',
      3: '3 - ปานกลาง',
      4: '4 - พึงพอใจมาก',
      5: '5 - พึงพอใจมากที่สุด'
    };
    const scores = { scoreSpeed: 0, scoreQuality: 0, scoreService: 0, scoreOverall: 0 };

    document.querySelectorAll('[data-rating-group]').forEach(function (group) {
      const key = group.getAttribute('data-rating-group');
      const labelEl = group.querySelector('[data-rating-label]');
      const buttons = group.querySelectorAll('.star-btn');

      buttons.forEach(function (btn) {
        btn.addEventListener('click', function () {
          const val = Number(btn.getAttribute('data-value'));
          scores[key] = val;
          buttons.forEach(function (b) {
            const bVal = Number(b.getAttribute('data-value'));
            b.classList.toggle('active', bVal <= val);
          });
          if (labelEl) {
            labelEl.textContent = ratingLabels[val];
            labelEl.className = 'text-xs font-semibold text-amber-600 dark:text-amber-400';
          }
        });
      });
    });

    const surveyForm = document.getElementById('anonymous-survey-form');
    if (surveyForm) {
      surveyForm.addEventListener('submit', async function (e) {
        e.preventDefault();
        if (!scores.scoreSpeed || !scores.scoreQuality || !scores.scoreService || !scores.scoreOverall) {
          window.CRA_UI.showToast('กรุณาเลือกคะแนนดาวให้ครบทั้ง 4 หัวข้อก่อนส่งแบบประเมิน', 'warning');
          return;
        }

        const submitBtn = document.getElementById('btn-survey-submit');
        const comment = document.getElementById('survey-comment').value.trim();

        submitBtn.disabled = true;
        submitBtn.textContent = 'กำลังบันทึกแบบประเมิน...';

        const submitRes = await CRA_API.submitSurvey({
          token: token,
          scoreSpeed: scores.scoreSpeed,
          scoreQuality: scores.scoreQuality,
          scoreService: scores.scoreService,
          scoreOverall: scores.scoreOverall,
          comment: comment
        });

        submitBtn.disabled = false;
        submitBtn.textContent = 'ส่งแบบประเมินความพึงพอใจ';

        if (!submitRes.success) {
          window.CRA_UI.showToast(submitRes.error || 'เกิดข้อผิดพลาดในการบันทึกแบบประเมิน', 'error');
          return;
        }

        window.CRA_UI.showToast('ส่งแบบประเมินความพึงพอใจเรียบร้อยแล้ว ขอบพระคุณครับ', 'success');
        showOnly(stateDone);
      });
    }
  }

  document.addEventListener('DOMContentLoaded', function () {
    const page = document.body.getAttribute('data-page');
    if (page === 'auth') initAuthPage();
    if (page === 'survey') initSurveyPage();

    document.querySelectorAll('[data-toggle-theme]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        window.CRA_UI.toggleTheme();
      });
    });

    if (window.lucide && typeof window.lucide.createIcons === 'function') {
      window.lucide.createIcons();
    }
  });
})(window);
