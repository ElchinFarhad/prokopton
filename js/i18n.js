// Language support. English is the source text; Azerbaijani is looked up by the English string.
import { QUOTES, VIRTUES, PRINCIPLES, CHALLENGES, PROMPTS, PAUSE_REFRAMES, ABOVE_STEPS, RANKS, MEMENTOS } from "./wisdom.js";
import * as A from "./wisdom-az.js";

let L = "en";
export const lang = () => L;
export function setLang(l) {
  L = l === "az" ? "az" : "en";
  document.documentElement.lang = L;
}
export const detectLang = () => ((navigator.languages?.[0] || navigator.language || "").toLowerCase().startsWith("az") ? "az" : "en");

export function t(s, vars) {
  let out = L === "az" && AZ[s] != null ? AZ[s] : s;
  if (vars) out = out.replace(/\{(\w+)\}/g, (m, k) => (vars[k] != null ? vars[k] : m));
  return out;
}

/* ---------- Numbers & dates ---------- */
export const num = (n) => {
  const s = Number(n).toLocaleString("en-GB");
  return L === "az" ? s.replace(/,/g, " ") : s;
};
export const pct = (v) => {
  const s = v.toFixed(1);
  return (L === "az" ? s.replace(".", ",") : s) + "%";
};
const WD_AZ = ["bazar", "bazar ertəsi", "çərşənbə axşamı", "çərşənbə", "cümə axşamı", "cümə", "şənbə"];
const WD_AZ_S = ["B.", "B.e.", "Ç.a.", "Ç.", "C.a.", "C.", "Ş."];
const WD_AZ_N = ["B", "Be", "Ça", "Ç", "Ca", "C", "Ş"];
const MON_AZ = ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avqust", "sentyabr", "oktyabr", "noyabr", "dekabr"];
const MON_AZ_S = ["yan", "fev", "mar", "apr", "may", "iyn", "iyl", "avq", "sen", "okt", "noy", "dek"];
const cap = (s) => s.charAt(0).toLocaleUpperCase(L === "az" ? "az" : "en") + s.slice(1);
const two = (n) => String(n).padStart(2, "0");

export const dTime = (d) => `${two(d.getHours())}:${two(d.getMinutes())}`;
export const weekday = (d) => (L === "az" ? cap(WD_AZ[d.getDay()]) : d.toLocaleDateString("en-GB", { weekday: "long" }));
export const dShort = (d, year = false) => L === "az"
  ? `${d.getDate()} ${MON_AZ_S[d.getMonth()]}${year ? " " + d.getFullYear() : ""}`
  : d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: year ? "numeric" : undefined });
export const dWdShort = (d) => L === "az"
  ? `${WD_AZ_S[d.getDay()]} ${d.getDate()} ${MON_AZ_S[d.getMonth()]}`
  : d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
export const dDateTime = (d) => L === "az"
  ? `${d.getDate()} ${MON_AZ[d.getMonth()]} ${d.getFullYear()}, ${dTime(d)}`
  : `${d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}, ${dTime(d)}`;
export const dNarrow = (d) => (L === "az" ? WD_AZ_N[d.getDay()] : d.toLocaleDateString("en-GB", { weekday: "narrow" }));

