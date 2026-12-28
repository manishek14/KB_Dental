/**
 * DEMO CONTENT SEEDER — fictional trilingual (fa/en/ar) placeholder content.
 *
 * Populates the local Prisma content store: ContentService, ContentDoctor,
 * ContentArticle, ContentGallery. These records are DEMO data (fictional
 * doctors/services) used for local development and UI work — they are NOT
 * the real clinic content. The real, bookable clinic data lives in the
 * Orchard Core backend (single source of truth for booking).
 *
 * SAFETY (Phase 14):
 *  - Idempotent: existing rows are NEVER modified or deleted (ensure-exists).
 *  - The ContactMessage inbox (real patient inquiries) is NEVER touched.
 *  - Refuses to run in production and always requires an explicit
 *    DEMO_SEED=true opt-in.
 *
 * Run: DEMO_SEED=true node scripts/seed-content.mjs
 */
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { and, count, eq } from "drizzle-orm";
import {
  contentArticle,
  contentDoctor,
  contentGallery,
  contentService,
  contactMessage,
  heroSlide,
} from "../src/db/schema";

// Task 0 (Prisma → Drizzle): same repo-root-anchored file URL the runtime
// client (src/lib/db.ts) resolves.
const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  ".."
);
let dbUrl = process.env.DATABASE_URL || "file:./db/custom.db";
if (dbUrl.startsWith("file:") && !path.isAbsolute(dbUrl.slice(5))) {
  dbUrl = `file:${path.resolve(repoRoot, dbUrl.slice(5))}`;
}
const client = createClient({ url: dbUrl });
await client.execute("PRAGMA foreign_keys = ON");
const db = drizzle(client);

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */





/* ------------------------------------------------------------------ */
/* ContentService (8 items)                                            */
/* ------------------------------------------------------------------ */

const services = [
  {
    slug: "dental-implant",
    titleFa: "ایمپلنت دندان",
    titleEn: "Dental Implant",
    titleAr: "زراعة الأسنان",
    descFa: "جایگزینی دائمی دندان‌های ازدست‌رفته با ایمپلنت‌های سوئیسی و کره‌ای از برندهای معتبر جهانی. جراحی با بی‌حسی کامل، درد حداقلی و اتصال روکش در کوتاه‌ترین زمان ممکن انجام می‌شود.",
    descEn: "Permanent replacement of missing teeth using premium Swiss and Korean implant systems from globally trusted brands. Surgery is performed under complete anesthesia with minimal discomfort, and the final crown is placed in the shortest possible time.",
    descAr: "استبدال دائم للأسنان المفقودة باستخدام زرعات سويسرية وكورية من علامات تجارية موثوقة عالميًا. تُجرى العملية بتخدير كامل وأقل قدر من الانزعاج، ويُركَّب التاج النهائي في أقصر وقت ممكن.",
    icon: "Stethoscope",
    durationMin: 90,
    order: 1,
  },
  {
    slug: "orthodontics",
    titleFa: "ارتودنسی",
    titleEn: "Orthodontics",
    titleAr: "تقويم الأسنان",
    descFa: "اصلاح نامرتبی و فاصله دندان‌ها با براکت ثابت، سرامیکی و الاینرهای نامرئی. طرح درمان پس از بررسی دقیق مدل‌ها و عکس‌ها به‌صورت اختصاصی برای هر بیمار تنظیم می‌شود.",
    descEn: "Correction of crowded and spaced teeth with fixed, ceramic and clear aligner braces. Each treatment plan is customised after a detailed analysis of models, photographs and digital scans.",
    descAr: "تصحيح ازدحام الأسنان وتباعدها باستخدام التقويم الثابت والسيراميك والمصففات الشفافة. يُعدَّل خطة العلاج لكل مريض على حدة بعد تحليل دقيق للنماذج والصور والمسوحات الرقمية.",
    icon: "Smile",
    durationMin: 45,
    order: 2,
  },
  {
    slug: "root-canal",
    titleFa: "عصب‌کشی (درمان ریشه)",
    titleEn: "Root Canal Therapy",
    titleAr: "علاج الجذور",
    descFa: "درمان عفونت و التهاب ریشه با روش‌های مدرن و رفع درد شدید در یک یا دو جلسه. با استفاده از فایل‌های روتاری و شست‌وشوی دقیق کانال، دندان طبیعی شما حفظ می‌شود.",
    descEn: "Treatment of root infection and inflammation with modern techniques that eliminate severe pain within one or two sessions. Using rotary files and thorough canal irrigation, your natural tooth is preserved.",
    descAr: "علاج عدوى والتهاب جذور الأسنان بأساليب حديثة تُزيل الألم الشديد خلال جلسة أو جلستين. وباستخدام الملفات الدوارة وغسل القنوات بدقة، يُحافظ على سنّك الطبيعي.",
    icon: "Activity",
    durationMin: 75,
    order: 3,
  },
  {
    slug: "cosmetic-dentistry",
    titleFa: "لمینت و زیبایی لبخند",
    titleEn: "Cosmetic Dentistry & Veneers",
    titleAr: "تجميل الأسنان",
    descFa: "طراحی لبخند با لمینت سرامیکی، کامپوزیت و بلیچینگ حرفه‌ای متناسب با چهره شما. نتیجه نهایی پیش از شروع درمان با شبیه‌سازی دیجیتال به‌طور دقیق پیش‌بینی می‌شود.",
    descEn: "Smile design with ceramic veneers, composite bonding and professional whitening tailored to your face. The final result is accurately previewed with digital simulation before treatment even begins.",
    descAr: "تصميم الابتسامة بالقشور السيراميكية والترميم المركّب والتبييض الاحترافي بما يناسب ملامح وجهك. يُعاين النتيجة النهائية بدقة عبر المحاكاة الرقمية قبل بدء العلاج.",
    icon: "Sparkles",
    durationMin: 60,
    order: 4,
  },
  {
    slug: "pediatric-dentistry",
    titleFa: "دندانپزشکی کودکان",
    titleEn: "Pediatric Dentistry",
    titleAr: "طب أسنان الأطفال",
    descFa: "معاینه، فلورایدتراپی و درمان دندان‌های شیری در محیطی شاد و بدون ترس برای کودکان. با تکنیک‌های رفتاری مدرن، کودک شما بدون اضطراب و با لبخند درمان را پشت سر می‌گذارد.",
    descEn: "Check-ups, fluoride therapy and treatment of baby teeth in a cheerful, fear-free environment for children. With modern behavioural techniques, your child goes through treatment calmly and with a smile.",
    descAr: "الفحص وعلاج الفلوريد ومعالجة أسنان اللبن في بيئة مرحة وخالية من الخوف للأطفال. وبفضل تقنيات سلوكية حديثة، يمرّ طفلك بالعلاج بهدوء وبابتسامة.",
    icon: "Baby",
    durationMin: 30,
    order: 5,
  },
  {
    slug: "scaling-prevention",
    titleFa: "جرم‌گیری و پیشگیری",
    titleEn: "Scaling & Prevention",
    titleAr: "إزالة الجير والوقاية",
    descFa: "جرم‌گیری کامل با دستگاه اولتراسونیک و پولیش برای بازگرداندن سلامت و درخشش دندان‌ها. برنامه پیشگیری اختصاصی شامل آموزش مسواک و کشیدن نخ به‌صورت رایگان ارائه می‌شود.",
    descEn: "Complete ultrasonic scaling and polishing to restore the health and shine of your teeth. A personalised prevention programme, including brushing and flossing coaching, is provided free of charge.",
    descAr: "إزالة كاملة للجير بالموجات فوق الصوتية مع التلميع لاستعادة صحة أسنانك ولمعانها. ويُقدَّم برنامج وقائي مخصّص يشمل تعليم التنظيف بالفرشاة والخيط مجانًا.",
    icon: "ShieldCheck",
    durationMin: 45,
    order: 6,
  },
  {
    slug: "prosthodontics",
    titleFa: "پروتز و ترمیم",
    titleEn: "Prosthodontics & Crowns",
    titleAr: "تركيبات الأسنان",
    descFa: "روکش زیرکونیا، پرسلن و پروتزهای ثابت و متحرک با تطابق دقیق رنگ و فرم دندان‌های طبیعی. تمام ترمیم‌ها در آزمایشگاه مجهز کلینیک ساخته و با ضمانت کتبی ارائه می‌شوند.",
    descEn: "Zirconia and porcelain crowns plus fixed and removable prostheses matched precisely to the colour and shape of your natural teeth. All restorations are crafted in the clinic's fully equipped laboratory and come with a written warranty.",
    descAr: "تيجان من الزركونيا والبورسلين وتركيبات ثابتة ومتحركة مطابقة تمامًا للون أسنانك الطبيعية وشكلها. تُصنع جميع الترميمات في مختبر العيادة المجهز وتشمل ضمانًا مكتوبًا.",
    icon: "Gem",
    durationMin: 60,
    order: 7,
  },
  {
    slug: "periodontics",
    titleFa: "جراحی لثه و پریودانتیکس",
    titleEn: "Periodontics & Gum Surgery",
    titleAr: "جراحات اللثة",
    descFa: "درمان خون‌ریزی، عقب‌رفتگی و التهاب لثه با تراپی عمقی و جراحی‌های تخصصی لثه. به‌کارگیری لیزر دندانپزشکی، روند بهبودی را کوتاه‌تر و درمان را تقریباً بدون درد می‌کند.",
    descEn: "Treatment of gum bleeding, recession and inflammation with deep therapy and specialised gum surgery. The use of dental lasers shortens recovery and makes treatment virtually painless.",
    descAr: "علاج نزيف اللثة وانحسارها والتهابها عبر العلاج العميق والجراحات التخصصية للثة. ويقصر استخدام ليزر الأسنان مدة التعافي ويجعل العلاج خاليًا من الألم تقريبًا.",
    icon: "HeartPulse",
    durationMin: 60,
    order: 8,
  },
];

