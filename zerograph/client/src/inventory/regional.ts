import { jsPDF } from "jspdf";
import "@fontsource/noto-sans-devanagari/devanagari-400.css";
import "@fontsource/noto-sans-tamil/tamil-400.css";
import "@fontsource/noto-sans-bengali/bengali-400.css";
import { fy, precise, type Summary } from "./model";

const copy = {
  hi: [
    "कार्बन उत्सर्जन का सारांश",
    "आंतरिक समीक्षा के लिए मसौदा",
    "कुल अनुमानित उत्सर्जन",
    "प्रत्यक्ष उत्सर्जन",
    "खरीदी गई ऊर्जा",
    "मूल्य शृंखला",
    "दर्ज गतिविधियाँ",
    "डेटा वाले महीने",
    "डेटा उपलब्ध नहीं है",
    "इस मसौदे का स्वतंत्र सत्यापन नहीं हुआ है।",
    "इसमें अधूरी और समीक्षा के लिए लंबित प्रविष्टियाँ शामिल हो सकती हैं।",
    "नमूना डेटा",
  ],
  ta: [
    "கார்பன் உமிழ்வு சுருக்கம்",
    "உள் ஆய்வுக்கான வரைவு",
    "மொத்த மதிப்பிடப்பட்ட உமிழ்வு",
    "நேரடி உமிழ்வு",
    "வாங்கிய ஆற்றல்",
    "மதிப்புச் சங்கிலி",
    "பதிவுகள்",
    "தரவு உள்ள மாதங்கள்",
    "தரவு இல்லை",
    "இந்த வரைவு சுயாதீனமாகச் சரிபார்க்கப்படவில்லை.",
    "முழுமையற்ற பதிவுகளும் ஆய்வில் உள்ள பதிவுகளும் இதில் இருக்கலாம்.",
    "மாதிரித் தரவு",
  ],
  bn: [
    "কার্বন নির্গমনের সারাংশ",
    "অভ্যন্তরীণ পর্যালোচনার জন্য খসড়া",
    "আনুমানিক মোট নির্গমন",
    "প্রত্যক্ষ নির্গমন",
    "কেনা শক্তি",
    "মূল্য শৃঙ্খল",
    "নথিভুক্ত কার্যক্রম",
    "তথ্য থাকা মাস",
    "তথ্য নেই",
    "এই খসড়ার স্বাধীন যাচাই হয়নি।",
    "এতে অসম্পূর্ণ বা পর্যালোচনাধীন তথ্য থাকতে পারে।",
    "নমুনা তথ্য",
  ],
};
export type Language = keyof typeof copy;
// Browser text shaping preserves conjuncts and marks. The companion CSV holds the underlying values.
export async function regional(
  s: Summary,
  org: string,
  demo: boolean,
  lang: Language,
) {
  const t = copy[lang];
  const families = ["Devanagari", "Tamil", "Bengali"].map(
    (script) => '"Noto Sans ' + script + '"',
  );
  const loaded = await Promise.all(
    families.map((f, i) =>
      document.fonts.load("36px " + f, ["सारांश", "தரவு", "তথ্য"][i]),
    ),
  );
  if (loaded.some((f) => !f.length)) throw Error("Missing font");
  const canvas = document.createElement("canvas");
  canvas.width = 1240;
  canvas.height = 1754;
  const c = canvas.getContext("2d")!;
  const dark = "#103e36",
    ink = "#132f2c",
    muted = "#405f59";
  function rect(y: number, h: number, fill: string) {
    c.fillStyle = fill;
    c.fillRect(0, y, 1240, h);
  }
  function line(
    value: string,
    x: number,
    y: number,
    size = 34,
    color = ink,
    right = false,
    width = 1056,
  ) {
    c.font = size + "px Arial," + families.join(",") + ",sans-serif";
    c.fillStyle = color;
    c.textAlign = right ? "right" : "left";
    c.fillText(value, x, y, width);
  }
  rect(0, 1754, "#ffffff");
  rect(0, 356, dark);
  line("ZeroGraph", 88, 101, 44, "#d9efad");
  line(fy(s.year), 1150, 101, 30, "white", true);
  line(t[0], 88, 215, 63, "white");
  line(
    [t[1], demo ? t[11] : ""].filter(Boolean).join("   /   "),
    88,
    302,
    32,
    "#d9efad",
  );
  line(org, 88, 453, 43);
  line(t[2], 88, 555, 32, muted);
  line(precise(s.total / 1000) + " tCO₂e", 88, 666, 76, dark);
  s.byScope.forEach((kg, i) => {
    const top = 727 + 132 * i;
    rect(top, 2, "#d8e5df");
    line("Scope " + (i + 1), 88, top + 80, 30, muted);
    line(t[3 + i], 275, top + 80, 34, ink, false, 470);
    const found = s.rows.some((r) => r.factor.scope === i + 1);
    line(
      found ? precise(kg / 1000) + " tCO₂e" : t[8],
      1150,
      top + 80,
      34,
      dark,
      true,
      366,
    );
  });
  rect(1140, 192, "#edf5ec");
  line(t[6], 88, 1216, 32);
  line(String(s.rows.length), 1150, 1216, 34, dark, true);
  line(t[7], 88, 1288, 32);
  line(s.coverage + " / 12", 1150, 1288, 34, dark, true);
  line(t[9], 88, 1444, 32);
  line(t[10], 88, 1512, 30, muted);
  rect(1590, 2, "#d8e5df");
  line("zerograph.in/methodology", 88, 1665, 29, muted);
  line(demo ? "DEMO   /   DRAFT" : "DRAFT", 1150, 1665, 29, muted, true);
  const pdf = new jsPDF({ unit: "mm", format: "a4", compress: true });
  pdf.setProperties({
    title:
      "ZeroGraph " +
      (demo ? "Demo " : "") +
      "Draft " +
      fy(s.year) +
      " (" +
      lang +
      ")",
  });
  pdf.addImage(canvas, "PNG", 0, 0, 210, 297);
  return pdf;
}