/* ---------- Content ---------- */
const qIndex = new Map(QUOTES.map((q, i) => [q, i]));
export const authorName = (a) => (L === "az" ? A.AUTHORS_AZ[a] || a : a);
export function Q(q) {
  if (L !== "az") return q;
  const i = qIndex.get(q);
  return { t: A.QUOTES_AZ[i] || q.t, a: authorName(q.a), s: A.sourceAz(q.s) };
}
export const virtue = (k) => (L === "az" ? { ...VIRTUES[k], ...A.VIRTUES_AZ[k] } : VIRTUES[k]);
export const principles = () => (L === "az" ? PRINCIPLES.map((p) => ({ ...p, ...A.PRINCIPLES_AZ[p.id] })) : PRINCIPLES);
export const challenge = (i) => (L === "az" ? A.CHALLENGES_AZ[i] : CHALLENGES[i]);
export const prompt = (i) => (L === "az" ? A.PROMPTS_AZ[i] : PROMPTS[i]);
export const emotion = (e) => (L === "az" ? A.EMOTIONS_AZ[e] || e : e);
export const reframe = (e) => (L === "az" ? A.PAUSE_REFRAMES_AZ[e] : PAUSE_REFRAMES[e]) || "";
export const aboveSteps = () => (L === "az" ? A.ABOVE_STEPS_AZ : ABOVE_STEPS);
export const rankSub = (i) => (L === "az" ? A.RANKS_AZ[i] : RANKS[i].en);
export const mementos = () => (L === "az" ? A.MEMENTOS_AZ : MEMENTOS);
export const discName = (name) => (L === "az" ? A.DISCIPLINES_AZ[name] || name : name);