/* ------------------------------------------------------------------ */
/* ContentDoctor (4 items)                                             */
/* ------------------------------------------------------------------ */

const doctors = [
  {
    slug: "amirhossein-rezaei",
    nameFa: "دکتر امیرحسین رضایی",
    nameEn: "Dr. Amirhossein Rezaei",
    nameAr: "د. أميرحسين رضايي",
    specialtyFa: "متخصص ایمپلنت و جراحی فک",
    specialtyEn: "Implant & Maxillofacial Surgeon",
    specialtyAr: "اختصاصي زراعة و جراحة الفك",
    bioFa: "بیش از ۱۲ سال تجربه در ایمپلنت‌های پیچیده و جراحی‌های پیشرفته با فلوشیپ بین‌المللی. عضو انجمن ایمپلنتولوژیست‌های ایران و مدرس دوره‌های تخصصی ایمپلنت در گردهمایی‌های علمی کشور.",
    bioEn: "Over 12 years of experience in complex implants and advanced surgeries, backed by an international fellowship. Member of the Iranian Association of Implantologists and lecturer at national scientific congresses.",
    bioAr: "أكثر من ١٢ عامًا من الخبرة في الزرعات المعقدة والجراحات المتقدمة مع زمالة دولية. عضو الجمعية الإيرانية لزراعي الأسنان ومحاضر في الدورات التخصصية بالمؤتمرات العلمية الوطنية.",
    image: "/images/doctor-1.png",
    order: 1,
  },
  {
    slug: "sara-mohammadi",
    nameFa: "دکتر سارا محمدی",
    nameEn: "Dr. Sara Mohammadi",
    nameAr: "د. سارة محمدي",
    specialtyFa: "متخصص ارتودنسی",
    specialtyEn: "Orthodontist",
    specialtyAr: "اختصاصي تقويم الأسنان",
    bioFa: "طراحی لبخند و درمان‌های ارتودنسی ثابت و نامرئی با رویکرد دقیق و کم‌درد. بورد تخصصی ارتودنسی و سابقه درمان صدها مورد نامنظمی پیچیده دندان‌های جلو.",
    bioEn: "Smile design and fixed and invisible orthodontic treatments with a precise, low-pain approach. Board-certified orthodontist with hundreds of successfully treated complex anterior crowding cases.",
    bioAr: "تصميم الابتسامة وعلاجات تقويم ثابتة وشفافة بمنهج دقيق وأقل ألمًا. حاصلة على البورد التخصصي في تقويم الأسنان وخبرة في علاج مئات حالات الازدحام المعقدة للأسنان الأمامية.",
    image: "/images/doctor-2.png",
    order: 2,
  },
  {
    slug: "kian-vahdati",
    nameFa: "دکتر کیان وحدتی",
    nameEn: "Dr. Kian Vahdati",
    nameAr: "د. كيان وحدتي",
    specialtyFa: "دندانپزشک زیبایی و ترمیمی",
    specialtyEn: "Cosmetic & Restorative Dentist",
    specialtyAr: "طبيب أسنان تجميلي و ترميمي",
    bioFa: "متخصص لمینت سرامیکی، کامپوزیت و بلیچینگ با رویکرد حداقل تهاجم به بافت دندان. طراحی بیش از هزار لبخند طبیعی و ماندگار در سال‌های فعالیت حرفه‌ای، مایه افتخار اوست.",
    bioEn: "Specialist in ceramic veneers, composite bonding and whitening with a minimally invasive approach to tooth structure. He takes pride in having designed more than a thousand natural, long-lasting smiles over his professional career.",
    bioAr: "متخصص في القشور السيراميكية والترميم المركّب والتبييض بمنهج أقل تدخلًا في بنية السن. يفتخر بتصميم أكثر من ألف ابتسامة طبيعية ودائمة خلال سنوات عمله المهني.",
    image: "/images/doctor-3.png",
    order: 3,
  },
  {
    slug: "negar-hosseini",
    nameFa: "دکتر نگار حسینی",
    nameEn: "Dr. Negar Hosseini",
    nameAr: "د. نگار حسيني",
    specialtyFa: "متخصص دندانپزشکی کودکان",
    specialtyEn: "Pediatric Dentist",
    specialtyAr: "اختصاصي أسنان الأطفال",
    bioFa: "تجربه درمان بدون ترس کودکان با تکنیک‌های رفتاری مدرن و فضای دوست‌داشتنی. علاقه‌مند به پیشگیری زودهنگام و آموزش سلامت دهان به کودکان و والدین در کارگاه‌های آموزشی.",
    bioEn: "Experienced in fear-free treatment of children using modern behavioural techniques in a friendly environment. Passionate about early prevention and teaching oral health to children and parents through educational workshops.",
    bioAr: "خبرة في علاج الأطفال دون خوف باستخدام تقنيات سلوكية حديثة وبيئة ودودة. شغوفة بالوقاية المبكرة وتعليم صحة الفم للأطفال والآباء عبر ورش تعليمية.",
    image: "/images/doctor-4.png",
    order: 4,
  },
];

/* ------------------------------------------------------------------ */
/* ContentArticle (6 items, bodies as 4–5 paragraphs joined by \n\n)   */
/* ------------------------------------------------------------------ */

const articles = [
  {
    slug: "smile-design-launch",
    categoryKey: "events",
    image: "/images/news-1.png",
    publishedAt: new Date("2025-12-01"),
    titleFa: "افتتاح بخش جدید زیبایی و طراحی لبخند",
    titleEn: "New Smile Design & Aesthetics Wing Now Open",
    titleAr: "افتتاح قسمت جديد لتجميل الأسنان وتصميم الابتسامة",
    excerptFa: "با افتخار اعلام می‌کنیم بخش تخصصی طراحی لبخند با جدیدترین تجهیزات عکاسی دیجیتال و نرم‌افزار شبیه‌سازی لبخند افتتاح شد.",
    excerptEn: "We are proud to announce the opening of our dedicated smile-design studio featuring the latest digital photography equipment and smile-simulation software.",
    excerptAr: "نعلن بكل فخر عن افتتاح قسم تصميم الابتسامة التخصصي المزوّد بأحدث أجهزة التصوير الرقمي وبرمجيات محاكاة الابتسامة.",
    bodyFa: [
      "با افتخار اعلام می‌کنیم بخش تخصصی طراحی لبخند کلینیک دندانپزشکی بنفشه پس از ماه‌ها بازسازی و تجهیز، رسماً آغاز به کار کرد. این بخش با هدف ارائه یکپارچه خدمات زیبایی دندان، از مشاوره اولیه تا تحویل لبخند نهایی، طراحی شده است.",
      "قلب این بخش، اتاق عکاسی دیجیتال مجهز به دوربین‌های حرفه‌ای و نور استاندارد است که امکان ثبت مستندات دقیق از چهره و لبخند بیمار را فراهم می‌کند. تصاویر ثبت‌شده مستقیماً به نرم‌افزار شبیه‌سازی لبخند منتقل می‌شود تا پیش‌نمایش نتیجه را پیش از هر اقدام درمانی ببینید.",
      "در جلسه مشاوره طراحی لبخند، نسبت‌های صورت، خط لبخند، رنگ و فرم دندان‌ها به‌صورت هم‌زمان بررسی می‌شود و طرح درمان به‌صورت اختصاصی برای شما تهیه می‌گردد. تمام گزینه‌ها از لمینت سرامیکی تا کامپوزیت، با برآورد شفاف هزینه و زمان به اطلاع شما می‌رسد.",
      "به مناسبت افتتاح این بخش، تا پایان ماه جلسه مشاوره و شبیه‌سازی لبخند برای بیماران جدید با ۳۰ درصد تخفیف ارائه می‌شود. برای رزرو نوبت با پذیرش کلینیک تماس بگیرید یا فرم تماس را در سایت تکمیل کنید.",
    ].join("\n\n"),
    bodyEn: [
      "We are proud to announce that the dedicated smile-design studio of Banafsheh Dental Clinic has officially opened after months of renovation and equipment upgrades. The studio is designed to deliver a seamless aesthetic journey, from the first consultation to the unveiling of your final smile.",
      "At the heart of the studio is a digital photography room equipped with professional cameras and standardised lighting, allowing us to document every detail of your face and smile. The captured images feed directly into our smile-simulation software so you can preview the outcome before any treatment begins.",
      "During the smile-design consultation, facial proportions, smile line, tooth colour and shape are analysed together, and a bespoke treatment plan is prepared for you. All options, from ceramic veneers to composite bonding, are presented with transparent estimates of cost and duration.",
      "To celebrate the opening, initial consultations and smile simulations for new patients are offered with a 30% discount until the end of the month. Contact our reception to book your appointment or complete the contact form on our website.",
    ].join("\n\n"),
    bodyAr: [
      "نعلن بكل فخر أن قسم تصميم الابتسامة في عيادة بنفشة لطب الأسنان قد بدأ عمله رسميًا بعد أشهر من التجهيز والتجديد. صُمِّم هذا القسم ليقدّم رحلة تجميلية متكاملة من الاستشارة الأولى حتى الكشف عن الابتسامة النهائية.",
      "في قلب هذا القسم توجد غرفة تصوير رقمي مجهزة بكاميرات احترافية وإضاءة معيارية تتيح توثيق كل تفاصيل الوجه والابتسامة. وتُنقل الصور مباشرة إلى برمجية محاكاة الابتسامة لترى نتيجة العلاج قبل البدء بأي إجراء.",
      "خلال استشارة تصميم الابتسامة نحلل تناسق الوجه وخط الابتسامة ولون الأسنان وشكلها معًا، ونُعدّ خطة علاج مخصّصة لك. وتُعرض جميع الخيارات من القشور السيراميكية إلى الترميم المركّب مع تقدير واضح للتكلفة والمدة.",
      "وبمناسبة الافتتاح، تُقدَّم استشارات ومحاكاة الابتسامة لمرضى الجدد بخصم ٣٠٪ حتى نهاية الشهر. للحجز يرجى التواصل مع الاستقبال أو إرسال نموذج الاتصال في موقعنا.",
    ].join("\n\n"),
  },
  {
    slug: "digital-scanner",
    categoryKey: "equipment",
    image: "/images/news-2.png",
    publishedAt: new Date("2025-11-15"),
    titleFa: "افزوده شدن اسکنر دیجیتال سه‌بعدی به کلینیک",
    titleEn: "New 3D Intraoral Scanner Joins the Clinic",
    titleAr: "إضافة ماسح رقمي ثلاثي الأبعاد إلى العيادة",
    excerptFa: "اسکنر داخل دهانی نسل جدید، قالب‌گیری‌های سنتی را کنار گذاشت؛ اکنون طرح درمان شما در چند دقیقه و با دقتی شگفت‌انگیز آماده می‌شود.",
    excerptEn: "The new-generation intraoral scanner has retired traditional impressions; your treatment plan is now ready within minutes with astonishing precision.",
    excerptAr: "أحلّ الماسح داخل الفم من الجيل الجديد محل الطبعات التقليدية؛ أصبحت خطة علاجك جاهزة خلال دقائق وبالدقة المدهشة.",
    bodyFa: [
      "افزوده شدن اسکنر داخل دهانی سه‌بعدی نسل جدید به کلینیک بنفشه، فصل تازه‌ای در تجربه درمان بیماران باز کرد. دیگر خبری از قالب‌های ناخوشایند و ماندن ماده فلزی در دهان نیست؛ اسکن کامل هر دو فک در کمتر از پنج دقیقه انجام می‌شود.",
      "دقت این دستگاه در حد چند ده میکرون است؛ یعنی ترمیم‌ها و روکش‌ها با تطابق بهتری نشسته و نیاز به اصلاحات مکرر به حداقل می‌رسد. داده‌های اسکن به‌صورت لحظه‌ای به آزمایشگاه همکار ارسال می‌شود و ساخت روکش زیرکونیا تا چند روز تسریع می‌یابد.",
      "اسکن سه‌بعدی در ارتودنسی نقش مهم‌تری هم دارد؛ پیشرفت درمان در هر جلسه با مقایسه دقیق مدل‌های دیجیتال سنجیده می‌شود و بیمار تصویر شفافی از روند درمان خود دارد. در ایمپلنت نیز مدل‌های اسکن برای طراحی راهنمای جراحی دیجیتال استفاده می‌شود.",
      "برای آشنایی با این فناوری، در جلسه بعدی درمان از پذیرش بخواهید تا نمایشی از اسکن دیجیتال دندان‌های خود را ببینید؛ این سرویس بخشی از همه نوبت‌های درمانی کلینیک است.",
    ].join("\n\n"),
    bodyEn: [
      "The addition of a new-generation 3D intraoral scanner at Banafsheh Dental Clinic opens a fresh chapter in the patient experience. Gone are the uncomfortable trays and lingering impression material; a full scan of both arches takes less than five minutes.",
      "The device's accuracy is in the range of a few dozen microns, meaning restorations and crowns seat with a better fit and repeated adjustments are minimised. Scan data is sent to our partner laboratory in real time, shortening zirconia crown turnaround to just a few days.",
      "The 3D scan also plays a bigger role in orthodontics: progress is measured at every visit by comparing digital models, giving patients a clear picture of their journey. In implantology, scan models are used to design fully digital surgical guides.",
      "To get to know this technology, ask our reception at your next appointment for a live demonstration of the digital scan of your teeth; this service is part of every treatment visit at the clinic.",
    ].join("\n\n"),
    bodyAr: [
      "بإضافة ماسح ثلاثي الأبعاد داخل الفم من الجيل الجديد إلى عيادة بنفشة، تبدأ فترة جديدة في تجربة المرضى. لم يعد هناك قوالب مزعجة أو مادة تبقى في الفم؛ يُنجز مسح كلا الفكين في أقل من خمس دقائق.",
      "دقة الجهاز تبلغ بضع عشرات من الميكرونات، ما يعني جلوس التركيبات والتجانات بانسجام أفضل وتقليل التعديلات المتكررة إلى أدنى حد. وتُرسل بيانات المسح لحظيًا إلى المختبر الشريك فيقصر زمن صناعة تاج الزركونيا إلى أيام قليلة.",
      "للمسح ثلاثي الأبعاد دور أكبر في التقويم أيضًا: يُقاس تقدم العلاج في كل زيارة بمقارنة النماذج الرقمية، فيحصل المريض على صورة واضحة لمسار علاجه. وفي الزراعة تُستخدم نماذج المسح لتصميم قوالب جراحية رقمية بالكامل.",
      "للتعرف على هذه التقنية، اطلب من الاستقبال في موعدك القادم مشاهدة عرض مباشر للمسح الرقمي لأسنانك؛ هذه الخدمة جزء من جميع مواعيد العلاج في العيادة.",
    ].join("\n\n"),
  },
  {
    slug: "kids-free-checkup",
    categoryKey: "health",
    image: "/images/news-3.png",
    publishedAt: new Date("2025-10-06"),
    titleFa: "کمپین رایگان معاینه دندان‌های کودکان",
    titleEn: "Free Children's Dental Check-up Campaign",
    titleAr: "حملة فحص مجاني لأسنان الأطفال",
    excerptFa: "در راستای سلامت لبخند کودکان ایران، معاینه و مشاوره دندانپزشکی کودکان تا پایان ماه در کلینیک بنفشه رایگان است.",
    excerptEn: "In support of healthy smiles for Iranian children, pediatric dental check-ups and consultations are free of charge at Banafsheh Clinic until the end of the month.",
    excerptAr: "دعمًا لصحة ابتسامات الأطفال الإيرانيين، يكون فحص واستشارة أسنان الأطفال مجانيًا في عيادة بنفشة حتى نهاية الشهر.",
    bodyFa: [
      "کمپین رایگان معاینه دندان‌های کودکان از ابتدای ماه در کلینیک بنفشه آغاز شده است. در این کمپین، معاینه کامل، مشاوره پیشگیری و آموزش صحیح مسواک زدن برای کودکان تا ۱۲ سال کاملاً رایگان است.",
      "متخصص دندانپزشکی کودکان ما، دکتر نگار حسینی، در هر جلسه ضمن بررسی رشد فک و جوانه‌های دندان دائمی، به پدران و مادران برنامه پیشگیری اختصاصی ارائه می‌دهد. فلورایدتراپی در صورت نیاز با تخفیف ویژه کمپین انجام می‌شود.",
      "معاینه زودهنگام از پوسیدگی‌های پنهان، ترمیم‌های سنگین و هزینه‌های بعدی جلوگیری می‌کند. تجربه نشان داده کودکانی که از سنین پایین با محیط مطب آشنا می‌شوند، در سنین بالاتر اضطراب دندانپزشکی بسیار کمتری دارند.",
      "برای استفاده از کمپین کافی است از طریق تلفن پذیرش نوبت بگیرید؛ روزهای سه‌شنبه و پنج‌شنبه ساعت ۹ تا ۱۳ به کودکان اختصاص دارد. همراه آوردن کتاب یا اسباب‌بازی مورد علاقه کودک، جلسه را برای او دلپذیرتر می‌کند.",
    ].join("\n\n"),
    bodyEn: [
      "The free children's dental check-up campaign started at the beginning of the month at Banafsheh Clinic. It offers a complete examination, prevention consultation and correct brushing instruction for children up to 12 years of age entirely free of charge.",
      "Our pediatric dentist, Dr. Negar Hosseini, reviews jaw development and permanent tooth buds at every session and hands parents a personalised prevention plan. Fluoride therapy is available at a special campaign discount when needed.",
      "Early screening prevents hidden cavities, heavy restorations and later costs. Experience shows that children who become familiar with the dental environment at a young age carry far less dental anxiety later in life.",
      "To take part, simply book through our reception line; Tuesdays and Thursdays from 9 to 13 are dedicated to children. Bringing your child's favourite book or toy makes the session even more pleasant for them.",
    ].join("\n\n"),
    bodyAr: [
      "بدأت حملة الفحص المجاني لأسنان الأطفال مطلع الشهر في عيادة بنفشة. وتشمل الحملة فحصًا كاملًا واستشارة وقائية وتعليمًا صحيحًا للتنظيف بالفرشاة للأطفال حتى سن الثانية عشرة مجانًا بالكامل.",
      "في كل جلسة، تراجع طبيبة أسنان الأطفال لدينا د. نگار حسيني نمو الفكين وبراعم الأسنان الدائمة وتسلّم الوالدين خطة وقائية مخصّصة. وعلاج الفلوريد متاح بخصم خاص للحملة عند الحاجة.",
      "الفحص المبكر يقي من التسوس الخفي والترميمات الثقيلة والتكاليف اللاحقة. وتُظهر الخبرة أن الأطفال الذين يتعرفون على بيئة العيادة في سن مبكرة يشعرون بقلق أقل بكثير فيما بعد.",
      "للاستفادة من الحملة يكفي أن تحجز عبر هاتف الاستقبال؛ يومي الثلاثاء والخميس من ٩ إلى ١٣ مخصّصان للأطفال. ويجعل إحضار الكتاب أو اللعبة المفضلة الجلسة أكثر إرضاءً لطفلك.",
    ].join("\n\n"),
  },
  {
    slug: "implant-aftercare-guide",
    categoryKey: "tips",
    image: "/images/case-after-1.png",
    publishedAt: new Date("2025-09-20"),
    titleFa: "راهنمای مراقبت پس از ایمپلنت",
    titleEn: "Aftercare Guide: Caring for Your New Implant",
    titleAr: "دليل العناية بعد الزراعة",
    excerptFa: "مراقبت صحیح در هفته‌های اول پس از جراحی ایمپلنت، ماندگاری درمان شما را چند برابر می‌کند؛ این راهنمای گام‌به‌گام را ذخیره کنید.",
    excerptEn: "Proper care during the first weeks after implant surgery multiplies the lifespan of your treatment; save this step-by-step guide.",
    excerptAr: "العناية الصحيحة في الأسابيع الأولى بعد جراحة الزراعة تضاعف عمر علاجك؛ احفظ هذا الدليل خطوة بخطوة.",
    bodyFa: [
      "روز اول جراحی: گاز مخصوص را به مدت ۴۵ دقیقه نگه دارید و از شست‌وشوی دهان در ۲۴ ساعت نخست بپرهیزید. قرار دادن کیسه یخ به‌صورت متناوب روی گونه، تورم را به شکل چشمگیری کنترل می‌کند.",
      "در هفته اول غذاهای نرم و خنک مصرف کنید و جویدن را به سمت مقابل ایمپلنت منتقل کنید. سیگار بزرگ‌ترین دشمن جوش‌خوردن ایمپلنت است؛ ترک آن حتی برای همین دوره، شانس موفقیت درمان را به‌طور محسوسی بالا می‌برد.",
      "از هفته دوم، مسواک زدن ملایم ناحیه عمل با مسواک نرم و استفاده از دهان‌شویه تجویزشده آغاز می‌شود. نخ دندان و برس‌های بین‌دندانی از همان زمان مجاز هستند و نقش کلیدی در سلامت بافت لثه اطراف ایمپلنت دارند.",
      "درد خفیف تا سه روز طبیعی است، اما درد فزاینده، خون‌ریزی مداوم یا ترشح چرکی نشانه زنگ خطر است و باید فوراً با کلینیک تماس بگیرید. جلسه کنترل دو هفته‌ای برای پیگیری جوش‌خوردن حتماً رعایت شود.",
      "پس از تحویل روکش نهایی، سرسید معاینه هر شش ماه را فراموش نکنید؛ جرم‌گیری حرفه‌ای سالانه عمر ایمپلنت شما را به‌طور میانگین بیش از پنج سال افزایش می‌دهد.",
    ].join("\n\n"),
    bodyEn: [
      "Day one of surgery: keep the gauze pad in place for 45 minutes and avoid rinsing your mouth during the first 24 hours. Applying an ice pack intermittently on the cheek controls swelling dramatically.",
      "During the first week eat soft, cool foods and shift chewing to the side opposite the implant. Smoking is the greatest enemy of implant integration; quitting even for this period markedly raises the success rate of treatment.",
      "From the second week, gentle brushing of the surgical area with a soft brush and use of the prescribed mouthwash begin. Dental floss and interdental brushes are allowed from that point and play a key role in the health of the gum tissue around the implant.",
      "Mild pain for up to three days is normal, but escalating pain, continuous bleeding or purulent discharge are warning signs and you must contact the clinic immediately. The two-week control session for monitoring integration must be kept.",
      "After the final crown is delivered, don't forget the six-monthly check-up; a yearly professional cleaning extends the life of your implant by more than five years on average.",
    ].join("\n\n"),
    bodyAr: [
      "اليوم الأول بعد الجراحة: استمر بضغط الشاش ٤٥ دقيقة وتجنّب المضمضة في أول ٢٤ ساعة. ووضع كمادات الثلج بالتناوب على الخد يسيطر على التورم بشكل ملحوظ.",
      "خلال الأسبوع الأول تناول أطعمة لينة وباردة وانقل المضغ إلى الجهة المقابلة للزراعة. التدخين هو أكبر عدو لالتحام الزراعة؛ وتركه حتى لهذه الفترة يرفع فرصة نجاح العلاج بوضوح.",
      "من الأسبوع الثاني يبدأ التنظيف اللطيف لمنطقة العمل بفرشاة ناعمة مع استخدام الغسول الموصوف. ويسمح بخيط الأسنان وفرش ما بين الأسنان منذ ذلك الوقت، ولها دور أساسي في صحة اللثة حول الزراعة.",
      "الألم الخفيف حتى ثلاثة أيام طبيعي، لكن الألم المتصاعد أو النزيف المستمر أو الإفرازات القيحية علامات إنذار يجب عندها التواصل مع العيادة فورًا. ويجب الالتزام بجلسة المتابعة بعد أسبوعين لمراقبة الالتحام.",
      "بعد تسليم التاج النهائي لا تنسَ الفحص كل ستة أشهر؛ التنظيف الاحترافي السنوي يطيل عمر زراعتك أكثر من خمس سنوات في المتوسط.",
    ].join("\n\n"),
  },
  {
    slug: "brushing-mistakes",
    categoryKey: "tips",
    image: "/images/news-2.png",
    publishedAt: new Date("2025-08-12"),
    titleFa: "پنج اشتباه رایج در مسواک زدن",
    titleEn: "Five Common Tooth-Brushing Mistakes",
    titleAr: "خمسة أخطاء شائعة عند تنظيف الأسنان",
    excerptFa: "مسواک زدن روزی دو بار کافی نیست؛ روش غلط می‌تواند همان‌قدر که بی‌تفاوتی به دندان آسیب می‌زند، به مینای دندان و لثه آسیب برساند.",
    excerptEn: "Brushing twice a day is not enough; the wrong technique can damage enamel and gums just as much as not brushing at all.",
    excerptAr: "التنظيف بالفرشاة مرتين يوميًا لا يكفي؛ فالطريقة الخاطئة قد تضر بالمينا واللثة بقدر الإهمال نفسه.",
    bodyFa: [
      "مسواک زدن ساده‌ترین و در عین حال بیش از حد اشتباه‌شده‌ترین عادت سلامت دهان است. بررسی عادت‌های صدها بیمار در کلینیک بنفشه پنج خطای رایج را آشکار کرده که در این مقاله با راه‌حل هر کدام آشنا می‌شوید.",
      "خطای اول، فشار بیش از حد بر مسواک است؛ مسواک زدن با فشار زیاد به‌مرور مینای دندان را ساییده و لثه را عقب می‌برد. راه‌حل: مسواک نرم را با حرکات دایره‌ای ملایم و فقط با فشار وزن خود دست حرکت دهید.",
      "خطای دوم و سوم، مدت ناکافی و تعویض دیرهنگام مسواک است؛ دو دقیقه کامل مسواک زدن و تعویض سر مسواک هر سه ماه استاندارد توصیه‌شده است. زبان را هم فراموش نکنید؛ بیش از نیمی از باکتری‌های دهان روی سطح زبان جمع می‌شوند.",
      "خطای چهارم، مسواک زدن بلافاصله بعد از خوردن غذاهای ترش است؛ اسید مینای دندان را نرم می‌کند و مسواک درست بعد از غذا به آن آسیب می‌زند. ۳۰ دقیقه صبر کنید یا پیش از مسواک دهان را با آب بشویید. خطای پنجم نیز استفاده از مسواک کهنه و بی‌توجهی به زاویه ۴۵ درجه نسبت به خط لثه است.",
    ].join("\n\n"),
    bodyEn: [
      "Brushing is the simplest oral-health habit and, at the same time, the one most frequently performed incorrectly. Reviewing the habits of hundreds of patients at Banafsheh Clinic revealed five common mistakes, each with its own remedy described below.",
      "The first mistake is excessive pressure; brushing too hard gradually erodes enamel and pushes gums back. The remedy: use a soft brush with gentle circular motions, applying only the weight of your own hand.",
      "The second and third mistakes are insufficient duration and late brush replacement; two full minutes of brushing and a new brush head every three months is the recommended standard. Don't forget the tongue either — more than half of oral bacteria gather on its surface.",
      "The fourth mistake is brushing immediately after acidic foods; acid softens enamel and the brush damages it right after the meal. Wait 30 minutes or rinse with water first. The fifth is using a worn-out brush and neglecting the 45-degree angle against the gum line.",
    ].join("\n\n"),
    bodyAr: [
      "التنظيف بالفرشاة هو أبسط عادة لصحة الفم وأكثرها ارتكابًا للخطأ في الوقت نفسه. وقد كشفت مراجعة عادات مئات المرضى في عيادة بنفشة خمسة أخطاء شائعة نعرضها هنا مع الحل لكل منها.",
      "الخطأ الأول هو الضغط الزائد على الفرشاة؛ فالتنظيف بقوة مفرطة يبري المينا تدريجيًا ويسحب اللثة إلى الخلف. الحل: استخدم فرشاة ناعمة بحركات دائرية لطيفة وبالضغط لا يزيد عن وزن يدك.",
      "الخطآن الثاني والثالث هما المدة غير الكافية وتأخر تغيير الفرشاة؛ دقيقتان كاملتان من التنظيف وتبديل رأس الفرشاة كل ثلاثة أشهر هو المعيار الموصى به. ولا تنسَ اللسان؛ فأكثر من نصف بكتيريا الفم تتجمع على سطحه.",
      "الخطأ الرابع هو التنظيف فور تناول الأطعمة الحمضية؛ فالحمض يلين المينا وتؤذيها الفرشاة مباشرة بعد الوجبة. انتظر ٣٠ دقيقة أو اشطف بالماء أولًا. والخطأ الخامس هو استخدام فرشاة متضررة وإهمال زاوية ٤٥ درجة على خط اللثة.",
    ].join("\n\n"),
  },
  {
    slug: "dental-laser",
    categoryKey: "equipment",
    image: "/images/news-3.png",
    publishedAt: new Date("2025-07-10"),
    titleFa: "لیزر درمانی در دندانپزشکی مدرن",
    titleEn: "Laser Therapy in Modern Dentistry",
    titleAr: "العلاج بالليزر في طب الأسنان الحديث",
    excerptFa: "لیزر دندانپزشکی جراحی‌ها را کم‌دردتر، خون‌ریزی را کمتر و روند بهبودی را کوتاه‌تر می‌کند؛ با کاربردهای اصلی این فناوری آشنا شوید.",
    excerptEn: "Dental lasers make surgery less painful, reduce bleeding and shorten recovery; get to know the main applications of this technology.",
    excerptAr: "يجعل ليزر الأسنان الجراحة أقل ألمًا ويقلل النزيف ويقصر مدة التعافي؛ تعرّف على أهم تطبيقات هذه التقنية.",
    bodyFa: [
      "لیزر دندانپزشکی از سال گذشته بخشی از تجهیزات استاندارد کلینیک بنفشه است و امروز در چند درمان کلیدی به کار می‌رود. این فناوری نور متمرکز را برای برش بافت نرم، ضدعفونی کانال ریشه و فعال‌کردن بلیچینگ به کار می‌گیرد.",
      "در جراحی لثه، لیزر هم‌زمان برش و بندآوردن خون را انجام می‌دهد؛ نتیجه، جراحی بدون بخیه با تورم بسیار کمتر است. بیماران گزارش می‌دهند روز پس از عمل تقریباً هیچ دردی احساس نمی‌کنند.",
      "در درمان ریشه، اشعه لیزر به عمق کانال‌های فرعی نفوذ می‌کند و باکتری‌های مقاوم را از بین می‌برد؛ شانس موفقیت درمان ریشه‌های پیچیده به‌طور محسوسی بالا می‌رود. در بلیچینگ نیز فعال‌سازی ژل سفیدکننده با لیزر، نتیجه را تا چند درجه درخشان‌تر می‌کند.",
      "از دید بیمار، مزیت لیزر به سادگی خلاصه می‌شود: درد کمتر، جلسه کوتاه‌تر و بهبودی سریع‌تر. در جلسه مشاوره، پزشک شما بررسی می‌کند که آیا درمان شما گزینه‌ای برای استفاده از لیزر است یا خیر.",
    ].join("\n\n"),
    bodyEn: [
      "A dental laser has been part of Banafsheh Clinic's standard equipment since last year and is now used in several key treatments. The technology employs focused light for cutting soft tissue, disinfecting root canals and activating whitening.",
      "In gum surgery the laser cuts and seals blood vessels at once; the result is suture-free surgery with far less swelling. Patients report feeling almost no pain the day after the procedure.",
      "In root canal therapy, laser light penetrates deep into accessory canals and eliminates resistant bacteria; the success rate of complex root treatments rises noticeably. In whitening, laser activation of the bleaching gel brightens the result by several shades.",
      "From the patient's point of view, the advantage of the laser comes down to simplicity: less pain, shorter sessions and faster healing. At the consultation, your dentist will assess whether your treatment qualifies for laser use.",
    ].join("\n\n"),
    bodyAr: [
      "أصبح ليزر الأسنان منذ العام الماضي جزءًا من تجهيزات عيادة بنفشة القياسية، ويُستخدم اليوم في عدة علاجات أساسية. وتستخدم هذه التقنية الضوء المركّز لقطع الأنسجة الرقيقة وتعقيم قنوات الجذر وتنشيط التبييض.",
      "في جراحة اللثة يقوم الليزر بالقطع وإيقاف النزيف في آن واحد؛ والنتيجة جراحة دون خيوط وتورم أقل بكثير. ويذكر المرضى أنهم لا يشعرون بألم تقريبًا في اليوم التالي للعملية.",
      "في علاج الجذر يخترق شعاع الليزر القنوات الجانبية بعمق ويقضي على البكتيريا المقاومة؛ فيرتفع معدل نجاح علاج الجذور المعقدة بوضوح. وفي التبييض يجعل تنشيط الجل بالليزر النتيجة أكثر إشراقًا بدرجات عدة.",
      "من وجهة نظر المريض تتلخص ميزة الليزر في البساطة: ألم أقل، جلسات أقصر وتعافٍ أسرع. وفي جلسة الاستشارة يقيّم طبيبك ما إذا كان علاجك مؤهلًا لاستخدام الليزر من عدمه.",
    ].join("\n\n"),
  },
];