/* ---------- Error messages from the GitHub layer ---------- */
const ERR_AZ = [
  [/^This isn't a Prokopton backup file\.$/, "Bu, Prokopton ehtiyat faylı deyil."],
  [/^GitHub did not accept this key\. Copy it again — it starts with github_pat_\.$/, "GitHub bu açarı qəbul etmədi. Yenidən kopyala — o, github_pat_ ilə başlayır."],
  [/^Can't find "(.+)" with this key\. Check the name, and that the key was given access to this repository\.$/, "Bu açarla \"$1\" tapılmadı. Adı və açara bu repozitoriyaya giriş verildiyini yoxla."],
  [/^GitHub error (\d+)$/, "GitHub xətası $1"],
  [/ — the key was not accepted/, " — açar qəbul edilmədi"],
  [/ — check the repo name and that the key can read & write its contents/, " — repozitoriyanın adını və açarın məzmunu oxuyub-yaza bildiyini yoxla"],
  [/^Failed to fetch$|^Load failed$|^NetworkError.*$/, "GitHub-a qoşulmaq alınmadı."],
];
export function tErr(msg) {
  if (L !== "az" || !msg) return msg;
  let out = msg;
  for (const [re, az] of ERR_AZ) out = out.replace(re, az);
  return out;
}

/* ---------- Interface strings ---------- */
const AZ = {
  // navigation
  "Today": "Bu gün",
  "Notebook": "Dəftər",
  "Practice": "Məşq",
  "Path": "Yol",
  "Sections": "Bölmələr",
  "Capture a thought": "Fikri qeyd et",
  "Settings": "Ayarlar",
  "Not found.": "Tapılmadı.",

  // sync
  "Saved": "Saxlanıb",
  "Saving…": "Saxlanır…",
  "Offline": "Oflayn",
  "Cloud": "Bulud",
  "Saved to GitHub {time}": "GitHub-da saxlanıb, {time}",
  "In sync with GitHub": "GitHub ilə sinxrondur",
  "You're offline — changes are kept here and will sync later.": "İnternet yoxdur — dəyişikliklər burada saxlanılır və sonra sinxronlaşacaq.",
  "Couldn't save on this device — storage is full": "Bu cihazda saxlamaq alınmadı — yaddaş doludur",

  // relative dates
  "Today, {time}": "Bu gün, {time}",
  "Yesterday, {time}": "Dünən, {time}",

  // today
  "Good morning{name}.": "Sabahın xeyir{name}.",
  "Good afternoon{name}.": "Günortan xeyir{name}.",
  "Good evening{name}.": "Axşamın xeyir{name}.",
  "Late hour{name}.": "Gec saatdır{name}.",
  "Rise to the work of a <em>human being</em>.": "Qalx, <em>insan</em> işini gör.",
  "Confine yourself to the <em>present</em>.": "Yalnız <em>indiki anla</em> yaşa.",
  "Balance the <em>books</em> of the day.": "Günün <em>hesabını</em> bağla.",
  "Rest now. Tomorrow, <em>begin again</em>.": "İndi dincəl. Sabah <em>yenidən başla</em>.",
  "Today at a glance": "Bu gün bir baxışda",
  "Morning": "Səhər",
  "Disciplines": "Vərdişlər",
  "Evening": "Axşam",
  "Keep this quote": "Bu sitatı saxla",
  "Share as image": "Şəkil kimi paylaş",
  "Another quote": "Başqa sitat",
  "<b>Memento mori.</b> Add your birth date to see your life in weeks →": "<b>Memento mori.</b> Həyatını həftələrlə görmək üçün doğum tarixini əlavə et →",
  "<b>{n}</b> Sundays left. Spend this week well.": "<b>{n}</b> bazar günü qalıb. Bu həftəni yaxşı keçir.",
  "Done": "Hazır",
  "Now": "İndi",
  "Open": "Açıq",
  "Tonight": "Axşam",
  "Morning ritual": "Səhər ritualı",
  "No intention written today.": "Bu gün niyyət yazılmayıb.",
  "Today's virtue": "Günün fəziləti",
  "Today I will…": "Bu gün mən…",
  "…and add: if nothing prevents me.": "…və əlavə et: əgər heç nə mane olmasa.",
  "What may go wrong — and how will I meet it?": "Nə pis gedə bilər — və mən onu necə qarşılayacağam?",
  "<b>{n}</b> days": "<b>{n}</b> gün",
  "Daily disciplines": "Gündəlik vərdişlər",
  "No disciplines yet. Add some in Path → Settings.": "Hələ vərdiş yoxdur. Yol → Ayarlar bölməsində əlavə et.",
  "All disciplines kept today. Well done.": "Bu gün bütün vərdişlərə əməl etdin. Afərin.",
  "Evening review": "Axşam hesabatı",
  "Tonight: three questions, and how calm your mind was.": "Axşam: üç sual və ağlının nə qədər sakit olduğu.",
  "Examine the day. Hide nothing from yourself.": "Günü gözdən keçir. Özündən heç nə gizlətmə.",
  "What did I do well?": "Nəyi yaxşı etdim?",
  "Where did I go wrong?": "Harada səhv etdim?",
  "What duty did I leave undone?": "Hansı borcu yerinə yetirmədim?",
  "Question for today": "Günün sualı",
  "Optional…": "İstəyə görə…",
  "Virtues I practised": "Tətbiq etdiyim fəzilətlər",
  "Tranquility of mind — ataraxia": "Ağlın sakitliyi — ataraksiya",
  "Turbulent": "Təlatümlü",
  "Serene": "Sakit",

  // notebook
  "Thought": "Fikir",
  "Idea": "İdeya",
  "Note": "Qeyd",
  "Quote": "Sitat",
  "Capture a thought, an idea… use #tags": "Fikrini, ideyanı yaz… #teqlərdən istifadə et",
  "Save": "Saxla",
  "Search your notebook": "Dəftərində axtar",
  "All": "Hamısı",
  "Pinned": "Bərkidilmiş",
  "Ideas": "İdeyalar",
  "Thoughts": "Fikirlər",
  "Notes": "Qeydlər",
  "Quotes": "Sitatlar",
  "Nothing is ours except time.": "Zamandan başqa heç nə bizim deyil.",
  "Your notebook is empty. Write the first thought above — or tap ＋ anywhere.": "Dəftərin boşdur. İlk fikri yuxarıda yaz — və ya istənilən yerdə ＋ düyməsinə toxun.",
  "Nothing matches.": "Heç nə tapılmadı.",
  "Capture": "Qeyd et",
  "What's on your mind?": "Nə düşünürsən?",
  "Dictate": "Səslə yaz",
  "Cancel": "Ləğv et",
  "Keep it": "Saxla",
  "Kept in your notebook": "Dəftərində saxlanıldı",
  "Pin": "Bərkit",
  "Share": "Paylaş",
  "Delete": "Sil",
  "Delete this note?": "Bu qeyd silinsin?",
  "Deleted": "Silindi",
  "Dictation isn't available right now": "Səslə yazma hazırda mümkün deyil",

  // practice
  "Philosophy is an exercise, not a theory. Choose one.": "Fəlsəfə nəzəriyyə deyil, məşqdir. Birini seç.",
  "Pause": "Pauza",
  "A strong emotion rising? Breathe, then examine the impression before you assent to it.": "Güclü bir hiss qalxır? Nəfəs al, sonra razılaşmazdan əvvəl təəssüratı yoxla.",
  "Dichotomy of control": "Nəzarət dixotomiyası",
  "Sort a worry into what is yours and what is not.": "Narahatlığını sənə aid olan və olmayan hissələrə ayır.",
  "View from above": "Yuxarıdan baxış",
  "A guided zoom-out. Two minutes.": "Bələdçili uzaqlaşma. İki dəqiqə.",
  "Your life in weeks.": "Həyatın həftələrlə.",
  "This week's voluntary discomfort.": "Bu həftənin könüllü çətinliyi.",
  "Principles": "Prinsiplər",
  "The thirteen pillars, with practices.": "On üç sütun və onların məşqləri.",
  "Library": "Kitabxana",
  "{n} passages · {k} kept": "{n} parça · {k} saxlanılıb",
  "Recent practice": "Son məşqlər",
  "Response": "Cavab",
  "Dichotomy": "Dixotomiya",
  "So I will": "Buna görə mən",

  // pause
  "First, breathe. Nothing needs to be decided in the next minute.": "Əvvəlcə nəfəs al. Növbəti dəqiqədə heç nəyə qərar vermək lazım deyil.",
  "Breathe in": "Nəfəs al",
  "Hold": "Nəfəsini saxla",
  "Breathe out": "Nəfəs ver",
  "I am steadier — continue": "Sakitləşdim — davam et",
  "Name what you feel. Naming it puts a little distance between you and it.": "Hiss etdiyini adlandır. Ad vermək səninlə onun arasına bir az məsafə qoyur.",
  "Continue": "Davam et",
  "“You are an impression, and not at all what you appear to be.” Separate the fact from the story.": "«Sən sadəcə bir təəssüratsan, heç də göründüyün şey deyilsən.» Faktı hekayədən ayır.",
  "What happened — the bare fact": "Nə baş verdi — çılpaq fakt",
  "He did not reply to my message.": "Mesajıma cavab vermədi.",
  "What I added to it": "Mən ona nə əlavə etdim",
  "He doesn't respect me.": "O, mənə hörmət etmir.",
  "Is this — the thing itself — up to you?": "Bu — şeyin özü — səndən asılıdırmı?",
  "Up to me": "Məndən asılıdır",
  "Not up to me": "Məndən asılı deyil",
  "Then act — calmly, and only on the part that is yours.": "Onda hərəkət et — sakitcə və yalnız sənə aid olan hissədə.",
  "Then let it go. Only your response belongs to you.": "Onda burax. Sənə yalnız öz cavabın məxsusdur.",
  "What would the person you want to become do now?": "Olmaq istədiyin insan indi nə edərdi?",
  "I will…": "Mən…",
  "Discard": "İmtina et",
  "Keep this": "Saxla",
  "Kept. Return to the world calmly.": "Saxlanıldı. Dünyaya sakitcə qayıt.",

  // control
  "Remove": "Sil",
  "What is mine?": "Mənə aid olan nədir?",
  "“Some things are within our power, while others are not.” Sort the parts of what troubles you.": "«Bəzi şeylər bizim əlimizdədir, bəziləri isə yox.» Səni narahat edən şeyin hissələrini ayır.",
  "What is troubling you?": "Səni nə narahat edir?",
  "The presentation on Friday…": "Cümə günü təqdimat…",
  "Add a part of it": "Onun bir hissəsini əlavə et",
  "e.g. how well I prepare · what my boss thinks": "məs. nə qədər yaxşı hazırlaşdığım · rəhbərimin nə düşündüyü",
  "Tap an item to move it to the other side.": "Bir bəndi o biri tərəfə keçirmək üçün ona toxun.",
  "So I will…": "Buna görə mən…",
  "Focus my effort on…": "Səyimi bunlara yönəldəcəyəm…",
  "Clear": "Təmizlə",
  "Earlier": "Əvvəlki",
  "Mine:": "Mənim:",
  "Not mine:": "Mənim deyil:",
  "My judgements, effort, words, actions.": "Mühakimələrim, səyim, sözlərim, əməllərim.",
  "Others, outcomes, the past, reputation.": "Başqaları, nəticələr, keçmiş, nüfuz.",
  "Write what troubles you first": "Əvvəlcə səni nəyin narahat etdiyini yaz",
  "Kept. Focus on what is yours.": "Saxlanıldı. Sənə aid olana diqqət et.",

  // above
  "The view from above": "Yuxarıdan baxış",
  "Rise above your life for a moment. Tap to begin.": "Bir anlıq həyatının üzərinə yüksəl. Başlamaq üçün toxun.",
  "TWO MINUTES": "İKİ DƏQİQƏ",
  "It moves on by itself. Tap to go faster.": "Özü irəliləyir. Sürətləndirmək üçün toxun.",
  "“Look at the multitude of human beings, their armies, farms, weddings, divorces, births, deaths…” — Meditations 7.48": "«Bax insanların çoxluğuna, onların ordularına, tarlalarına, toylarına, boşanmalarına, doğumlarına, ölümlərinə…» — Düşüncələr 7.48",
  "Carry the view with you": "Bu baxışı özünlə apar",

  // mori
  "{n} years": "{n} il",
  "Born": "Doğum tarixi",
  "Expect": "Gözlənilən",
  "Stays private: only on your device and in your own data file.": "Gizli qalır: yalnız cihazında və öz məlumat faylında.",
  "Your life in weeks": "Həyatın həftələrlə",
  "“It is not that we have a short time to live, but that we waste a lot of it.” Add your birth date to see every week of your life on one screen.": "«Məsələ ömrümüzün qısa olmasında deyil, onun çoxunu boşa xərcləməyimizdədir.» Həyatının hər həftəsini bir ekranda görmək üçün doğum tarixini əlavə et.",
  "weeks lived": "həftə yaşanıb",
  "weeks may remain": "həftə qala bilər",
  "of {n} years": "{n} ilin",
  "Each row is a year · each dot a week": "Hər sıra bir il · hər nöqtə bir həftə",
  "Age {n}": "Yaş {n}",
  "This week is one of them. Spend it as you would wish to have spent it.": "Bu həftə də onlardan biridir. Onu sonra keçirmiş olmaq istədiyin kimi keçir.",

  // challenge
  "Week {n}": "Həftə {n}",
  "This week": "Bu həftə",
  "“Set aside a certain number of days during which you shall be content with the scantiest and cheapest fare… and say to yourself: ‘Is this the condition that I feared?’” — Seneca": "«Bir neçə gün ayır ki, ən az və ən ucuz yeməklə kifayətlənəsən… və özünə deyəsən: ‹Qorxduğum vəziyyət bu idimi?›» — Seneka",
  "Next week": "Gələn həftə",

  // principles & library
  "Keep your principles ready to hand, as a surgeon keeps his instruments.": "Prinsiplərini cərrahın alətləri kimi həmişə əl altında saxla.",
  "Practice.": "Məşq.",
  "Open the exercise →": "Məşqi aç →",
  "Kept": "Saxlanılan",
  "Keep": "Saxla",
  "Tap ♥ on a passage to keep it here.": "Bir parçanı burada saxlamaq üçün ♥ işarəsinə toxun.",
  "Quote card": "Sitat kartı",
  "Save image": "Şəkli saxla",
  "Copy text": "Mətni kopyala",
  "Copied": "Kopyalandı",
  "Couldn't copy": "Kopyalamaq alınmadı",

  // path
  "The path": "Yol",
  "Your standing": "Sənin mövqeyin",
  "{n} more days of practice to {rank}": "{rank} səviyyəsinə daha {n} gün təcrübə",
  "The Sage is an ideal no one reaches. Keep walking.": "Müdrik heç kimin çatmadığı idealdır. Yoluna davam et.",
  "day journal streak": "gün ardıcıl gündəlik",
  "days practised": "təcrübə günü",
  "notes & ideas": "qeyd və ideya",
  "Eighteen weeks": "On səkkiz həftə",
  "Morning · evening · disciplines": "Səhər · axşam · vərdişlər",
  "Less": "Az",
  "More": "Çox",
  "Last thirty days": "Son otuz gün",
  "Virtues practised": "Tətbiq olunan fəzilətlər",
  "Tranquility": "Sakitlik",
  "Rate your tranquility in the evening review to see it here.": "Bunu burada görmək üçün axşam hesabatında sakitliyini qiymətləndir.",
  "Intended": "Niyyət",
  "Did well": "Yaxşı etdim",
  "Went wrong": "Səhv etdim",
  "Left undone": "Yarımçıq qaldı",
  "Reflected": "Düşündüm",
  "Settings & cloud save": "Ayarlar və bulud yaddaşı",

  // settings
  "You": "Sən",
  "Name": "Ad",
  "How should I greet you?": "Səni necə salamlayım?",
  "Life expectancy": "Gözlənilən ömür",
  "Language": "Dil",
  "Appearance": "Görünüş",
  "Marble by day, stone by night": "Gündüz mərmər, gecə daş",
  "Auto": "Avto",
  "Light": "İşıqlı",
  "Dark": "Tünd",
  "Opening memento": "Açılış xatırlatması",
  "A short reminder when you open the app": "Tətbiqi açanda qısa xatırlatma",
  "On": "Açıq",
  "Off": "Bağlı",
  "Reminders": "Xatırlatmalar",
  "Morning & evening": "Səhər və axşam",
  "Web apps can't wake your phone on their own, so Prokopton puts two repeating reminders in your phone's calendar — each with a Stoic line and a link back here.": "Veb tətbiqlər telefonu özbaşına oyada bilmir, ona görə Prokopton telefonunun təqviminə iki təkrarlanan xatırlatma əlavə edir — hər birində stoik bir cümlə və bura qayıtmaq üçün keçid.",
  "Add to my calendar": "Təqvimimə əlavə et",
  "On iPhone choose “Add All”; on Android open the file with Google Calendar.": "iPhone-da «Hamısını əlavə et» seç; Android-də faylı Google Təqvim ilə aç.",
  "Open the file to add the reminders": "Xatırlatmaları əlavə etmək üçün faylı aç",
  "New discipline, e.g. Meditate 10 min": "Yeni vərdiş, məs. 10 dəq meditasiya",
  "Add": "Əlavə et",
  "Remove this discipline? Past check-ins are kept.": "Bu vərdiş silinsin? Keçmiş qeydlər qalacaq.",
  "Your data": "Məlumatların",
  "Notebook as Markdown": "Dəftər Markdown kimi",
  "Download backup": "Ehtiyat nüsxəni yüklə",
  "Restore backup": "Ehtiyat nüsxəni bərpa et",
  "Erase this device": "Bu cihazı təmizlə",
  "Erase everything Prokopton stored on this device? (Your GitHub copy, if any, is not touched.)": "Prokopton-un bu cihazda saxladığı hər şey silinsin? (GitHub-dakı nüsxənə, varsa, toxunulmur.)",
  "Are you certain?": "Əminsən?",
  "Backup restored and merged": "Ehtiyat nüsxə bərpa olundu və birləşdirildi",
  "Couldn't read that file": "Bu faylı oxumaq alınmadı",
  "one who is making progress.": "irəliləyən insan.",

  // cloud save
  "Cloud save": "Bulud yaddaşı",
  "Up to date": "Aktualdır",
  "Problem": "Problem",
  "Connected": "Qoşulub",
  "Saving to {file}. Every change is committed automatically, and other devices connected to the same file stay in step.": "{file} faylına saxlanılır. Hər dəyişiklik avtomatik yazılır və eyni fayla qoşulmuş digər cihazlar da yenilənir.",
  "<b>This repository is public.</b> Anyone can read your journal. On GitHub: repo → Settings → Change visibility → Private.": "<b>Bu repozitoriya açıqdır.</b> Gündəliyini hər kəs oxuya bilər. GitHub-da: repo → Settings → Change visibility → Private.",
  "Sync now": "İndi sinxronlaşdır",
  "Open file ↗": "Faylı aç ↗",
  "Disconnect": "Ayır",
  "Disconnect GitHub on this device? Your journal stays here and in the GitHub file.": "GitHub bu cihazda ayrılsın? Gündəliyin burada və GitHub faylında qalacaq.",
  "Keep your journal in your own GitHub": "Gündəliyini öz GitHub-ında saxla",
  "Right now everything lives only on this device. Connect a <b>private</b> GitHub repository and every entry is saved to a JSON file there — backed up, versioned, and the same on all your devices.": "Hazırda hər şey yalnız bu cihazdadır. <b>Gizli</b> GitHub repozitoriyası qoş və hər yazı oradakı JSON faylına saxlanılsın — ehtiyat nüsxəli, versiyalı və bütün cihazlarında eyni.",
  "<a {link}>Create a private repo</a> named <code>prokopton-data</code>.": "<code>prokopton-data</code> adlı <a {link}>gizli repo yarat</a>.",
  "<a {link}>Create a fine-grained token</a>: <i>Repository access</i> → Only select repositories → <code>prokopton-data</code>; <i>Permissions</i> → Contents → <b>Read and write</b>. Generate and copy it.": "<a {link}>Fine-grained token yarat</a>: <i>Repository access</i> → Only select repositories → <code>prokopton-data</code>; <i>Permissions</i> → Contents → <b>Read and write</b>. Yarat və kopyala.",
  "Paste it below.": "Onu aşağıya yapışdır.",
  "Repository": "Repozitoriya",
  "prokopton-data or user/prokopton-data": "prokopton-data və ya istifadəçi/prokopton-data",
  "Token": "Token",
  "Connect & save": "Qoş və saxla",
  "The token stays in this browser only. It is never written into your data file.": "Token yalnız bu brauzerdə qalır. O, heç vaxt məlumat faylına yazılmır.",
  "Paste your token first.": "Əvvəlcə tokeni yapışdır.",
  "Enter the repository name.": "Repozitoriyanın adını yaz.",
  "Checking with GitHub…": "GitHub ilə yoxlanılır…",
  "Connected — your journal is saved to GitHub": "Qoşuldu — gündəliyin GitHub-da saxlanılır",

  // calendar & export
  "☀ Mane — morning ritual": "☀ Mane — səhər ritualı",
  "Choose today's virtue. Set your intention. Foresee what may go wrong.\n“At dawn, tell yourself: I am rising to do the work of a human being.” — Marcus Aurelius": "Günün fəzilətini seç. Niyyətini yaz. Nəyin pis gedə biləcəyini qabaqcadan düşün.\n«Sübh çağı özünə de: insan işini görmək üçün qalxıram.» — Mark Avreli",
  "☾ Vespera — evening review": "☾ Vespera — axşam hesabatı",
  "What did I do well? Where did I go wrong? What duty did I leave undone?\n“Let us balance life's books each day.” — Seneca": "Nəyi yaxşı etdim? Harada səhv etdim? Hansı borcu yerinə yetirmədim?\n«Hər gün həyatın hesabını bağlayaq.» — Seneka",
  "Exported {date}": "İxrac edilib: {date}",
  "Notes & ideas": "Qeydlər və ideyalar",
  "pinned": "bərkidilib",
  "Journal": "Gündəlik",
  "Intention": "Niyyət",
  "Reflection": "Düşüncə",
  "Grateful for": "Minnətdaram",

  // memento
  "Tap to continue": "Davam etmək üçün toxun",
};