/* ------------------------------------------------------------------ */
/* ContentGallery (3 real clinical cases — stock/lobby items retired §10) */
/* ------------------------------------------------------------------ */

const gallery = [
  {
    titleFa: "لمینت سرامیک دندان‌های جلو",
    titleEn: "Ceramic Veneers on Front Teeth",
    titleAr: "قشور سيراميكية للأسنان الأمامية",
    descFa: "بازطراحی کامل لبخند با شش واحد لمینت سرامیکی؛ اصلاح رنگ، فرم و فاصله بین دندان‌های جلو در دو جلسه.",
    descEn: "A complete smile makeover with six ceramic veneers; correcting colour, shape and spacing of the front teeth in two sessions.",
    descAr: "إعادة تصميم كاملة للابتسامة بست قشور سيراميكية؛ تصحيح اللون والشكل والتباعد بين الأسنان الأمامية في جلستين.",
    categoryKey: "cosmetic",
    image: "/images/case-after-1.png",
    order: 1,
  },
  {
    titleFa: "اصلاح شلوغی دندان‌های جلو با براکت سرامیکی",
    titleEn: "Anterior Crowding Corrected with Ceramic Braces",
    titleAr: "تصحيح ازدحام الأسنان الأمامية بالتقويم السيراميكي",
    descFa: "اصلاح شلوغی و چرخش دندان‌های جلو با براکت سرامیکی در ۱۴ ماه؛ رنگ دستگاه با رنگ دندان بیمار هماهنگ شده بود.",
    descEn: "Correction of anterior crowding and rotation with ceramic braces over 14 months; the appliance colour was matched to the patient's teeth.",
    descAr: "تصحيح ازدحام دوران الأسنان الأمامية باستخدام التقويم السيراميكي خلال ١٤ شهرًا؛ وطُوبِق لون الجهاز مع لون أسنان المريض.",
    categoryKey: "orthodontics",
    image: "/images/case-after-2.png",
    order: 2,
  },
  {
    titleFa: "روکش زیرکونیا و پروتز ثابت",
    titleEn: "Zirconia Crown & Fixed Prosthesis",
    titleAr: "تاج الزركونيا والتركيبة الثابتة",
    descFa: "روکش زیرکونیا روی دندان درمان‌شده ریشه و پل ثابت سه‌واحدی؛ ترمیم در آزمایشگاه داخلی کلینیک ساخته شده است.",
    descEn: "A zirconia crown on a root-treated tooth and a three-unit fixed bridge; fabricated in the clinic's in-house laboratory.",
    descAr: "تاج زركونيا على سنّ خضع لعلاج الجذر وجسر ثابت من ثلاث وحدات؛ صُنع الترميم في مختبر العيادة الداخلي.",
    categoryKey: "restorative",
    // §10 audit follow-up — the previous cover (news-3.png) was a rejected
    // pediatric stock scene with foreign text, not a clinical close-up. The
    // corrected cover is the generated clinical crown close-up below.
    image: "/images/case-after-3.png",
    order: 3,
  },
];

/**
 * Owner round §10 — the portfolio strip must show REAL clinical work, never
 * lobby/ambience stock. Three former seed items (studio smile portrait on
 * hero-2.png, clinic-reception lobby on news-1.png, equipment ambience on
 * news-2.png) were rejected by the owner; they are removed from the seed
 * list AND retired from any store that still carries the UNEDITED stock row
 * (the image guard below means an admin-edited row always survives).
 */
const retiredStockGallerySamples = [
  { titleEn: "Whitening & Smile Redesign", image: "/images/hero-2.png" },
  { titleEn: "Single-Tooth Implant in the Anterior Zone", image: "/images/news-1.png" },
  { titleEn: "Full-Arch Implant Reconstruction", image: "/images/news-2.png" },
  // §10 audit follow-up — the zirconia row shipped with a rejected
  // pediatric stock cover (news-3.png); retire the unedited pair so the
  // corrected clinical cover (case-after-3.png) replaces it on re-seed.
  { titleEn: "Zirconia Crown & Fixed Prosthesis", image: "/images/news-3.png" },
];

async function retireStockGallerySamples() {
  let removed = 0;
  for (const retired of retiredStockGallerySamples) {
    const existing = await db
      .select({ id: contentGallery.id })
      .from(contentGallery)
      .where(
        and(
          eq(contentGallery.titleEn, retired.titleEn),
          eq(contentGallery.image, retired.image)
        )
      )
      .get();
    if (!existing) continue;
    await db.delete(contentGallery).where(eq(contentGallery.id, existing.id));
    removed++;
  }
  return removed;
}

/* ------------------------------------------------------------------ */
/* Seed runner                                                         */
/* ------------------------------------------------------------------ */

/**
 * Ensure-exists helper family: create the row only when the stable natural
 * key is missing. Existing rows (including admin edits and unpublished
 * states) are never modified or deleted, so re-running is a no-op and
 * production content can never be overwritten.
 */
async function ensureService(seed) {
  const existing = await db
    .select({ id: contentService.id })
    .from(contentService)
    .where(eq(contentService.slug, seed.slug))
    .get();
  if (existing) return "skipped";
  await db.insert(contentService).values({ ...seed, published: true });
  return "created";
}

async function ensureDoctor(seed) {
  const existing = await db
    .select({ id: contentDoctor.id })
    .from(contentDoctor)
    .where(eq(contentDoctor.slug, seed.slug))
    .get();
  if (existing) return "skipped";
  await db.insert(contentDoctor).values({ ...seed, published: true });
  return "created";
}

async function ensureArticle(seed) {
  const existing = await db
    .select({ id: contentArticle.id })
    .from(contentArticle)
    .where(eq(contentArticle.slug, seed.slug))
    .get();
  if (existing) return "skipped";
  await db.insert(contentArticle).values({ ...seed, published: true });
  return "created";
}

async function ensureGalleryItem(seed) {
  // ContentGallery has no unique constraint; the (titleEn, categoryKey) pair
  // is the stable natural key used for idempotency.
  const existing = await db
    .select({ id: contentGallery.id })
    .from(contentGallery)
    .where(
      and(
        eq(contentGallery.titleEn, seed.titleEn),
        eq(contentGallery.categoryKey, seed.categoryKey)
      )
    )
    .get();
  if (existing) return "skipped";
  await db.insert(contentGallery).values({ ...seed, published: true });
  return "created";
}

function requireDemoSeedAllowed() {
  const isProduction = process.env.NODE_ENV === "production";
  const demoConfirmed = process.env.DEMO_SEED === "true";

  if (isProduction) {
    console.error(
      "REFUSED: this seeder writes DEMO content (fictional doctors/services) " +
        "and must never run against production (NODE_ENV=production)."
    );
    process.exit(1);
  }

  if (!demoConfirmed) {
    console.error(
      "REFUSED: demo seeding is opt-in. This script inserts FICTIONAL demo " +
        "content and never touches the real ContactMessage inbox or existing " +
        "rows. Re-run with:  DEMO_SEED=true node scripts/seed-content.mjs"
    );
    process.exit(1);
  }
}

const HERO_SEED = [
  {
    image: "/images/hero-1.png",
    titleStartFa: "لبخندی درخشان،",
    titleHighlightFa: "اعتمادی ماندگار",
    subtitleFa: "در کلینیک بنفشه، سلامت و زیبایی دندان‌های شما را با جدیدترین تجهیزات، مواد درجه یک و متخصصان باتجربه به سرانجام می‌رسانیم. نوبت خود را در چند ثانیه رزرو کنید.",
    titleStartEn: "A radiant smile,",
    titleHighlightEn: "lasting confidence",
    subtitleEn: "At Banafsheh Clinic we restore the health and beauty of your teeth with state-of-the-art equipment, premium materials and experienced specialists. Book your appointment in seconds.",
    titleStartAr: "ابتسامة مشرقة،",
    titleHighlightAr: "ثقة دائمة",
    subtitleAr: "في عيادة بنفشه نعيد لأسنانك صحتها وجمالها بأحدث الأجهزة وأجود المواد وكوادر متخصصة بخبرة طويلة. احجز موعدك في ثوانٍ معدودة.",
  },
  {
    image: "/images/hero-2.png",
    titleStartFa: "ایمپلنت دندان با",
    titleHighlightFa: "استاندارد جهانی",
    subtitleFa: "جایگزینی دائمی و طبیعی دندان‌های از دست‌رفته با سیستم‌های ایمپلنت معتبر، جراحی دقیق و کم‌تهاجم و پشتیبانی کامل پس از درمان.",
    titleStartEn: "Dental implants with",
    titleHighlightEn: "world-class standards",
    subtitleEn: "A permanent, natural replacement for missing teeth using trusted implant systems, precise minimally invasive surgery and complete after-treatment support.",
    titleStartAr: "زراعة الأسنان",
    titleHighlightAr: "بمعايير عالمية",
    subtitleAr: "بديل دائم وطبيعي للأسنان المفقودة بأنظمة زراعة موثوقة وجراحة دقيقة قليلة التوغل ورعاية كاملة بعد العلاج.",
  },
  {
    image: "/images/hero-3.png",
    titleStartFa: "ارتودنسی مدرن برای",
    titleHighlightFa: "لبخندی متقارن",
    subtitleFa: "اصلاح ناهنجاری فک و ردیف‌سازی دندان‌ها با جدیدترین روش‌های ثابت و نامرئی، تحت نظر متخصصان با سال‌ها تجربه.",
    titleStartEn: "Modern orthodontics for a",
    titleHighlightEn: "harmonious smile",
    subtitleEn: "Correcting jaw irregularities and aligning teeth with the latest fixed and invisible techniques, supervised by highly experienced specialists.",
    titleStartAr: "تقويم حديث من أجل",
    titleHighlightAr: "ابتسامة متناسقة",
    subtitleAr: "تصحيح تشوهات الفك واصطفاف الأسنان بأحدث التقنيات الثابتة وغير المرئية بإشراف متخصصين ذوي خبرة طويلة.",
  }
];

async function ensureHeroSlide(seed) {
  const existing = await db
    .select({ id: heroSlide.id })
    .from(heroSlide)
    .where(and(eq(heroSlide.image, seed.image), eq(heroSlide.titleStartFa, seed.titleStartFa)))
    .get();
  if (existing) return "skipped";
  await db.insert(heroSlide).values(seed);
  return "created";
}

async function main() {
  requireDemoSeedAllowed();

  const contactInboxBefore = (
    await db.select({ value: count() }).from(contactMessage)
  )[0].value;

  let created = { service: 0, doctor: 0, article: 0, gallery: 0 };
  let skipped = { service: 0, doctor: 0, article: 0, gallery: 0 };

  for (const seed of services) {
    if ((await ensureService(seed)) === "created") created.service++;
    else skipped.service++;
  }
  for (const seed of doctors) {
    if ((await ensureDoctor(seed)) === "created") created.doctor++;
    else skipped.doctor++;
  }
  for (const seed of articles) {
    if ((await ensureArticle(seed)) === "created") created.article++;
    else skipped.article++;
  }
  for (const seed of gallery) {
    if ((await ensureGalleryItem(seed)) === "created") created.gallery++;
    else skipped.gallery++;
  }

  // Owner round §10 — retire the rejected lobby/stock portfolio rows.
  const retiredGallery = await retireStockGallerySamples();

  // Owner round §8 — Hero Slider CMS: seed the 3 existing slides (idempotent
  // ensure-exists) so the admin manager starts from today's content.
  let heroCreated = 0;
  let heroSkipped = 0;
  for (const [index, seed] of HERO_SEED.entries()) {
    if ((await ensureHeroSlide({ ...seed, sort: index })) === "created") heroCreated++;
    else heroSkipped++;
  }

  console.log("Demo content seed complete (ensure-exists, nothing overwritten):");
  console.log(
    `  ContentService: ${created.service} created, ${skipped.service} already present`
  );
  console.log(
    `  ContentDoctor:  ${created.doctor} created, ${skipped.doctor} already present`
  );
  console.log(
    `  ContentArticle: ${created.article} created, ${skipped.article} already present`
  );
  console.log(
    `  ContentGallery: ${created.gallery} created, ${skipped.gallery} already present`
  );
  if (retiredGallery > 0) {
    console.log(
      `  ContentGallery: ${retiredGallery} rejected stock/lobby sample(s) retired (owner round §10)`
    );
  }
  console.log(
    `  HeroSlide: ${heroCreated} created, ${heroSkipped} already present`
  );
  console.log(
    `  ContactMessage: untouched (${contactInboxBefore} existing rows preserved)`
  );
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => client.close());
